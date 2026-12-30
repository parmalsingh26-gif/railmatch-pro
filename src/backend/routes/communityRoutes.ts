import express, { Request, Response } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { CommunityPost } from '../models/CommunityPost';
import { TransferRequest } from '../models/TransferRequest';
import { AuditLog } from '../models/AuditLog';
import { getSiteConfig } from '../models/SiteConfig';
import { authenticateJWT, optionalAuth, requireAdmin, type AuthRequest } from '../middlewares/auth';
import { handleDbFallbackError, maskPhoneNumber, requireDb } from '../middlewares/security';
import { communityImportSchema } from '../utils/validations';
import {
  computeContentHash,
  computeDedupKey,
  parseChatDump,
  type ChatFormat,
  type ChatSource,
} from '../services/chatParserService';
import { runGeminiTransferFilter } from '../services/geminiChatFilterService';
import {
  NEARBY_ZONES_MAP,
  areDivisionsNearby,
  escapeRegex,
  findZoneByDivision,
  getAllZonesForDivision,
  getNearbyDivisions,
  normalizeDepartment,
  sanitizeEmployeeDisplayName,
} from '../../data/railwayMasterData';
import { isDbConnected } from '../config/db';
import { cache } from '../services/cacheService';
import { executeSmartSearch } from '../services/smartSearchService';
import { runAutoMatchForUser, triggerBulkImportAutoMatch, triggerMatchingAlertsForListing, type ListingAlertCandidate } from '../services/alertService';
import { ENV } from '../config/env';

const router = express.Router();

const importLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Import rate limit reached. Please wait a few minutes and try again.' },
  validate: { xForwardedForHeader: false, default: true },
});

