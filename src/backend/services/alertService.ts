import { SearchAlert } from '../models/SearchAlert';
import { Notification } from '../models/Notification';
import { isDbConnected } from '../config/db';

export interface ListingAlertCandidate {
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
}

const ciEq = (a?: string, b?: string) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

const ciIncludes = (list: string[] | undefined, value?: string) =>
  Boolean(
    value &&
      Array.isArray(list) &&
      list.some((item) => item && item.trim().toLowerCase() === value.trim().toLowerCase())
  );

/**
 * Matches a newly created/updated listing against active SearchAlerts
 * and fires in-app Notifications asynchronously.
 */
export async function triggerMatchingAlertsForListing(
  listing: ListingAlertCandidate
): Promise<number> {
  if (!isDbConnected() || !listing?.zone) return 0;

  try {
    const query: Record<string, any> = { isActive: true };
    if (listing.userId) {
      query.userId = { $ne: listing.userId };
    }

    const alerts = await SearchAlert.find(query).limit(200).maxTimeMS(4000).lean();
    if (!alerts.length) return 0;

    const matchedAlerts: typeof alerts = [];

    for (const alert of alerts) {
      // Grade pay mismatch filter (when alert specifies GP and listing specifies GP)
      if (alert.gradePay && listing.gradePay && alert.gradePay !== listing.gradePay) {
        continue;
      }

      // Location matching:
      // 1) Alert wants someone posted in toDivision/toZone
      const targetDivMatch = alert.toDivision ? ciEq(alert.toDivision, listing.division) : false;
      const targetZoneMatch = alert.toZone ? ciEq(alert.toZone, listing.zone) : false;

      // 2) Reverse-swap match: alert user is at fromDivision/fromZone and new listing wants that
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
        matchedAlerts.push(alert);
      }
    }

    if (!matchedAlerts.length) return 0;

    const now = new Date();
    const labelLoc = listing.division && listing.division !== 'Unspecified'
      ? `${listing.division} (${listing.zone})`
      : listing.zone;
    const wantedLabel =
      (listing.wantedDivisions && listing.wantedDivisions.length > 0
        ? listing.wantedDivisions.slice(0, 2).join(', ')
        : (listing.wantedZones || []).slice(0, 2).join(', ')) || 'Open';

    await Promise.all([
      Notification.insertMany(
        matchedAlerts.map((a) => ({
          userId: a.userId,
          type: 'match_found',
          title: `New Match Alert: ${a.label}`,
          message: `${listing.senderName || 'Railway Employee'} (${listing.post || listing.department || 'Staff'}${listing.gradePay ? `, GP ₹${listing.gradePay}` : ''}) posted ${labelLoc} → ${wantedLabel}.`,
        })),
        { ordered: false }
      ).catch(() => {}),
      SearchAlert.updateMany(
        { _id: { $in: matchedAlerts.map((a) => a._id) } },
        { $inc: { matchCount: 1 }, $set: { lastMatchedAt: now } }
      ).catch(() => {}),
    ]);

    return matchedAlerts.length;
  } catch (err: any) {
    console.warn('[AlertService] Skipped:', err?.message || err);
    return 0;
  }
}
