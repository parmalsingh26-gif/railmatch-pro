import crypto from 'crypto';
import mongoose from 'mongoose';
import { SearchAlert } from '../models/SearchAlert';
import { Notification, type INotificationMeta } from '../models/Notification';
import { TransferRequest } from '../models/TransferRequest';
import { CommunityPost } from '../models/CommunityPost';
import { isDbConnected } from '../config/db';
import {
  areDivisionsNearby,
  evaluatePostCadreCompatibility,
  findZoneByDivision,
  getAllZonesForDivision,
} from '../../data/railwayMasterData';
import { realtimeHub } from './realtimeHub';
import { executeSmartSearch } from './smartSearchService';

export interface ListingAlertCandidate {
  listingId?: string;
  userId?: string;
  senderName?: string;
  zone: string;
  division?: string;
  wantedZones?: string[];
  wantedDivisions?: string[];
  department?: string;
  post?: string;
  gradePay?: string;
  category?: string;
  source?: string;
}

export interface AutoMatchUserReq {
  userId: string;
  zone: string;
  division?: string;
  department: string;
  post: string;
  gradePay: string;
  category?: string;
  wantedZones: string[];
  wantedDivisions?: string[];
}

export interface AutoMatchEvaluation {
  matchKind: 'direct' | 'nearby';
  matchScore: number;
  reason: string;
}

interface PendingNotificationDoc {
  userId: mongoose.Types.ObjectId | string;
  type: 'match_found' | 'match_request' | 'connection_accepted' | 'message' | 'profile_view' | 'status_update' | 'system';
  title: string;
  message: string;
  dedupKey: string;
  actionTab?: string;
  actionQuery?: string;
  meta?: INotificationMeta;
}

const ciEq = (a?: string, b?: string) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

const ciIncludes = (list: string[] | undefined, value?: string) =>
  Boolean(
    value &&
      Array.isArray(list) &&
      list.some((item) => item && item.trim().toLowerCase() === value.trim().toLowerCase())
  );

function cleanDivision(div?: string): string {
  const s = String(div || '').trim();
  if (!s || ['unspecified', 'none'].includes(s.toLowerCase())) return '';
  return s;
}

function canonDiv(div?: string): string {
  const clean = cleanDivision(div);
  if (!clean) return '';
  return (findZoneByDivision(clean)?.division || clean).toLowerCase().trim();
}