// POST /api/community/parse — ADMIN ONLY bulk parser (offline deterministic + optional Gemini AI)
// Note: mounted with route-specific 25mb JSON body limit in server.ts; also supports pre-split `messages` chunks for 40MB–250MB exports
router.post('/parse', authenticateJWT, requireAdmin, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : '';
    const incomingMessages = Array.isArray(req.body?.messages) ? req.body.messages : null;
    const hasMessagesChunk = Boolean(incomingMessages && incomingMessages.length > 0);

    if (!hasMessagesChunk && (!rawText || rawText.trim().length < 10)) {
      return res.status(400).json({ message: 'Please upload a chat export file or paste transfer messages first.' });
    }
    if (!hasMessagesChunk && rawText.length > 20_000_000) {
      return res.status(400).json({ message: 'Raw text chunk exceeds 20 MB limit. Use file upload for automatic chunking.' });
    }
    if (hasMessagesChunk && incomingMessages!.length > 3000) {
      return res.status(400).json({ message: 'Chunk exceeds 3,000 messages limit.' });
    }

    const formatRaw = String(req.body?.format || 'auto');
    const format: ChatFormat = ['auto', 'whatsapp', 'telegram_json', 'raw'].includes(formatRaw)
      ? (formatRaw as ChatFormat)
      : 'auto';

    const sourceRaw = String(req.body?.source || '');
    const source: ChatSource | undefined = ['whatsapp', 'telegram', 'facebook', 'manual'].includes(sourceRaw)
      ? (sourceRaw as ChatSource)
      : undefined;

    const sourceGroup = typeof req.body?.sourceGroup === 'string' ? req.body.sourceGroup.trim().slice(0, 120) : undefined;
    const sinceDate = typeof req.body?.sinceDate === 'string' && req.body.sinceDate.trim() ? req.body.sinceDate.trim() : undefined;
    const useAI = Boolean(req.body?.useAI);

    const sanitizedChunks = hasMessagesChunk
      ? incomingMessages!
          .filter((m: any) => m && typeof m.text === 'string' && m.text.trim().length > 0)
          .map((m: any) => ({
            text: String(m.text).slice(0, 4000),
            sender: typeof m.sender === 'string' ? m.sender.slice(0, 100) : undefined,
            postedAt: typeof m.postedAt === 'string' ? m.postedAt : undefined,
          }))
      : undefined;

    const parsed = parseChatDump({
      rawText: hasMessagesChunk ? undefined : rawText,
      chunks: sanitizedChunks,
      format,
      source,
      sourceGroup,
      maxPosts: 10_000,
      sinceDate,
      collectAmbiguous: Boolean(useAI && ENV.GEMINI_API_KEY),
      maxAmbiguous: 400,
    });

    let aiEnhanced = false;
    let aiRescuedCount = 0;
    let aiBatchesProcessed = 0;
    let aiWarning = '';

    // Hybrid Gemini AI smart filter & extractor — works on BOTH Telegram JSON chunks AND WhatsApp TXT/raw uploads!
    if (
      useAI &&
      ENV.GEMINI_API_KEY &&
      Array.isArray(parsed.ambiguousCandidates) &&
      parsed.ambiguousCandidates.length > 0
    ) {
      const effSource: ChatSource =
        source || (parsed.stats.detectedFormat === 'telegram_json' ? 'telegram' : 'whatsapp');
      const effGroup = (sourceGroup || 'Railway Mutual Group').slice(0, 120);

      const aiResult = await runGeminiTransferFilter({
        candidates: parsed.ambiguousCandidates,
        source: effSource,
        sourceGroup: effGroup,
        maxBatches: 6,
        batchSize: 40,
      });

      aiBatchesProcessed = aiResult.batchesProcessed;
      if (aiResult.aiError) aiWarning = aiResult.aiError;

      if (aiResult.rescuedPosts.length > 0) {
        const seenHashes = new Set(parsed.posts.map((p) => p.contentHash));
        const seenDedupKeys = new Set(parsed.posts.map((p) => p.dedupKey));
        const postIndexByRaw = new Map<string, number>();
        parsed.posts.forEach((p, idx) => {
          postIndexByRaw.set(p.rawMessage.slice(0, 120), idx);
        });

        for (const rescued of aiResult.rescuedPosts) {
          const existingIdx = postIndexByRaw.get(rescued.rawMessage.slice(0, 120));
          if (existingIdx !== undefined) {
            const cur = parsed.posts[existingIdx];
            // Smart merge: keep Gemini's richer values whenever deterministic parse was missing/unspecified
            const mergedPost =
              cur.post === 'Unspecified' && rescued.post !== 'Unspecified' ? rescued.post : cur.post;
            const mergedZone =
              (cur.zone === 'None' || cur.zone === 'Unspecified') &&
              rescued.zone !== 'None' &&
              rescued.zone !== 'Unspecified'
                ? rescued.zone
                : cur.zone;
            const mergedDiv =
              cur.division === 'Unspecified' && rescued.division !== 'Unspecified'
                ? rescued.division
                : cur.division;
            const mergedStn =
              cur.station === 'Unspecified' && rescued.station !== 'Unspecified'
                ? rescued.station
                : cur.station;
            const mergedDept =
              cur.department === 'Operating (Traffic)' && rescued.department !== 'Operating (Traffic)'
                ? rescued.department
                : cur.department;
            const mergedWantedDivs = Array.from(
              new Set([...(cur.wantedDivisions || []), ...(rescued.wantedDivisions || [])])
            ).slice(0, 30);
            const mergedWantedZones = Array.from(
              new Set([...(cur.wantedZones || []), ...(rescued.wantedZones || [])])
            ).slice(0, 18);
            const mergedWantedStations = Array.from(
              new Set([...(cur.wantedStations || []), ...(rescued.wantedStations || [])])
            ).slice(0, 30);

            const improved =
              rescued.confidence >= cur.confidence ||
              mergedPost !== cur.post ||
              mergedZone !== cur.zone ||
              mergedDiv !== cur.division ||
              mergedStn !== cur.station ||
              mergedWantedDivs.length > (cur.wantedDivisions || []).length;

            if (improved) {
              parsed.posts[existingIdx] = {
                ...cur,
                senderName:
                  cur.senderName === 'Railway Employee' && rescued.senderName !== 'Railway Employee'
                    ? rescued.senderName
                    : cur.senderName,
                contactMobile: cur.contactMobile || rescued.contactMobile,
                hrmsId: cur.hrmsId || rescued.hrmsId,
                zone: mergedZone,
                division: mergedDiv,
                station: mergedStn,
                department: mergedDept,
                post: mergedPost,
                gradePay: cur.gradePay === '1800' && rescued.gradePay !== '1800' ? rescued.gradePay : cur.gradePay,
                category: cur.category === 'UR' && rescued.category !== 'UR' ? rescued.category : cur.category,
                wantedZones: mergedWantedZones,
                wantedDivisions: mergedWantedDivs,
                wantedStations: mergedWantedStations,
                confidence: Math.max(cur.confidence, rescued.confidence),
              };
              aiRescuedCount++;
            }
            continue;
          }
          if (seenHashes.has(rescued.contentHash) || seenDedupKeys.has(rescued.dedupKey)) {
            parsed.stats.duplicatesRemoved++;
            continue;
          }
          seenHashes.add(rescued.contentHash);
          seenDedupKeys.add(rescued.dedupKey);
          parsed.posts.push(rescued);
          postIndexByRaw.set(rescued.rawMessage.slice(0, 120), parsed.posts.length - 1);
          aiRescuedCount++;
        }

        parsed.stats.validFound = parsed.posts.length;
        aiEnhanced = aiRescuedCount > 0 || aiBatchesProcessed > 0;
      } else if (aiBatchesProcessed > 0) {
        aiEnhanced = true;
      }
    }

    return res.json({
      posts: parsed.posts,
      stats: {
        ...parsed.stats,
        aiRescuedCount,
        aiBatchesProcessed,
      },
      aiEnhanced,
      aiAvailable: Boolean(ENV.GEMINI_API_KEY),
      ...(aiWarning ? { aiWarning } : {}),
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/community/check-existing — Pre-import check returning which contentHashes / dedupKeys already exist
router.post('/check-existing', authenticateJWT, requireAdmin, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const contentHashes = Array.isArray(req.body?.contentHashes)
      ? req.body.contentHashes.filter((h: any) => typeof h === 'string' && h.length >= 16).slice(0, 10_000)
      : [];
    const dedupKeys = Array.isArray(req.body?.dedupKeys)
      ? req.body.dedupKeys.filter((k: any) => typeof k === 'string' && k.length >= 12).slice(0, 10_000)
      : [];

    if (contentHashes.length === 0 && dedupKeys.length === 0) {
      return res.json({ existingHashes: [], existingDedupKeys: [] });
    }

    const orClauses: any[] = [];
    if (contentHashes.length > 0) orClauses.push({ contentHash: { $in: contentHashes } });
    if (dedupKeys.length > 0) orClauses.push({ dedupKey: { $in: dedupKeys } });

    const matches = await CommunityPost.find(
      { $or: orClauses },
      { contentHash: 1, dedupKey: 1 }
    )
      .maxTimeMS(8000)
      .lean();

    const existingHashes = new Set<string>();
    const existingDedupKeys = new Set<string>();
    for (const m of matches as any[]) {
      if (m.contentHash) existingHashes.add(m.contentHash);
      if (m.dedupKey) existingDedupKeys.add(m.dedupKey);
    }

    return res.json({
      existingHashes: Array.from(existingHashes),
      existingDedupKeys: Array.from(existingDedupKeys),
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/community/import — ADMIN ONLY atomic semantic-deduplicated bulkWrite into CommunityPost collection
router.post('/import', importLimiter, authenticateJWT, requireAdmin, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const { posts, refreshExisting } = communityImportSchema.parse(req.body);
    if (posts.length > 1000) {
      return res.status(400).json({ message: 'Maximum 1,000 posts per batch.' });
    }

    const siteCfg = await getSiteConfig();
    const expiryMs = Math.max(siteCfg.listingExpiryDays || 1825, 365) * 24 * 60 * 60 * 1000;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiryMs);

    // Precompute normalized hashes and semantic dedupKeys for every incoming post
    const normalized = posts.map((p) => {
      const normDept = normalizeDepartment(p.department);
      const cleanMobile = p.contactMobile ? p.contactMobile.replace(/\D/g, '').slice(-10) : '';
      const validMobile = /^[6-9]\d{9}$/.test(cleanMobile) ? cleanMobile : undefined;
      const cleanHrms = p.hrmsId ? p.hrmsId.toUpperCase().slice(0, 12) : undefined;
      const div = p.division?.trim() || 'Unspecified';
      const cleanZone =
        !p.zone?.trim() || p.zone.trim().toLowerCase() === 'unspecified'
          ? 'None'
          : p.zone.trim();
      const contentHash =
        p.contentHash && p.contentHash.length >= 16
          ? p.contentHash
          : computeContentHash({
              contactMobile: validMobile,
              senderName: p.senderName,
              zone: cleanZone,
              department: normDept,
              gradePay: p.gradePay,
              wantedZones: p.wantedZones,
              rawMessage: p.rawMessage,
            });
      const dedupKey =
        p.dedupKey && p.dedupKey.length >= 12
          ? p.dedupKey
          : computeDedupKey({
              hrmsId: cleanHrms,
              contactMobile: validMobile,
              senderName: p.senderName,
              zone: cleanZone,
              division: div,
              department: normDept,
              gradePay: p.gradePay,
              wantedZones: p.wantedZones,
              wantedDivisions: p.wantedDivisions || [],
            });
      const parsedDate = p.postedAt ? new Date(p.postedAt) : now;
      const postedAt = Number.isNaN(parsedDate.getTime()) ? now : parsedDate;

      return { p, cleanZone, normDept, validMobile, cleanHrms, div, contentHash, dedupKey, postedAt };
    });

    // Single indexed query to identify exact, semantic, AND mobile-matched existing records (so re-import can repair old bad records!)
    const allHashes = normalized.map((n) => n.contentHash);
    const allDedupKeys = normalized.map((n) => n.dedupKey);
    const allMobiles = Array.from(
      new Set(normalized.map((n) => n.validMobile).filter((m): m is string => Boolean(m && m.length === 10)))
    );
    const orLookup: any[] = [
      { contentHash: { $in: allHashes } },
      { dedupKey: { $in: allDedupKeys } },
    ];
    if (refreshExisting && allMobiles.length > 0) {
      orLookup.push({ contactMobile: { $in: allMobiles } });
    }
    const existingDocs = await CommunityPost.find(
      { $or: orLookup },
      { _id: 1, contentHash: 1, dedupKey: 1, contactMobile: 1, rawMessage: 1 }
    ).lean();

    const existingHashMap = new Map<string, any>();
    const existingDedupMap = new Map<string, any>();
    const existingMobRawMap = new Map<string, any>();
    for (const doc of existingDocs as any[]) {
      if (doc.contentHash) existingHashMap.set(doc.contentHash, doc._id);
      if (doc.dedupKey) existingDedupMap.set(doc.dedupKey, doc._id);
      if (doc.contactMobile && doc.rawMessage) {
        const snippet = String(doc.rawMessage).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
        if (snippet.length >= 12) {
          existingMobRawMap.set(`${doc.contactMobile}|${snippet}`, doc._id);
        }
      }
    }

    const insertOps: any[] = [];
    const insertedCandidates: ListingAlertCandidate[] = [];
    const refreshOps: any[] = [];
    const batchSeenDedup = new Set<string>();
    const batchSeenHash = new Set<string>();
    let duplicatesSkipped = 0;

    for (const n of normalized) {
      const rawPrefix = String(n.p.rawMessage || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
      const matchedId =
        existingHashMap.get(n.contentHash) ||
        existingDedupMap.get(n.dedupKey) ||
        (n.validMobile && rawPrefix.length >= 12
          ? existingMobRawMap.get(`${n.validMobile}|${rawPrefix}`)
          : undefined);
      const isExisting =
        Boolean(matchedId) ||
        batchSeenDedup.has(n.dedupKey) ||
        batchSeenHash.has(n.contentHash);

      if (isExisting) {
        duplicatesSkipped++;
        if (refreshExisting && matchedId) {
          refreshOps.push({
            updateOne: {
              filter: { _id: matchedId },
              update: {
                $set: {
                  contentHash: n.contentHash,
                  dedupKey: n.dedupKey,
                  senderName: n.p.senderName.trim(),
                  contactMobile: n.validMobile,
                  hrmsId: n.cleanHrms,
                  zone: n.cleanZone,
                  division: n.div,
                  station: (n.p.station?.trim() || 'Unspecified'),
                  department: n.normDept,
                  post: n.p.post?.trim() || 'Unspecified',
                  gradePay: n.p.gradePay.trim(),
                  category: n.p.category || 'UR',
                  wantedZones: n.p.wantedZones || [],
                  wantedDivisions: n.p.wantedDivisions || [],
                  wantedStations: (n.p.wantedStations || []).map((s) => s.toUpperCase()),
                  confidence: n.p.confidence ?? 70,
                  isActive: true,
                  expiresAt,
                },
                $max: { postedAt: n.postedAt },
              },
            },
          });
        }
        continue;
      }

      batchSeenDedup.add(n.dedupKey);
      batchSeenHash.add(n.contentHash);
      insertedCandidates.push({
        senderName: n.p.senderName.trim(),
        zone: n.cleanZone,
        division: n.div,
        wantedZones: n.p.wantedZones || [],
        wantedDivisions: n.p.wantedDivisions || [],
        department: n.normDept,
        post: n.p.post?.trim() || 'Unspecified',
        gradePay: n.p.gradePay.trim(),
        category: n.p.category || 'UR',
        source: n.p.source,
      });
      insertOps.push({
        updateOne: {
          filter: { contentHash: n.contentHash },
          update: {
            $setOnInsert: {
              contentHash: n.contentHash,
              dedupKey: n.dedupKey,
              source: n.p.source,
              sourceGroup: n.p.sourceGroup || 'Railway Mutual Group',
              senderName: n.p.senderName.trim(),
              contactMobile: n.validMobile,
              hrmsId: n.cleanHrms,
              zone: n.cleanZone,
              division: n.div,
              station: n.p.station?.trim() || 'Unspecified',
              department: n.normDept,
              post: n.p.post?.trim() || 'Unspecified',
              gradePay: n.p.gradePay.trim(),
              category: n.p.category || 'UR',
              wantedZones: n.p.wantedZones || [],
              wantedDivisions: n.p.wantedDivisions || [],
              wantedStations: (n.p.wantedStations || []).map((s) => s.toUpperCase()),
              rawMessage: (n.p.rawMessage || 'Imported mutual transfer post').slice(0, 2000),
              confidence: n.p.confidence ?? 70,
              postedAt: n.postedAt,
              importedBy: new mongoose.Types.ObjectId(req.user!.userId),
              isActive: true,
              reportCount: 0,
              reportedBy: [],
              expiresAt,
            },
          },
          upsert: true,
        },
      });
    }

    let inserted = 0;
    if (insertOps.length > 0) {
      try {
        const bulkRes = await CommunityPost.bulkWrite(insertOps, { ordered: false });
        inserted = bulkRes.upsertedCount || 0;
        duplicatesSkipped += Math.max(0, insertOps.length - inserted);
      } catch (bulkErr: any) {
        if (bulkErr?.code === 11000 || bulkErr?.name === 'MongoBulkWriteError') {
          inserted = Number(bulkErr?.result?.upsertedCount ?? bulkErr?.result?.nUpserted ?? 0);
          duplicatesSkipped += Math.max(0, insertOps.length - inserted);
        } else {
          throw bulkErr;
        }
      }
    }

    let refreshed = 0;
    if (refreshOps.length > 0) {
      try {
        const refRes = await CommunityPost.bulkWrite(refreshOps, { ordered: false });
        refreshed = refRes.modifiedCount || 0;
      } catch (refErr: any) {
        if (refErr?.code !== 11000 && refErr?.name !== 'MongoBulkWriteError') {
          throw refErr;
        }
        refreshed = Number(refErr?.result?.modifiedCount ?? refErr?.result?.nModified ?? 0);
      }
    }

    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'COMMUNITY_BULK_IMPORT',
      meta: { totalProcessed: posts.length, inserted, refreshed, duplicatesSkipped },
    }).catch(() => {});

    cache.invalidate('stats:');
    cache.invalidate('community:');
    cache.invalidate('matches:');
    cache.invalidate('smart:');
    cache.invalidate('analytics:');

    if (inserted > 0 && insertedCandidates.length > 0) {
      triggerBulkImportAutoMatch(insertedCandidates).catch(() => {});
    }

    return res.status(201).json({
      message: `Imported ${inserted} new listing(s). ${duplicatesSkipped} existing/duplicate(s) skipped${refreshed > 0 ? ` (${refreshed} refreshed)` : ''}.`,
      inserted,
      refreshed,
      duplicatesSkipped,
      totalProcessed: posts.length,
    });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/community/posts — High-scale searchable feed with optional "Match My Profile" reverse-route lookup
router.get('/posts', optionalAuth, async (req: AuthRequest, res: Response, next: any) => {
  try {
    if (!isDbConnected()) {
      return res.json({ items: [], total: 0, page: 1, limit: 15, hasMore: false, source: 'offline' });
    }

    const zone = typeof req.query.zone === 'string' ? req.query.zone.trim() : '';
    const division = typeof req.query.division === 'string' ? req.query.division.trim() : '';
    const wantedZone = typeof req.query.wantedZone === 'string' ? req.query.wantedZone.trim() : '';
    const wantedDivision = typeof req.query.wantedDivision === 'string' ? req.query.wantedDivision.trim() : '';
    const includeNearby = req.query.includeNearby === 'true';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const gradePay = typeof req.query.gradePay === 'string' ? req.query.gradePay.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const sourceFilter = typeof req.query.source === 'string' ? req.query.source.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const matchMyProfile = req.query.matchMyProfile === 'true';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(String(req.query.limit || '15'), 10) || 15));

    const query: Record<string, any> = { isActive: true };
    const andClauses: any[] = [];
    let myReqRef: any = null;

    if (matchMyProfile && req.user) {
      const myReq = await TransferRequest.findOne({ userId: req.user.userId, isActive: true })
        .maxTimeMS(5000)
        .lean();
      if (!myReq || !myReq.wantedZones?.length) {
        return res.json({ items: [], total: 0, page, limit, hasMore: false, matchedToProfile: true });
      }
      myReqRef = myReq;

      const wantedZoneSet = new Set<string>(myReq.wantedZones);
      for (const wd of myReq.wantedDivisions || []) {
        for (const z of getAllZonesForDivision(wd)) wantedZoneSet.add(z);
      }
      const myZoneSet = new Set<string>([myReq.zone, ...getAllZonesForDivision(myReq.division)]);

      if (includeNearby) {
        for (const wd of myReq.wantedDivisions || []) {
          for (const nd of getNearbyDivisions(wd)) wantedZoneSet.add(nd.zone);
        }
        for (const wz of myReq.wantedZones) {
          for (const nz of NEARBY_ZONES_MAP[wz] || []) wantedZoneSet.add(nz);
        }
        for (const nd of getNearbyDivisions(myReq.division, myReq.zone)) {
          myZoneSet.add(nd.zone);
        }
      }

      query.zone = { $in: Array.from(wantedZoneSet) };
      query.wantedZones = { $in: Array.from(myZoneSet) };
      query.department = myReq.department;
      query.gradePay = myReq.gradePay;
    } else {
      if (zone && !includeNearby) query.zone = zone;
      if (division) {
        if (includeNearby) {
          const near = getNearbyDivisions(division, zone || undefined).map((d) => d.division);
          const divRegexes = [division, ...near].map((d) => new RegExp(escapeRegex(d), 'i'));
          query.division = { $in: divRegexes };
        } else {
          query.division = new RegExp(escapeRegex(division), 'i');
        }
      } else if (zone && includeNearby) {
        query.zone = { $in: [zone, ...(NEARBY_ZONES_MAP[zone] || [])] };
      }

      if (wantedZone && !wantedDivision) {
        query.wantedZones = includeNearby
          ? { $in: [wantedZone, ...(NEARBY_ZONES_MAP[wantedZone] || [])] }
          : wantedZone;
      }
      if (wantedDivision) {
        if (includeNearby) {
          const nearW = getNearbyDivisions(wantedDivision, wantedZone || undefined).map((d) => d.division);
          const wRegexes = [wantedDivision, ...nearW].map((d) => new RegExp(escapeRegex(d), 'i'));
          andClauses.push({
            $or: [
              { wantedDivisions: { $in: wRegexes } },
              ...(wantedZone ? [{ wantedZones: wantedZone }] : []),
            ],
          });
        } else {
          andClauses.push({
            $or: [
              { wantedDivisions: new RegExp(escapeRegex(wantedDivision), 'i') },
              ...(wantedZone ? [{ wantedZones: wantedZone, wantedDivisions: { $size: 0 } }] : []),
            ],
          });
        }
      }

      if (department) query.department = normalizeDepartment(department);
      if (gradePay) query.gradePay = gradePay;
      if (category) query.category = category;
    }

    if (['whatsapp', 'telegram', 'facebook', 'manual'].includes(sourceFilter)) {
      query.source = sourceFilter;
    }

    if (q) {
      const safe = new RegExp(escapeRegex(q), 'i');
      andClauses.push({
        $or: [
          { station: safe },
          { division: safe },
          { post: safe },
          { senderName: safe },
          { rawMessage: safe },
          { sourceGroup: safe },
        ],
      });
    }
    if (andClauses.length > 0) query.$and = andClauses;

    const skip = (page - 1) * limit;
    // Fetch a slightly wider window when ranking against user's profile so best matches rise to top
    const fetchLimit = myReqRef ? Math.min(120, Math.max(limit * 3, 60)) : limit;
    const fetchSkip = myReqRef ? 0 : skip;

    const [items, total] = await Promise.all([
      CommunityPost.find(query)
        .sort({ postedAt: -1, createdAt: -1 })
        .skip(fetchSkip)
        .limit(fetchLimit)
        .maxTimeMS(5000)
        .lean(),
      CommunityPost.countDocuments(query).maxTimeMS(5000),
    ]);

    const scoreAgainstProfile = (item: any) => {
      if (!myReqRef) return null;
      const myDivCanon = (findZoneByDivision(myReqRef.division)?.division || myReqRef.division || '').toLowerCase();
      const postDivCanon = (findZoneByDivision(item.division)?.division || item.division || '').toLowerCase();
      const myWantedDivs = (myReqRef.wantedDivisions || []).map((d: string) =>
        (findZoneByDivision(d)?.division || d).toLowerCase()
      );
      const postWantedDivs = (item.wantedDivisions || []).map((d: string) =>
        (findZoneByDivision(d)?.division || d).toLowerCase()
      );

      const postDivMatchesMyWanted =
        myWantedDivs.length > 0 && myWantedDivs.includes(postDivCanon);
      const postWantsMyDiv =
        postWantedDivs.length > 0 && postWantedDivs.includes(myDivCanon);
      const postInMyWantedZone = (myReqRef.wantedZones || []).includes(item.zone);
      const postWantsMyZone = (item.wantedZones || []).includes(myReqRef.zone);

      let score = 60;
      let tier: 'exact-swap' | 'exact' | 'zone-match' | 'nearby' = 'nearby';
      let reason = `Nearby • ${item.division && item.division !== 'Unspecified' ? `${item.division} Division` : item.zone}`;

      if (postDivMatchesMyWanted && postWantsMyDiv) {
        score = 98;
        tier = 'exact-swap';
        reason = 'Exact Division Swap';
      } else if (
        (postDivMatchesMyWanted && (postWantedDivs.length === 0 || postWantsMyZone)) ||
        (postWantsMyDiv && (myWantedDivs.length === 0 || postInMyWantedZone))
      ) {
        score = 88;
        tier = 'exact';
        reason = 'Exact Route Match';
      } else if (postInMyWantedZone && postWantsMyZone) {
        score = 76;
        tier = 'zone-match';
        reason = 'Same Zone Swap';
      } else {
        const nearWant = myWantedDivs.some((wd: string) => areDivisionsNearby(wd, item.division));
        const nearFrom = postWantedDivs.some((pd: string) => areDivisionsNearby(pd, myReqRef.division));
        score = nearWant || nearFrom ? 68 : 62;
        tier = 'nearby';
        reason = `Nearby • ${item.division && item.division !== 'Unspecified' ? `${item.division} Division` : item.zone}`;
      }

      // IREM SC/ST reservation roster warning check
      let categoryWarning: string | undefined;
      const myCat = String(myReqRef.category || 'UR');
      const postCat = String(item.category || 'UR');
      if (['SC', 'ST'].includes(myCat) && myCat !== postCat) {
        score = Math.max(30, score - 18);
        categoryWarning = `Category ${myCat} ↔ ${postCat}: Verify reservation roster eligibility (RBE 131/2017).`;
      } else if (myCat === postCat) {
        score = Math.min(100, score + 2);
      }

      return { score, tier, reason, categoryWarning };
    };

    const isAuthenticated = Boolean(req.user);
    const isAdmin = req.user?.role === 'admin';
    let sanitizedItems = items.map((item: any) => {
      const rank = scoreAgainstProfile(item);
      const base: any = {
        _id: item._id,
        senderName: sanitizeEmployeeDisplayName(item.senderName, item.post, item.division),
        hrmsId: item.hrmsId,
        zone: item.zone,
        division: item.division,
        station: item.station,
        department: item.department,
        post: item.post,
        gradePay: item.gradePay,
        category: item.category,
        wantedZones: item.wantedZones,
        wantedDivisions: item.wantedDivisions,
        wantedStations: item.wantedStations,
        confidence: item.confidence,
        postedAt: item.postedAt,
        createdAt: item.createdAt,
        status: 'Active',
        contactMobile: item.contactMobile
          ? isAuthenticated
            ? item.contactMobile
            : maskPhoneNumber(item.contactMobile)
          : undefined,
        phoneLocked: Boolean(item.contactMobile && !isAuthenticated),
      };
      if (rank) {
        base.matchScore = rank.score;
        base.matchTier = rank.tier;
        base.matchReason = rank.reason;
        if (rank.categoryWarning) base.categoryWarning = rank.categoryWarning;
      }
      if (isAdmin) {
        base.rawMessage = item.rawMessage;
        base.source = item.source;
        base.sourceGroup = item.sourceGroup;
        base.importedBy = item.importedBy;
        base.reportCount = item.reportCount;
      }
      return base;
    });

    if (myReqRef) {
      sanitizedItems.sort((a: any, b: any) => (b.matchScore || 0) - (a.matchScore || 0));
      sanitizedItems = sanitizedItems.slice(skip, skip + limit);
    }

    return res.json({
      items: sanitizedItems,
      total,
      page,
      limit,
      hasMore: skip + items.length < total,
      matchedToProfile: matchMyProfile && Boolean(req.user),
    });
  } catch (err: any) {
    if (handleDbFallbackError(err)) {
      return res.json({ items: [], total: 0, page: 1, limit: 15, hasMore: false, source: 'offline' });
    }
    next(err);
  }
});

// POST /api/community/posts/:id/report — Crowd-moderated outdated/spam reporting
router.post('/posts/:id/report', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found.' });

    const reporter = req.user!.hrmsId.toUpperCase();
    if (post.reportedBy.includes(reporter)) {
      return res.status(409).json({ message: 'You have already reported this post.' });
    }

    post.reportedBy.push(reporter);
    post.reportCount = post.reportedBy.length;
    if (post.reportCount >= 3) {
      post.isActive = false;
    }
    await post.save();

    cache.invalidate('stats:');
    return res.json({
      message: post.isActive
        ? 'Thank you for reporting. This post will be reviewed.'
        : 'Post has been automatically hidden after 3 community reports.',
      reportCount: post.reportCount,
      hidden: !post.isActive,
    });
  } catch (err: any) {
    next(err);
  }
});

// DELETE /api/community/posts/:id — Admin or original importer
router.delete('/posts/:id', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found.' });

    const isOwner = post.importedBy && String(post.importedBy) === req.user!.userId;
    if (req.user!.role !== 'admin' && !isOwner) {
      return res.status(403).json({ message: 'Forbidden: Only admins or the importer can delete this post.' });
    }

    await CommunityPost.deleteOne({ _id: post._id });
    cache.invalidate('stats:');
    return res.json({ success: true });
  } catch (err: any) {
    next(err);
  }
});

// Public Quick-Post rate limiters
const parseBioLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many parse attempts. Please wait a moment.' },
  validate: { xForwardedForHeader: false, default: true },
});

const quickPostLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Posting limit reached for this hour. Please try again shortly.' },
  validate: { xForwardedForHeader: false, default: true },
});

// GET /api/community/listing/:id — Public/authenticated single shareable listing detail (/listing/:id)
router.get('/listing/:id', optionalAuth, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid listing ID.' });
    }

    const siteCfg = await getSiteConfig();
    const maskContact = !req.user && siteCfg.maskGuestContacts;

    const cp = await CommunityPost.findOne({ _id: id, isActive: true }).lean();
    if (cp) {
      const mobile = cp.contactMobile
        ? maskContact
          ? maskPhoneNumber(cp.contactMobile)
          : cp.contactMobile
        : undefined;
      const routeQuery = [
        cp.division && cp.division !== 'Unspecified' ? cp.division : cp.zone,
        (cp.wantedDivisions?.[0] || cp.wantedZones?.[0]) ? 'to' : '',
        cp.wantedDivisions?.[0] || cp.wantedZones?.[0] || '',
        cp.post && cp.post !== 'Unspecified' ? cp.post : '',
      ]
        .filter(Boolean)
        .join(' ');
      return res.json({
        listing: {
          id: String(cp._id),
          listingType: 'pool',
          badgeLabel: 'Active',
          name: sanitizeEmployeeDisplayName(cp.senderName),
          hrmsId: cp.hrmsId,
          zone: cp.zone,
          division: cp.division,
          station: cp.station,
          department: cp.department,
          post: cp.post,
          gradePay: cp.gradePay,
          category: cp.category,
          wantedZones: cp.wantedZones || [],
          wantedDivisions: cp.wantedDivisions || [],
          contactMobile: mobile,
          phoneLocked: Boolean(maskContact && cp.contactMobile),
          isVerified: false,
          updatedAt: cp.updatedAt ? new Date(cp.updatedAt).toISOString() : undefined,
        },
        routeQuery,
      });
    }

    const tr: any = await TransferRequest.findOne({ _id: id, isActive: true })
      .populate('userId', 'name hrmsId mobile isVerified')
      .lean();
    if (!tr || !tr.userId) {
      return res.status(404).json({ message: 'Listing not found or no longer active.' });
    }

    const u = tr.userId;
    const routeQuery = [
      tr.division && tr.division !== 'Unspecified' ? tr.division : tr.zone,
      (tr.wantedDivisions?.[0] || tr.wantedZones?.[0]) ? 'to' : '',
      tr.wantedDivisions?.[0] || tr.wantedZones?.[0] || '',
      tr.post && tr.post !== 'Unspecified' ? tr.post : '',
    ]
      .filter(Boolean)
      .join(' ');

    return res.json({
      listing: {
        id: String(tr._id),
        listingType: 'hrms',
        badgeLabel: u.isVerified ? 'Verified' : 'Active',
        name: u.name,
        hrmsId: u.hrmsId,
        zone: tr.zone,
        division: tr.division,
        station: tr.station,
        department: tr.department,
        post: tr.post,
        gradePay: tr.gradePay,
        category: tr.category,
        wantedZones: tr.wantedZones || [],
        wantedDivisions: tr.wantedDivisions || [],
        contactMobile: u.mobile ? (maskContact ? maskPhoneNumber(u.mobile) : u.mobile) : undefined,
        phoneLocked: Boolean(maskContact && u.mobile),
        isVerified: Boolean(u.isVerified),
        updatedAt: tr.updatedAt ? new Date(tr.updatedAt).toISOString() : undefined,
      },
      routeQuery,
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/community/parse-bio — Public 10-second smart bio-data parser + instant match preview
router.post('/parse-bio', parseBioLimiter, async (req: Request, res: Response) => {
  const text = String(req.body?.text || '').trim().slice(0, 2500);
  if (text.length < 12) {
    return res.status(400).json({ message: 'Please paste a mutual transfer message (at least 12 characters).' });
  }

  const parsed = parseChatDump({
    rawText: text,
    format: 'raw',
    source: 'manual',
    sourceGroup: 'IRMutual Direct Post',
    maxPosts: 1,
  });

  const best = parsed.posts[0];
  if (!best) {
    return res.json({
      extracted: null,
      preview: { exactTotal: 0, nearbyTotal: 0, chainCount: 0 },
      message: 'Could not auto-detect details. Please fill the Guided Form tab directly.',
    });
  }

  const extracted = {
    name: best.senderName && best.senderName !== 'Group Member' ? sanitizeEmployeeDisplayName(best.senderName) : '',
    zone: best.zone || '',
    division: best.division && best.division !== 'Unspecified' ? best.division : '',
    station: best.station && best.station !== 'Unspecified' ? best.station : '',
    department: normalizeDepartment(best.department || ''),
    post: best.post && best.post !== 'Unspecified' ? best.post : '',
    gradePay: best.gradePay || '',
    category: best.category || 'UR',
    wantedZones: best.wantedZones || [],
    wantedDivisions: best.wantedDivisions || [],
    contactMobile: best.contactMobile || '',
    hrmsId: best.hrmsId || '',
    confidence: best.confidence,
  };

  let preview = { exactTotal: 0, nearbyTotal: 0, chainCount: 0 };
  if (isDbConnected() && (extracted.division || extracted.zone)) {
    try {
      const q = [
        extracted.division || extracted.zone,
        extracted.wantedDivisions[0] || extracted.wantedZones[0] ? 'to' : '',
        extracted.wantedDivisions[0] || extracted.wantedZones[0] || '',
        extracted.post,
        extracted.gradePay,
      ]
        .filter(Boolean)
        .join(' ');
      const sr = await executeSmartSearch({
        q,
        includeNearby: true,
        isAuthenticated: false,
        limit: 4,
      });
      preview = {
        exactTotal: sr.exactTotal,
        nearbyTotal: sr.nearbyTotal,
        chainCount: sr.chainRoutes.length,
      };
    } catch {
      // non-fatal preview error
    }
  }

  return res.json({ extracted, preview });
});

// POST /api/community/quick-post — Public or authenticated 1-step transfer submission + instant live matches
router.post('/quick-post', quickPostLimiter, optionalAuth, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const body = req.body || {};
    const name = sanitizeEmployeeDisplayName(String(body.name || '').trim().slice(0, 80));
    const zone = String(body.zone || '').trim();
    const division = String(body.division || 'Unspecified').trim().slice(0, 80);
    const station = String(body.station || 'Unspecified').trim().slice(0, 60);
    const department = normalizeDepartment(String(body.department || '').trim());
    const post = String(body.post || 'Unspecified').trim().slice(0, 80);
    const gradePay = String(body.gradePay || '1900').replace(/\D/g, '').slice(0, 6) || '1900';
    const allowedCats = ['UR', 'OBC', 'SC', 'ST', 'EWS'];
    const rawCat = String(body.category || 'UR').toUpperCase();
    const category = (allowedCats.includes(rawCat) ? rawCat : 'UR') as 'UR' | 'OBC' | 'SC' | 'ST' | 'EWS';
    const wantedZones: string[] = Array.isArray(body.wantedZones)
      ? body.wantedZones.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 6)
      : String(body.wantedZones || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6);
    const wantedDivisions: string[] = Array.isArray(body.wantedDivisions)
      ? body.wantedDivisions.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 8)
      : String(body.wantedDivisions || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8);
    const contactMobile = String(body.contactMobile || '').replace(/\D/g, '').slice(-10);
    const hrmsId = String(body.hrmsId || req.user?.hrmsId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

    if (!name || !zone || wantedZones.length === 0) {
      return res.status(400).json({
        message: 'Name, current zone, and at least one wanted zone are required.',
      });
    }

    let savedListing: any = null;
    if (req.user?.userId) {
      savedListing = await TransferRequest.findOneAndUpdate(
        { userId: req.user.userId },
        {
          $set: {
            userId: req.user.userId,
            zone,
            division: division || 'Unspecified',
            station: station.toUpperCase(),
            department,
            post: post || 'Unspecified',
            gradePay,
            category,
            wantedZones,
            wantedDivisions,
            isActive: true,
            transferStatus: 'active',
            completedAt: null,
          },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
    } else {
      const rawMessage = `Name: ${name} | From: ${division}, ${zone}${station !== 'Unspecified' ? ` (${station})` : ''} | Post: ${post} (${department}, GP ${gradePay}, ${category}) | Want: ${wantedDivisions.length ? wantedDivisions.join(', ') : wantedZones.join(', ')}${contactMobile.length === 10 ? ` | Mob: ${contactMobile}` : ''}`;
      const contentHash = computeContentHash({
        senderName: name,
        zone,
        department,
        gradePay,
        contactMobile: contactMobile.length === 10 ? contactMobile : undefined,
        wantedZones,
        rawMessage,
      });
      const dedupKey = computeDedupKey({
        zone,
        division,
        department,
        gradePay,
        contactMobile: contactMobile.length === 10 ? contactMobile : undefined,
        hrmsId: hrmsId || undefined,
        wantedZones,
        wantedDivisions,
        senderName: name,
      });

      const expiresAt = new Date(Date.now() + 1825 * 24 * 60 * 60 * 1000);
      savedListing = await CommunityPost.findOneAndUpdate(
        { dedupKey },
        {
          $set: {
            contentHash,
            dedupKey,
            source: 'manual',
            sourceGroup: 'IRMutual Direct Post',
            senderName: name,
            contactMobile: contactMobile.length === 10 ? contactMobile : undefined,
            hrmsId: hrmsId || undefined,
            zone,
            division: division || 'Unspecified',
            station: station || 'Unspecified',
            department,
            post: post || 'Unspecified',
            gradePay,
            category,
            wantedZones,
            wantedDivisions,
            wantedStations: [],
            rawMessage,
            confidence: 95,
            postedAt: new Date(),
            isActive: true,
            expiresAt,
          },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
    }

    cache.invalidate('stats:');
    cache.invalidate('analytics:');
    cache.invalidate('matches:');
    cache.invalidate('smart:');
    cache.invalidate('community:');
    cache.invalidate('sahayak:');

    triggerMatchingAlertsForListing({
      listingId: savedListing?._id
        ? `${req.user?.userId ? 'hrms' : 'pool'}-${String(savedListing._id)}`
        : undefined,
      userId: req.user?.userId,
      senderName: name,
      zone,
      division,
      wantedZones,
      wantedDivisions,
      department,
      post,
      gradePay,
      category,
    }).catch(() => {});

    if (req.user?.userId) {
      runAutoMatchForUser(req.user.userId, req.user.hrmsId).catch(() => {});
    }

    const matchQuery = [
      division && division !== 'Unspecified' ? division : zone,
      'to',
      wantedDivisions[0] || wantedZones[0],
      post && post !== 'Unspecified' ? post : '',
      gradePay,
    ]
      .filter(Boolean)
      .join(' ');

    const sr = await executeSmartSearch({
      q: matchQuery,
      includeNearby: true,
      isAuthenticated: Boolean(req.user?.userId),
      limit: 6,
    });

    return res.status(201).json({
      ok: true,
      message: 'Your mutual transfer listing is now live!',
      listing: {
        name,
        hrmsId: hrmsId || undefined,
        zone,
        division,
        station,
        department,
        post,
        gradePay,
        category,
        wantedZones,
        wantedDivisions,
        contactMobile: contactMobile.length === 10 ? contactMobile : undefined,
        listingType: req.user?.userId ? 'hrms' : 'pool',
      },
      matchQuery,
      instantMatches: {
        exactItems: sr.exactItems.slice(0, 4),
        exactTotal: sr.exactTotal,
        nearbyItems: sr.nearbyItems.slice(0, 2),
        nearbyTotal: sr.nearbyTotal,
        chainRoutes: sr.chainRoutes.slice(0, 2),
      },
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/community/telegram-webhook — Optional live Telegram Bot ingestion endpoint
router.post('/telegram-webhook', async (req: Request, res: Response) => {
  if (!ENV.TELEGRAM_WEBHOOK_SECRET) {
    return res.status(503).json({ message: 'Telegram webhook is not configured on this server.' });
  }

  const secretHeader = String(req.headers['x-telegram-bot-api-secret-token'] || '');
  if (!secretHeader || secretHeader !== ENV.TELEGRAM_WEBHOOK_SECRET) {
    return res.status(401).json({ message: 'Invalid webhook secret token.' });
  }

  if (!isDbConnected()) {
    return res.status(200).json({ ok: true, skipped: 'db_offline' });
  }

  try {
    const msg = req.body?.message || req.body?.channel_post;
    const text = String(msg?.text || msg?.caption || '').trim();
    if (!text || text.length < 20) {
      return res.status(200).json({ ok: true, skipped: 'empty_or_short' });
    }

    const groupTitle = String(msg?.chat?.title || 'Telegram Mutual Group').slice(0, 120);
    const sender = [msg?.from?.first_name, msg?.from?.last_name].filter(Boolean).join(' ').trim();
    const parsed = parseChatDump({
      rawText: text,
      format: 'raw',
      source: 'telegram',
      sourceGroup: groupTitle,
      maxPosts: 3,
    });

    const expiresAt = new Date(Date.now() + 1825 * 24 * 60 * 60 * 1000);
    let saved = 0;

    for (const p of parsed.posts) {
      if (p.confidence < 55) continue;
      const result = await CommunityPost.updateOne(
        { contentHash: p.contentHash },
        {
          $setOnInsert: {
            contentHash: p.contentHash,
            source: 'telegram',
            sourceGroup: groupTitle,
            senderName: p.senderName !== 'Group Member' ? p.senderName : sender || 'Telegram Member',
            contactMobile: p.contactMobile,
            hrmsId: p.hrmsId,
            zone: p.zone,
            division: p.division,
            station: p.station,
            department: p.department,
            post: p.post,
            gradePay: p.gradePay,
            category: p.category,
            wantedZones: p.wantedZones,
            wantedDivisions: p.wantedDivisions,
            wantedStations: p.wantedStations,
            rawMessage: p.rawMessage,
            confidence: p.confidence,
            postedAt: msg?.date ? new Date(msg.date * 1000) : new Date(),
            isActive: true,
            reportCount: 0,
            reportedBy: [],
            expiresAt,
          },
        },
        { upsert: true }
      );
      if (result.upsertedCount) {
        saved++;
        const upId = (result as any)?.upsertedId?._id || (result as any)?.upsertedId;
        triggerMatchingAlertsForListing({
          listingId: upId ? `pool-${String(upId)}` : undefined,
          senderName: p.senderName !== 'Group Member' ? p.senderName : sender || 'Telegram Member',
          zone: p.zone,
          division: p.division,
          wantedZones: p.wantedZones,
          wantedDivisions: p.wantedDivisions,
          department: p.department,
          post: p.post,
          gradePay: p.gradePay,
          category: p.category,
          source: 'telegram',
        }).catch(() => {});
      }
    }

    if (saved > 0) {
      cache.invalidate('stats:');
      cache.invalidate('community:');
    }
    return res.status(200).json({ ok: true, saved });
  } catch (err: any) {
    console.error('[TelegramWebhookError]', err?.message || err);
    return res.status(200).json({ ok: true, saved: 0 });
  }
});

export default router;