function divMatches(a?: string, b?: string): boolean {
  const ca = canonDiv(a);
  const cb = canonDiv(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  if ((ca === 'mumbai' || ca === 'mumbai central') && (cb === 'mumbai' || cb === 'mumbai central')) {
    return true;
  }
  return ca.includes(cb) || cb.includes(ca);
}

function zoneMatches(targetZone?: string, candidateZone?: string, candidateDiv?: string): boolean {
  if (!targetZone) return false;
  const tz = targetZone.trim().toLowerCase();
  if (candidateZone && candidateZone.trim().toLowerCase() === tz) return true;
  const divZones = candidateDiv ? getAllZonesForDivision(candidateDiv) : [];
  return divZones.some((z) => z.toLowerCase() === tz);
}

function shortZone(zone?: string): string {
  return String(zone || '')
    .replace(/\s*Railway$/i, '')
    .trim();
}

function buildWantedLabel(listing: Pick<ListingAlertCandidate, 'wantedDivisions' | 'wantedZones'>): string {
  const divs = (listing.wantedDivisions || []).filter((d) => cleanDivision(d));
  if (divs.length > 0) return divs.slice(0, 2).join(', ');
  const zones = (listing.wantedZones || []).filter((z) => cleanDivision(z)).map(shortZone);
  if (zones.length > 0) return zones.slice(0, 2).join(', ');
  return 'Open / Any Zone';
}

function stableListingKey(listing: ListingAlertCandidate): string {
  if (listing.listingId) return String(listing.listingId);
  const raw = [
    listing.userId || '',
    listing.senderName || '',
    listing.zone,
    listing.division || '',
    (listing.wantedDivisions || []).join(','),
    (listing.wantedZones || []).join(','),
    listing.post || '',
    listing.gradePay || '',
  ].join('|');
  return `h-${crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12)}`;
}

/**
 * Pure directional reverse-swap evaluator between a registered user's TransferRequest
 * and a newly posted / updated candidate listing.
 * Rejects self-matches, Grade Pay mismatches, incompatible cadres, same-direction
 * competitors, and unrelated zone-to-zone pairs.
 */
export function evaluateAutoMatchPair(
  userReq: AutoMatchUserReq,
  candidate: ListingAlertCandidate
): AutoMatchEvaluation | null {
  if (candidate.userId && String(candidate.userId) === String(userReq.userId)) {
    return null;
  }

  // Must share Grade Pay when both specify it
  if (userReq.gradePay && candidate.gradePay && String(userReq.gradePay) !== String(candidate.gradePay)) {
    return null;
  }

  // Must be officially compatible post / cadre
  const cadreCheck = evaluatePostCadreCompatibility(
    {
      post: userReq.post || '',
      department: userReq.department || '',
      gradePay: String(userReq.gradePay || ''),
    },
    {
      post: candidate.post || '',
      department: candidate.department || '',
      gradePay: String(candidate.gradePay || ''),
    }
  );
  if (!cadreCheck.allowed) {
    return null;
  }

  const userFromDiv = cleanDivision(userReq.division);
  const userFromZone = cleanDivision(userReq.zone);
  const userWantDivs = (userReq.wantedDivisions || []).map(cleanDivision).filter(Boolean);
  const userWantZones = (userReq.wantedZones || []).map(cleanDivision).filter(Boolean);

  const candDiv = cleanDivision(candidate.division);
  const candZone = cleanDivision(candidate.zone);
  const candWantDivs = (candidate.wantedDivisions || []).map(cleanDivision).filter(Boolean);
  const candWantZones = (candidate.wantedZones || []).map(cleanDivision).filter(Boolean);

  if (!candZone && !candDiv) return null;

  // --- Side 1: Is Candidate currently posted at (or near) where User WANTS to go? ---
  const candInUserWantedDiv =
    userWantDivs.length > 0 && candDiv
      ? userWantDivs.some((wd) => divMatches(candDiv, wd))
      : false;
  const candInUserWantedZoneOpen =
    userWantDivs.length === 0 &&
    userWantZones.length > 0 &&
    userWantZones.some((wz) => zoneMatches(wz, candZone, candDiv));
  const candNearUserWantedDiv =
    !candInUserWantedDiv &&
    userWantDivs.length > 0 &&
    Boolean(candDiv) &&
    userWantDivs.some((wd) => areDivisionsNearby(wd, candDiv));

  if (!candInUserWantedDiv && !candInUserWantedZoneOpen && !candNearUserWantedDiv) {
    return null;
  }

  // --- Side 2: Does Candidate WANT to come to User's current location (or nearby / open zone)? ---
  const candWantsUserFromDiv =
    Boolean(userFromDiv) && candWantDivs.some((wd) => divMatches(wd, userFromDiv));
  const candWantsNearUserFromDiv =
    !candWantsUserFromDiv &&
    Boolean(userFromDiv) &&
    candWantDivs.some((wd) => areDivisionsNearby(userFromDiv, wd));
  const candWantsUserFromZoneOpen =
    candWantDivs.length === 0 &&
    Boolean(userFromZone) &&
    candWantZones.some((wz) => zoneMatches(wz, userFromZone, userFromDiv));

  if (!candWantsUserFromDiv && !candWantsNearUserFromDiv && !candWantsUserFromZoneOpen) {
    return null;
  }

  const candPlace = candDiv || shortZone(candZone);
  const wantedPlace = candWantDivs[0] || shortZone(candWantZones[0]) || 'Open Zone';
  const myFromLabel = userFromDiv || shortZone(userFromZone);

  const side1Exact = candInUserWantedDiv || candInUserWantedZoneOpen;
  const side2Exact = candWantsUserFromDiv || (!userFromDiv && candWantsUserFromZoneOpen);

  // At least ONE side must be exact so unrelated double-nearby same-zone pairs (e.g. Jabalpur -> Mumbai Central for Bhavnagar -> Kota) are strictly rejected!
  if (!side1Exact && !side2Exact) {
    return null;
  }

  const isExactBoth = side1Exact && side2Exact;

  if (isExactBoth) {
    const score = Math.max(88, Math.min(98, 94 + cadreCheck.scoreDelta));
    return {
      matchKind: 'direct',
      matchScore: score,
      reason: `Direct 1-to-1 Swap — Currently in ${candPlace}, wants ${wantedPlace} (matches your ${myFromLabel} posting).`,
    };
  }

  const score = Math.max(74, Math.min(84, 80 + cadreCheck.scoreDelta));
  if (candNearUserWantedDiv) {
    return {
      matchKind: 'nearby',
      matchScore: score,
      reason: `Nearby Swap — Currently in ${candPlace} (near ${userWantDivs[0]}), wants ${wantedPlace}.`,
    };
  }
  if (candWantsNearUserFromDiv) {
    return {
      matchKind: 'nearby',
      matchScore: score,
      reason: `Nearby Return Swap — Currently in ${candPlace}, wants ${wantedPlace} (near your ${myFromLabel}).`,
    };
  }
  return {
    matchKind: 'nearby',
    matchScore: score,
    reason: `Zone-Open Swap — Currently in ${candPlace}, open to ${shortZone(userFromZone)}.`,
  };
}

/**
 * Inserts only non-duplicate notifications (by userId + dedupKey) and immediately
 * pushes each new notification to online users via Server-Sent Events (realtimeHub).
 */
async function deliverDeduplicatedNotifications(
  docs: PendingNotificationDoc[]
): Promise<number> {
  if (!docs.length || !isDbConnected()) return 0;

  // In-batch dedup
  const seenBatch = new Set<string>();
  const uniqueBatch: PendingNotificationDoc[] = [];
  for (const d of docs) {
    const k = `${String(d.userId)}::${d.dedupKey}`;
    if (!seenBatch.has(k)) {
      seenBatch.add(k);
      uniqueBatch.push(d);
    }
  }

  const userIds = Array.from(new Set(uniqueBatch.map((d) => String(d.userId))))
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  const keys = Array.from(new Set(uniqueBatch.map((d) => d.dedupKey)));

  if (!userIds.length || !keys.length) return 0;

  const existing = await Notification.find({
    userId: { $in: userIds },
    dedupKey: { $in: keys },
  })
    .select('userId dedupKey')
    .lean();

  const existingSet = new Set(existing.map((e: any) => `${String(e.userId)}::${e.dedupKey}`));
  const fresh = uniqueBatch.filter(
    (d) =>
      mongoose.isValidObjectId(String(d.userId)) &&
      !existingSet.has(`${String(d.userId)}::${d.dedupKey}`)
  );

  if (!fresh.length) return 0;

  const inserted = await Notification.insertMany(
    fresh.map((d) => ({
      userId: new mongoose.Types.ObjectId(String(d.userId)),
      type: d.type,
      title: d.title,
      message: d.message,
      dedupKey: d.dedupKey,
      actionTab: d.actionTab,
      actionQuery: d.actionQuery,
      meta: d.meta,
      isRead: false,
    })),
    { ordered: false }
  ).catch(() => [] as any[]);

  for (const notif of inserted) {
    try {
      realtimeHub.sendToUser(String(notif.userId), 'new_notification', {
        _id: String(notif._id),
        type: notif.type,
        title: notif.title,
        message: notif.message,
        isRead: false,
        actionTab: notif.actionTab,
        actionQuery: notif.actionQuery,
        meta: notif.meta,
        createdAt: notif.createdAt || new Date().toISOString(),
      });
    } catch {
      // ignore SSE failure
    }
  }

  return inserted.length;
}

function buildListingNotificationDoc(
  userId: string,
  listing: ListingAlertCandidate,
  match: AutoMatchEvaluation,
  dedupKey: string,
  isNewData: boolean
): PendingNotificationDoc {
  const empName = listing.senderName || 'Railway Employee';
  const postedLabel = cleanDivision(listing.division) || shortZone(listing.zone);
  const wantedLabel = buildWantedLabel(listing);
  const kindTag = match.matchKind === 'direct' ? 'Direct Swap' : 'Nearby Match';
  const gpText = listing.gradePay ? `, GP ₹${listing.gradePay}` : '';
  const postText = listing.post || listing.department || 'Staff';

  return {
    userId,
    type: 'match_found',
    title: `NEW ${kindTag} (${match.matchScore}%): ${postedLabel} → ${wantedLabel}`,
    message: `${empName} (${postText}${gpText}) — ${match.reason}`,
    dedupKey,
    actionTab: listing.listingId ? 'listing' : 'matchmaker',
    actionQuery: `${postedLabel} to ${wantedLabel}`,
    meta: {
      matchKind: match.matchKind,
      matchScore: match.matchScore,
      partnerName: empName,
      partnerZone: listing.zone,
      partnerDivision: cleanDivision(listing.division) || undefined,
      partnerWanted: wantedLabel,
      partnerPost: postText,
      partnerGradePay: listing.gradePay,
      partnerCategory: listing.category,
      listingId: listing.listingId,
      isNewData,
    },
  };
}

/**
 * Matches a newly created/updated listing against BOTH:
 * 1) Active SearchAlerts
 * 2) Active registered TransferRequest profiles (autoMatchEnabled !== false)
 * Deduplicates and pushes live notifications via realtimeHub SSE.
 */
export async function triggerMatchingAlertsForListing(
  listing: ListingAlertCandidate
): Promise<number> {
  if (!isDbConnected() || !listing?.zone) return 0;

  try {
    const lKey = stableListingKey(listing);
    const alertQuery: Record<string, any> = { isActive: true };
    const trQuery: Record<string, any> = {
      isActive: true,
      autoMatchEnabled: { $ne: false },
    };
    if (listing.userId && mongoose.isValidObjectId(listing.userId)) {
      alertQuery.userId = { $ne: new mongoose.Types.ObjectId(listing.userId) };
      trQuery.userId = { $ne: new mongoose.Types.ObjectId(listing.userId) };
    }
    if (listing.gradePay) {
      trQuery.gradePay = String(listing.gradePay);
    }

    const [alerts, userRequests] = await Promise.all([
      SearchAlert.find(alertQuery).limit(250).maxTimeMS(4000).lean(),
      TransferRequest.find(trQuery).limit(400).maxTimeMS(4000).lean(),
    ]);

    const pending: PendingNotificationDoc[] = [];
    const matchedAlertIds: any[] = [];
    const matchedTrIds: any[] = [];
    const alreadyNotifiedUsers = new Set<string>();

    // 1. Check TransferRequest profiles with full directional + cadre rule engine
    for (const tr of userRequests as any[]) {
      const uid = String(tr.userId);
      const ev = evaluateAutoMatchPair(
        {
          userId: uid,
          zone: tr.zone,
          division: tr.division,
          department: tr.department,
          post: tr.post,
          gradePay: String(tr.gradePay),
          category: tr.category,
          wantedZones: tr.wantedZones || [],
          wantedDivisions: tr.wantedDivisions || [],
        },
        listing
      );
      if (ev) {
        alreadyNotifiedUsers.add(uid);
        matchedTrIds.push(tr._id);
        pending.push(buildListingNotificationDoc(uid, listing, ev, `tr:${lKey}`, true));
      }
    }

    // 2. Check explicit SearchAlerts
    const labelLoc = cleanDivision(listing.division)
      ? `${listing.division} (${shortZone(listing.zone)})`
      : shortZone(listing.zone);
    const wantedLabel = buildWantedLabel(listing);

    for (const alert of alerts as any[]) {
      if (alert.gradePay && listing.gradePay && String(alert.gradePay) !== String(listing.gradePay)) {
        continue;
      }

      const targetDivMatch = alert.toDivision ? ciEq(alert.toDivision, listing.division) : false;
      const targetZoneMatch = alert.toZone ? ciEq(alert.toZone, listing.zone) : false;
      const wantsMyDiv = alert.fromDivision
        ? ciIncludes(listing.wantedDivisions, alert.fromDivision)
        : false;
      const wantsMyZone = alert.fromZone ? ciIncludes(listing.wantedZones, alert.fromZone) : false;

      let isMatch = false;
      if (alert.toDivision && alert.fromDivision) {
        isMatch = targetDivMatch && (wantsMyDiv || wantsMyZone);
      } else if (alert.toDivision) {
        isMatch = targetDivMatch;
      } else if (alert.toZone && alert.fromZone) {
        isMatch = targetZoneMatch && (wantsMyZone || wantsMyDiv);
      } else if (alert.toZone) {
        isMatch = targetZoneMatch;
      } else if (alert.post && listing.post) {
        isMatch = listing.post.toLowerCase().includes(alert.post.toLowerCase());
      }

      if (isMatch) {
        matchedAlertIds.push(alert._id);
        const uid = String(alert.userId);
        // Avoid double-notifying same user if TransferRequest already sent a richer match card
        if (!alreadyNotifiedUsers.has(uid)) {
          pending.push({
            userId: uid,
            type: 'match_found',
            title: `NEW Alert Match: ${alert.label}`,
            message: `${listing.senderName || 'Railway Employee'} (${listing.post || listing.department || 'Staff'}${listing.gradePay ? `, GP ₹${listing.gradePay}` : ''}) posted ${labelLoc} → ${wantedLabel}.`,
            dedupKey: `alert:${String(alert._id)}:${lKey}`,
            actionTab: listing.listingId ? 'listing' : 'explore',
            actionQuery: alert.query || alert.label,
            meta: {
              matchKind: 'alert',
              partnerName: listing.senderName || 'Railway Employee',
              partnerZone: listing.zone,
              partnerDivision: cleanDivision(listing.division) || undefined,
              partnerWanted: wantedLabel,
              partnerPost: listing.post || listing.department,
              partnerGradePay: listing.gradePay,
              partnerCategory: listing.category,
              listingId: listing.listingId,
              isNewData: true,
            },
          });
        }
      }
    }

    const now = new Date();
    const sent = await deliverDeduplicatedNotifications(pending);

    await Promise.all([
      matchedAlertIds.length > 0
        ? SearchAlert.updateMany(
            { _id: { $in: matchedAlertIds } },
            { $inc: { matchCount: 1 }, $set: { lastMatchedAt: now } }
          ).catch(() => {})
        : Promise.resolve(),
      matchedTrIds.length > 0
        ? TransferRequest.updateMany(
            { _id: { $in: matchedTrIds } },
            { $set: { lastAutoMatchedAt: now } }
          ).catch(() => {})
        : Promise.resolve(),
    ]);

    return sent;
  } catch (err: any) {
    console.warn('[AlertService] Skipped:', err?.message || err);
    return 0;
  }
}

/**
 * High-efficiency bulk matcher for newly imported WhatsApp / Telegram chat dumps.
 * Loads active TransferRequests & SearchAlerts ONCE, caps notifications per user
 * to top 4 individual cards + 1 digest summary to prevent inbox spam.
 */
export async function triggerBulkImportAutoMatch(
  insertedListings: ListingAlertCandidate[]
): Promise<number> {
  if (!isDbConnected() || !insertedListings.length) return 0;

  try {
    const batch = insertedListings.slice(0, 250);
    const [userRequests, alerts] = await Promise.all([
      TransferRequest.find({ isActive: true, autoMatchEnabled: { $ne: false } })
        .limit(500)
        .maxTimeMS(5000)
        .lean(),
      SearchAlert.find({ isActive: true }).limit(300).maxTimeMS(5000).lean(),
    ]);

    if (!userRequests.length && !alerts.length) return 0;

    const perUserNotifs = new Map<string, PendingNotificationDoc[]>();
    const pushForUser = (uid: string, doc: PendingNotificationDoc) => {
      let arr = perUserNotifs.get(uid);
      if (!arr) {
        arr = [];
        perUserNotifs.set(uid, arr);
      }
      arr.push(doc);
    };

    const matchedAlertIds = new Set<string>();
    const matchedTrIds = new Set<string>();

    for (const listing of batch) {
      const lKey = stableListingKey(listing);
      const hitUsers = new Set<string>();

      for (const tr of userRequests as any[]) {
        const uid = String(tr.userId);
        const ev = evaluateAutoMatchPair(
          {
            userId: uid,
            zone: tr.zone,
            division: tr.division,
            department: tr.department,
            post: tr.post,
            gradePay: String(tr.gradePay),
            category: tr.category,
            wantedZones: tr.wantedZones || [],
            wantedDivisions: tr.wantedDivisions || [],
          },
          listing
        );
        if (ev) {
          hitUsers.add(uid);
          matchedTrIds.add(String(tr._id));
          pushForUser(uid, buildListingNotificationDoc(uid, listing, ev, `tr:${lKey}`, true));
        }
      }

      const labelLoc = cleanDivision(listing.division)
        ? `${listing.division} (${shortZone(listing.zone)})`
        : shortZone(listing.zone);
      const wantedLabel = buildWantedLabel(listing);

      for (const alert of alerts as any[]) {
        if (alert.gradePay && listing.gradePay && String(alert.gradePay) !== String(listing.gradePay)) {
          continue;
        }
        const targetDivMatch = alert.toDivision ? ciEq(alert.toDivision, listing.division) : false;
        const targetZoneMatch = alert.toZone ? ciEq(alert.toZone, listing.zone) : false;
        const wantsMyDiv = alert.fromDivision
          ? ciIncludes(listing.wantedDivisions, alert.fromDivision)
          : false;
        const wantsMyZone = alert.fromZone ? ciIncludes(listing.wantedZones, alert.fromZone) : false;

        let isMatch = false;
        if (alert.toDivision && alert.fromDivision) isMatch = targetDivMatch && (wantsMyDiv || wantsMyZone);
        else if (alert.toDivision) isMatch = targetDivMatch;
        else if (alert.toZone && alert.fromZone) isMatch = targetZoneMatch && (wantsMyZone || wantsMyDiv);
        else if (alert.toZone) isMatch = targetZoneMatch;
        else if (alert.post && listing.post) isMatch = listing.post.toLowerCase().includes(alert.post.toLowerCase());

        if (isMatch) {
          matchedAlertIds.add(String(alert._id));
          const uid = String(alert.userId);
          if (!hitUsers.has(uid)) {
            pushForUser(uid, {
              userId: uid,
              type: 'match_found',
              title: `NEW Alert Match: ${alert.label}`,
              message: `${listing.senderName || 'Railway Employee'} (${listing.post || listing.department || 'Staff'}) posted ${labelLoc} → ${wantedLabel}.`,
              dedupKey: `alert:${String(alert._id)}:${lKey}`,
              actionTab: listing.listingId ? 'listing' : 'explore',
              actionQuery: alert.query || alert.label,
              meta: {
                matchKind: 'alert',
                partnerName: listing.senderName || 'Railway Employee',
                partnerZone: listing.zone,
                partnerDivision: cleanDivision(listing.division) || undefined,
                partnerWanted: wantedLabel,
                partnerPost: listing.post || listing.department,
                partnerGradePay: listing.gradePay,
                partnerCategory: listing.category,
                listingId: listing.listingId,
                isNewData: true,
              },
            });
          }
        }
      }
    }

    // Anti-spam cap: max 4 individual notifications + 1 digest per user per batch
    const finalPending: PendingNotificationDoc[] = [];
    const batchStamp = new Date().toISOString().slice(0, 16);
    for (const [uid, list] of perUserNotifs.entries()) {
      list.sort((a, b) => (b.meta?.matchScore || 0) - (a.meta?.matchScore || 0));
      const top = list.slice(0, 4);
      finalPending.push(...top);
      if (list.length > 4) {
        finalPending.push({
          userId: uid,
          type: 'match_found',
          title: `+${list.length - 4} More NEW Matches Added!`,
          message: `Fresh transfer listings just arrived matching your route and Grade Pay. Open Matches to view all ${list.length} new options.`,
          dedupKey: `digest:${uid}:${batchStamp}:${list.length}`,
          actionTab: 'matchmaker',
          meta: { matchKind: 'direct', isNewData: true },
        });
      }
    }

    const sent = await deliverDeduplicatedNotifications(finalPending);
    const now = new Date();
    await Promise.all([
      matchedAlertIds.size > 0
        ? SearchAlert.updateMany(
            { _id: { $in: Array.from(matchedAlertIds) } },
            { $inc: { matchCount: 1 }, $set: { lastMatchedAt: now } }
          ).catch(() => {})
        : Promise.resolve(),
      matchedTrIds.size > 0
        ? TransferRequest.updateMany(
            { _id: { $in: Array.from(matchedTrIds) } },
            { $set: { lastAutoMatchedAt: now } }
          ).catch(() => {})
        : Promise.resolve(),
    ]);
    return sent;
  } catch (err: any) {
    console.warn('[BulkAutoMatch] Skipped:', err?.message || err);
    return 0;
  }
}

/**
 * Scans the entire directory + 3-Way/4-Way chains for ONE registered user's
 * active TransferRequest and creates deduplicated rich match notifications.
 */
export async function runAutoMatchForUser(
  userId: string,
  hrmsId?: string
): Promise<{ newCount: number; directFound: number; chainsFound: number; scannedAt: string }> {
  const scannedAt = new Date().toISOString();
  if (!isDbConnected() || !mongoose.isValidObjectId(userId)) {
    return { newCount: 0, directFound: 0, chainsFound: 0, scannedAt };
  }

  try {
    const tr = await TransferRequest.findOne({
      userId: new mongoose.Types.ObjectId(userId),
      isActive: true,
    })
      .sort({ updatedAt: -1 })
      .lean();

    if (!tr || tr.autoMatchEnabled === false) {
      return { newCount: 0, directFound: 0, chainsFound: 0, scannedAt };
    }

    const fromLoc = cleanDivision(tr.division) || tr.zone;
    const toLoc =
      (Array.isArray(tr.wantedDivisions) && tr.wantedDivisions.find((d) => cleanDivision(d))) ||
      (Array.isArray(tr.wantedZones) && tr.wantedZones.find((z) => cleanDivision(z))) ||
      '';
    if (!fromLoc || !toLoc) {
      return { newCount: 0, directFound: 0, chainsFound: 0, scannedAt };
    }

    const sr = await executeSmartSearch({
      q: '',
      from: fromLoc,
      to: toLoc,
      department: tr.department,
      gradePay: String(tr.gradePay),
      includeNearby: true,
      isAuthenticated: true,
      limit: 8,
    });

    const selfUpper = String(hrmsId || '').toUpperCase();
    const directCandidates = sr.exactItems.filter(
      (item) => !selfUpper || String(item.hrmsId || '').toUpperCase() !== selfUpper
    );
    const nearbyCandidates = sr.nearbyItems.filter(
      (item) =>
        (!selfUpper || String(item.hrmsId || '').toUpperCase() !== selfUpper) &&
        !directCandidates.some((d) => d.id === item.id)
    );

    const pending: PendingNotificationDoc[] = [];

    // Top 3 direct / nearby matches
    const topItems = [...directCandidates.slice(0, 3)];
    if (topItems.length < 3) {
      topItems.push(...nearbyCandidates.slice(0, 3 - topItems.length));
    }

    for (const item of topItems) {
      const isDirect = directCandidates.some((d) => d.id === item.id);
      const postedLabel = cleanDivision(item.division) || shortZone(item.zone);
      const wantedLabel = buildWantedLabel(item);
      pending.push({
        userId,
        type: 'match_found',
        title: `${isDirect ? 'Direct Match' : 'Nearby Match'} (${item.matchScore || 80}%): ${postedLabel} → ${wantedLabel}`,
        message: `${item.name} (${item.post}, GP ₹${item.gradePay}) — ${item.matchReason}`,
        dedupKey: `auto:item:${item.id}`,
        actionTab: 'listing',
        actionQuery: `${fromLoc} to ${toLoc}`,
        meta: {
          matchKind: isDirect ? 'direct' : 'nearby',
          matchScore: item.matchScore,
          partnerName: item.name,
          partnerZone: item.zone,
          partnerDivision: cleanDivision(item.division) || undefined,
          partnerWanted: wantedLabel,
          partnerPost: item.post,
          partnerGradePay: item.gradePay,
          partnerCategory: item.category,
          listingId: item.id,
          isNewData: true,
        },
      });
    }

    // Top 2 3-Way / 4-Way chains
    for (const chain of sr.chainRoutes.slice(0, 2)) {
      const label = chain.type === '4-way' ? '4-Way Chain' : '3-Way Chain';
      pending.push({
        userId,
        type: 'match_found',
        title: `${label} (${chain.matchScore}%): via ${chain.bridgeLabel}`,
        message: chain.summary,
        dedupKey: `auto:chain:${chain.id}`,
        actionTab: 'explore',
        actionQuery: `${fromLoc} to ${toLoc}`,
        meta: {
          matchKind: chain.type,
          matchScore: chain.matchScore,
          partnerDivision: chain.bridgeLabel,
          partnerGradePay: String(tr.gradePay),
          isNewData: true,
        },
      });
    }

    const newCount = await deliverDeduplicatedNotifications(pending);
    await TransferRequest.updateOne(
      { _id: tr._id },
      { $set: { lastAutoMatchedAt: new Date() } }
    ).catch(() => {});

    return {
      newCount,
      directFound: directCandidates.length,
      chainsFound: sr.chainRoutes.length,
      scannedAt,
    };
  } catch (err: any) {
    console.warn('[AutoMatchUser] Skipped:', err?.message || err);
    return { newCount: 0, directFound: 0, chainsFound: 0, scannedAt };
  }
}

/**
 * Lightweight background sweep: only scans users when new listings arrived
 * in the last 35 minutes, capped to 25 users per cycle.
 */
export async function runPeriodicAutoMatchSweep(): Promise<number> {
  if (!isDbConnected()) return 0;
  try {
    const since = new Date(Date.now() - 35 * 60 * 1000);
    const [newPool, newTr] = await Promise.all([
      CommunityPost.countDocuments({ createdAt: { $gte: since }, isActive: true }).maxTimeMS(3000),
      TransferRequest.countDocuments({ updatedAt: { $gte: since }, isActive: true }).maxTimeMS(3000),
    ]);
    if (newPool === 0 && newTr === 0) return 0;

    const staleBefore = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const users = await TransferRequest.find({
      isActive: true,
      autoMatchEnabled: { $ne: false },
      $or: [{ lastAutoMatchedAt: null }, { lastAutoMatchedAt: { $lt: staleBefore } }],
    })
      .select('userId')
      .limit(25)
      .maxTimeMS(4000)
      .lean();

    let totalNew = 0;
    for (const u of users as any[]) {
      const res = await runAutoMatchForUser(String(u.userId));
      totalNew += res.newCount;
    }
    return totalNew;
  } catch (err: any) {
    console.warn('[AutoMatchSweep] Skipped:', err?.message || err);
    return 0;
  }
}
