import {
  DIVISION_TO_ZONE,
  MAJOR_STATION_MAP,
  PAY_LEVEL_TO_GP,
  ZONE_ALIASES,
  areDivisionsNearby,
  escapeRegex,
  evaluatePostCadreCompatibility,
  findZoneByDivision,
  getAllZonesForDivision,
  getDivisionProximityRank,
  getNearbyDivisions,
  normalizeDepartment,
  resolvePostCadre,
  resolvePostAndDepartment,
  sanitizeEmployeeDisplayName,
  type SocialCategory,
} from '../../data/railwayMasterData';
import { TransferRequest } from '../models/TransferRequest';
import { CommunityPost } from '../models/CommunityPost';
import { getSiteConfig } from '../models/SiteConfig';
import { isDbConnected } from '../config/db';
import { maskPhoneNumber } from '../middlewares/security';
import { cache } from './cacheService';

export interface ParsedLocation {
  zone: string;
  zones: string[];
  division?: string;
  station?: string;
  label: string;
}

export interface InterpretedQuery {
  rawQuery: string;
  direction: 'any' | 'to' | 'from' | 'route';
  targetLocation: ParsedLocation | null;
  fromLocation: ParsedLocation | null;
  toLocation: ParsedLocation | null;
  nearbyDivisions: Array<{ division: string; zone: string }>;
  department: string | null;
  post: string | null;
  gradePay: string | null;
  category: SocialCategory | null;
  summaryText: string;
}

export type MatchTier = 'exact-swap' | 'exact' | 'zone-match' | 'nearby';

export interface UnifiedListing {
  id: string;
  listingType: 'hrms' | 'pool';
  badgeLabel: 'Verified' | 'Active';
  name: string;
  hrmsId?: string;
  zone: string;
  division: string;
  station: string;
  department: string;
  post: string;
  gradePay: string;
  category: string;
  wantedZones: string[];
  wantedDivisions: string[];
  wantedStations: string[];
  contactMobile?: string;
  phoneLocked: boolean;
  isVerified: boolean;
  updatedAt: string;
  matchReason: string;
  matchScore?: number;
  matchTier?: MatchTier;
  isNearby: boolean;
}

export interface FollowUpChip {
  id: string;
  label: string;
  query: string;
  kind: 'direction' | 'nearby' | 'post' | 'gp';
}

export interface SmartChainNode {
  id: string;
  hrmsId: string;
  name: string;
  zone: string;
  division: string;
  station?: string;
  department: string;
  post?: string;
  gradePay: string;
  category: string;
  wantedZones: string[];
  wantedDivisions?: string[];
  isVerified?: boolean;
  listingType: 'you' | 'hrms' | 'pool';
  contactMobile?: string;
  phoneLocked?: boolean;
}

export interface SmartChainRoute {
  id: string;
  type: '3-way';
  matchScore: number;
  quality: 'high' | 'medium' | 'low';
  bridgeLabel: string;
  summary: string;
  isNearbyBridge: boolean;
  categoryWarning?: string;
  cycle: SmartChainNode[];
  legQualities: Array<'high' | 'medium' | 'low'>;
}

export interface SmartSearchResult {
  interpreted: InterpretedQuery;
  exactItems: UnifiedListing[];
  exactTotal: number;
  page?: number;
  hasMore?: boolean;
  nearbyItems: UnifiedListing[];
  nearbyTotal: number;
  chainRoutes: SmartChainRoute[];
  followUpSuggestions: FollowUpChip[];
  source: 'live' | 'offline';
}

const escapeAlias = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SORTED_DIV_KEYS = Object.keys(DIVISION_TO_ZONE)
  .filter((k) => k.length >= 3 && !['the', 'and', 'all', 'for'].includes(k))
  .sort((a, b) => b.length - a.length);
const DIV_RE = new RegExp(`(?<![a-z0-9])(?:${SORTED_DIV_KEYS.map(escapeAlias).join('|')})(?![a-z0-9])`, 'gi');

const SORTED_ZONE_KEYS = Object.keys(ZONE_ALIASES)
  .filter((k) => k.length >= 2)
  .sort((a, b) => b.length - a.length);
const ZONE_RE = new RegExp(`(?<![a-z0-9])(?:${SORTED_ZONE_KEYS.map(escapeAlias).join('|')})(?![a-z0-9])`, 'gi');

const ARROW_RE = /(?:->|→|=>|<->|↔)/;
const SE_TO_RE = /\s+\b(?:se|to)\b\s+/i;

function makeParsedLocation(zone: string, division?: string, station?: string, displayLabel?: string): ParsedLocation {
  const zones = division ? getAllZonesForDivision(division) : [zone];
  const uniqueZones = zones.length > 0 ? Array.from(new Set([zone, ...zones])) : [zone];
  return {
    zone,
    zones: uniqueZones,
    division,
    station,
    label: displayLabel || (division ? `${division} (${zone})` : zone),
  };
}

function getDivisionRegexPattern(loc: ParsedLocation): RegExp | null {
  if (!loc.division) return null;
  const low = loc.division.toLowerCase();
  if (low === 'mumbai' || low === 'mumbai central') {
    return /^(?:mumbai|mumbai\s*central)/i;
  }
  return new RegExp(escapeRegex(loc.division), 'i');
}

function divisionMatchesLoc(divName: string | undefined, loc: ParsedLocation): boolean {
  if (!divName || divName === 'Unspecified') return false;
  if (!loc.division) return false;
  const dLow = divName.toLowerCase().trim();
  const targetLow = loc.division.toLowerCase().trim();
  if (targetLow === 'mumbai' || targetLow === 'mumbai central') {
    return dLow.startsWith('mumbai');
  }
  const canonA = findZoneByDivision(dLow)?.division?.toLowerCase();
  const canonB = findZoneByDivision(targetLow)?.division?.toLowerCase();
  if (canonA && canonB && canonA === canonB) return true;
  return dLow.includes(targetLow) || targetLow.includes(dLow);
}

function zoneMatchesLoc(zoneName: string | undefined, loc: ParsedLocation): boolean {
  if (!zoneName) return false;
  return loc.zones.some((z) => z.toLowerCase() === zoneName.toLowerCase());
}

function extractSingleLocation(segment: string): ParsedLocation | null {
  if (!segment || !segment.trim()) return null;

  // 1. Check divisions / cities first (most specific & accurate)
  const divMatches = [...segment.matchAll(DIV_RE)];
  if (divMatches.length > 0) {
    const info = DIVISION_TO_ZONE[divMatches[0][0].toLowerCase()];
    if (info) {
      return makeParsedLocation(info.zone, info.division);
    }
  }

  // 2. Check explicit station codes
  const upperTokens = segment.toUpperCase().match(/\b[A-Z]{2,4}\b/g) || [];
  for (const tok of upperTokens) {
    if (['SC', 'ST', 'UR', 'GP', 'SM', 'LP', 'JE', 'TO', 'SE', 'ME', 'HU', 'KE', 'IN'].includes(tok)) continue;
    const st = MAJOR_STATION_MAP[tok];
    if (st) {
      return makeParsedLocation(st.zone, st.division, tok, `${st.name} (${st.division})`);
    }
  }

  // 3. Check zone aliases
  const zoneMatches = [...segment.matchAll(ZONE_RE)];
  for (const m of zoneMatches) {
    const key = m[0].toLowerCase();
    if (key === 'sr' && /^sr\.?\s*(?:clerk|guard|cc|cctc|tech|alp|lp|sm|je|sse)\b/i.test(segment.slice(m.index ?? 0))) {
      continue;
    }
    const zName = ZONE_ALIASES[key];
    if (zName) {
      return makeParsedLocation(zName);
    }
  }

  return null;
}

function extractAllLocations(text: string): ParsedLocation[] {
  const results: Array<{ index: number; loc: ParsedLocation }> = [];
  const seen = new Set<string>();
  const add = (index: number, loc: ParsedLocation) => {
    const k = `${loc.division || loc.zone}`.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      results.push({ index, loc });
    }
  };

  for (const m of text.matchAll(DIV_RE)) {
    const info = DIVISION_TO_ZONE[m[0].toLowerCase()];
    if (info) add(m.index ?? 0, makeParsedLocation(info.zone, info.division));
  }

  const upperRegex = /\b[A-Z]{2,4}\b/g;
  const upperText = text.toUpperCase();
  for (const m of upperText.matchAll(upperRegex)) {
    const tok = m[0];
    if (['SC', 'ST', 'UR', 'GP', 'SM', 'LP', 'JE', 'TO', 'SE', 'ME', 'HU', 'KE', 'IN'].includes(tok)) continue;
    const st = MAJOR_STATION_MAP[tok];
    if (st && !seen.has(st.division.toLowerCase())) {
      add(m.index ?? 0, makeParsedLocation(st.zone, st.division, tok, `${st.name} (${st.division})`));
    }
  }

  for (const m of text.matchAll(ZONE_RE)) {
    const key = m[0].toLowerCase();
    if (key === 'sr' && /^sr\.?\s*(?:clerk|guard|cc|cctc|tech|alp|lp|sm|je|sse)\b/i.test(text.slice(m.index ?? 0))) {
      continue;
    }
    const zName = ZONE_ALIASES[key];
    if (zName && !results.some((r) => r.loc.zones.includes(zName))) {
      add(m.index ?? 0, makeParsedLocation(zName));
    }
  }

  results.sort((a, b) => a.index - b.index);
  return results.map((r) => r.loc);
}

export function parseNaturalTransferQuery(rawQuery: string): InterpretedQuery {
  const q = String(rawQuery || '').trim();
  const low = q.toLowerCase();

  let direction: InterpretedQuery['direction'] = 'any';
  let fromLocation: ParsedLocation | null = null;
  let toLocation: ParsedLocation | null = null;
  let targetLocation: ParsedLocation | null = null;

  // 1. Destination-first + from/se phrasing (MUST run before naive se/to/from split!)
  //    Examples: "jaipur jana hai kota se", "muje jaipur jana h bhavnagar se", "need jaipur from kota", "jaipur chahiye kota se", "jaipur aana h kota se"
  const destFirstMatch =
    q.match(/^(?:want\s+(?:transfer\s+)?(?:to\s+)?|need\s+|looking\s+for\s+)?(.+?)\s+(?:jana\s*hai|jaana\s*hai|jana\s*h|jaana\s*h|aana\s*hai|aana\s*h|chahiye|chahye|from)\s+(.+)$/i) ||
    q.match(/^(?:want\s+(?:transfer\s+)?(?:to\s+)?|need\s+)?(.+?)\s+(?:ke\s+liye\s+)?se\s+(.+)$/i);

  if (destFirstMatch) {
    const firstPart = destFirstMatch[1].trim();
    const secondPart = destFirstMatch[2].trim();
    const isExplicitDestFirst =
      /\b(?:jana\s*hai|jaana\s*hai|jana\s*h|jaana\s*h|aana\s*hai|aana\s*h|chahiye|chahye|from)\b/i.test(destFirstMatch[0]);

    if (isExplicitDestFirst) {
      const destLoc = extractSingleLocation(firstPart);
      // Clean trailing words like "se" from second part
      const srcClean = secondPart.replace(/\b(?:se|posted|hu|hun|mein|me)\b/gi, ' ').trim();
      const srcLoc = extractSingleLocation(srcClean);
      if (destLoc && srcLoc && (destLoc.division !== srcLoc.division || destLoc.zone !== srcLoc.zone)) {
        direction = 'route';
        fromLocation = srcLoc;
        toLocation = destLoc;
        targetLocation = destLoc;
      }
    }
  }

  // 2. Posted-first two-location phrasing:
  //    Examples: "mai kota me posted hu jaipur chahiye", "posted in kota want jaipur", "working in kota need jaipur"
  if (direction !== 'route') {
    const postedFirstMatch = q.match(
      /(?:posted\s+(?:in|at)|working\s+(?:in|at)|mai|main|me)\s+(.+?)\s+(?:me\s*posted\s*hu|mein\s*hu|me\s*hu|me\s*hun|want(?:ed)?|need|chahiye|chahye|to)\s+(.+)$/i
    );
    if (postedFirstMatch) {
      const srcLoc = extractSingleLocation(postedFirstMatch[1]);
      const destLoc = extractSingleLocation(postedFirstMatch[2]);
      if (srcLoc && destLoc && (srcLoc.division !== destLoc.division || srcLoc.zone !== destLoc.zone)) {
        direction = 'route';
        fromLocation = srcLoc;
        toLocation = destLoc;
        targetLocation = destLoc;
      }
    }
  }

  // 3. Standard explicit route phrasing:
  //    Examples: "kota se jaipur", "kota to jaipur", "from kota to jaipur", "WR -> NWR", "kota <-> jaipur"
  if (direction !== 'route') {
    const qStripped = q.replace(/^\s*from\s+/i, '');
    const mArrow = ARROW_RE.exec(qStripped);
    const mSep = !mArrow ? SE_TO_RE.exec(qStripped) : null;
    const sep = mArrow || mSep;

    if (sep && sep.index > 0) {
      const left = qStripped.slice(0, sep.index).trim();
      const right = qStripped.slice(sep.index + sep[0].length).trim();
      const leftLoc = extractSingleLocation(left);
      const rightLoc = extractSingleLocation(right);
      if (leftLoc && rightLoc && (leftLoc.division !== rightLoc.division || leftLoc.zone !== rightLoc.zone)) {
        direction = 'route';
        fromLocation = leftLoc;
        toLocation = rightLoc;
        targetLocation = rightLoc;
      }
    }
  }

  // 4. Fallback: detect two ordered locations if still not resolved
  if (direction !== 'route' && !targetLocation) {
    const locs = extractAllLocations(q);
    if (locs.length > 0) {
      targetLocation = locs[0];
      if (
        /\b(?:jana\s*hai|jaana\s*hai|jana\s*h|jaana\s*h|aana\s*hai|aana\s*h|want(?:ed)?|chahiye|chahye|need|to\s+go|looking\s+for|transfer\s+to)\b/i.test(
          low
        )
      ) {
        direction = 'to';
      } else if (
        /\b(?:posted\s+(?:in|at)|working\s+(?:in|at)|mein\s*hu|me\s*hu|me\s*hun|se\s+transfer|se\s+nikal|leaving)\b/i.test(
          low
        )
      ) {
        direction = 'from';
      } else if (/\bfrom\b/i.test(low)) {
        direction = 'from';
      } else if (/\bse\b/i.test(low) && !/\bse\s+mutual\b/i.test(low)) {
        direction = 'from';
      } else {
        direction = 'any';
      }
    }
  }

  // Extract post/department
  const postRes = resolvePostAndDepartment(q);
  const department = postRes ? normalizeDepartment(postRes.department) : null;
  const post = postRes ? postRes.post : null;

  // Extract grade pay / pay level
  let gradePay: string | null = null;
  const gpMatch = q.match(/(?:grade\s*pay|g\.?p\.?)[\s:₹.\-]*(1800|1900|2000|2400|2800|4200|4600|4800|5400)\b/i);
  if (gpMatch) {
    gradePay = gpMatch[1];
  } else {
    const bareGp = q.match(/\b(1800|1900|2000|2400|2800|4200|4600|4800|5400)\b/);
    if (bareGp) {
      gradePay = bareGp[1];
    } else {
      const lvlMatch = q.match(/(?:pay\s*level|level|(?<![a-z])l[\s-]?)(10|[1-9])\b/i);
      if (lvlMatch && PAY_LEVEL_TO_GP[lvlMatch[1]]) gradePay = PAY_LEVEL_TO_GP[lvlMatch[1]];
      else if (/\bgroup[\s-]?d\b/i.test(q)) gradePay = '1800';
    }
  }

  // Extract social category
  let category: SocialCategory | null = null;
  if (/\bOBC\b/i.test(q)) category = 'OBC';
  else if (/\bEWS\b/i.test(q)) category = 'EWS';
  else if (/\b(?:UR|GENERAL)\b/i.test(q)) category = 'UR';
  else if (/(?<![A-Za-z])SC(?![A-Za-z])/.test(q) && !/\bSCR\b/i.test(q)) category = 'SC';
  else if (/(?<![A-Za-z])ST(?![A-Za-z])/.test(q)) category = 'ST';

  const nearbyDivisions = targetLocation ? getNearbyDivisions(targetLocation.division, targetLocation.zone) : [];

  // Human-readable understanding summary
  const summaryText = buildSummaryText({
    rawQuery: q,
    direction,
    targetLocation,
    fromLocation,
    toLocation,
    post,
    gradePay,
    category,
  });

  return {
    rawQuery: q,
    direction,
    targetLocation,
    fromLocation,
    toLocation,
    nearbyDivisions,
    department,
    post,
    gradePay,
    category,
    summaryText,
  };
}

function buildSummaryText(opts: {
  rawQuery: string;
  direction: InterpretedQuery['direction'];
  targetLocation: ParsedLocation | null;
  fromLocation: ParsedLocation | null;
  toLocation: ParsedLocation | null;
  post: string | null;
  gradePay: string | null;
  category: SocialCategory | null;
}): string {
  const parts: string[] = [];
  if (opts.direction === 'route' && opts.fromLocation && opts.toLocation) {
    parts.push(
      `Route: ${opts.fromLocation.division || opts.fromLocation.zone} ⇄ ${opts.toLocation.division || opts.toLocation.zone}`
    );
  } else if (opts.targetLocation) {
    const dirLabel =
      opts.direction === 'to'
        ? `Posted in ${opts.targetLocation.division || opts.targetLocation.zone} (wanting out)`
        : opts.direction === 'from'
          ? `Seeking transfer to ${opts.targetLocation.division || opts.targetLocation.zone}`
          : `${opts.targetLocation.division || opts.targetLocation.zone} (${opts.targetLocation.zone})`;
    parts.push(dirLabel);
  }
  if (opts.post) parts.push(opts.post);
  if (opts.gradePay) parts.push(`GP ₹${opts.gradePay}`);
  if (opts.category) parts.push(opts.category);

  return parts.length > 0
    ? parts.join(' • ')
    : opts.rawQuery
      ? `Showing matches for "${opts.rawQuery}"`
      : 'All-India Mutual Transfers';
}

function buildLocationQuery(interpreted: InterpretedQuery, isCommunity: boolean): Record<string, any> {
  const filter: Record<string, any> = { isActive: true };

  if (interpreted.department) filter.department = interpreted.department;
  if (interpreted.gradePay) filter.gradePay = interpreted.gradePay;
  if (interpreted.category) filter.category = interpreted.category;

  if (interpreted.direction === 'route' && interpreted.fromLocation && interpreted.toLocation) {
    // User is in fromLocation, wants to go to toLocation -> find people posted in toLocation wanting fromLocation!
    const fromDivRe = getDivisionRegexPattern(interpreted.fromLocation);
    const toDivRe = getDivisionRegexPattern(interpreted.toLocation);

    const toClauses: any[] = [{ zone: { $in: interpreted.toLocation.zones } }];
    if (toDivRe) toClauses.push({ division: toDivRe });

    const wantFromClauses: any[] = [{ wantedZones: { $in: interpreted.fromLocation.zones } }];
    if (fromDivRe) wantFromClauses.push({ wantedDivisions: fromDivRe });

    filter.$and = [{ $or: toClauses }, { $or: wantFromClauses }];
    return filter;
  }

  if (interpreted.targetLocation) {
    const loc = interpreted.targetLocation;
    const divRe = getDivisionRegexPattern(loc);
    const currentClause = divRe
      ? { $or: [{ division: divRe }, { zone: { $in: loc.zones }, division: 'Unspecified' }] }
      : { zone: { $in: loc.zones } };

    const wantedClause = divRe
      ? { $or: [{ wantedDivisions: divRe }, { wantedZones: { $in: loc.zones } }] }
      : { wantedZones: { $in: loc.zones } };

    if (interpreted.direction === 'to') {
      Object.assign(filter, currentClause);
    } else if (interpreted.direction === 'from') {
      Object.assign(filter, wantedClause);
    } else {
      filter.$or = [currentClause, wantedClause];
    }
    return filter;
  }

  if (interpreted.rawQuery && !interpreted.department && !interpreted.gradePay && !interpreted.category) {
    const safe = new RegExp(escapeRegex(interpreted.rawQuery.slice(0, 60)), 'i');
    filter.$or = isCommunity
      ? [{ division: safe }, { station: safe }, { post: safe }, { zone: safe }, { senderName: safe }]
      : [{ division: safe }, { station: safe }, { post: safe }, { zone: safe }];
  }

  return filter;
}

/**
 * Checks whether a candidate matches a route's division requirements without
 * conflicting explicit divisions (e.g. Jodhpur -> Jabalpur must NOT appear as exact for Kota -> Jaipur).
 */
function evaluateRouteStrictness(
  item: { zone: string; division: string; wantedZones: string[]; wantedDivisions: string[] },
  fromLoc: ParsedLocation,
  toLoc: ParsedLocation
): 'exact-swap' | 'zone-match' | 'conflict' {
  const postedDivMatch = !toLoc.division || divisionMatchesLoc(item.division, toLoc);
  const postedDivUnspecified = !item.division || item.division === 'Unspecified';
  const postedZoneMatch = zoneMatchesLoc(item.zone, toLoc);

  const wantedDivs = Array.isArray(item.wantedDivisions) ? item.wantedDivisions.filter(Boolean) : [];
  const wantsFromDiv = !fromLoc.division || wantedDivs.some((d) => divisionMatchesLoc(d, fromLoc));
  const wantsFromZone = (item.wantedZones || []).some((z) => zoneMatchesLoc(z, fromLoc));
  const wantedDivsEmpty = wantedDivs.length === 0;

  if (!postedZoneMatch && !postedDivMatch) return 'conflict';
  if (!wantsFromZone && !wantsFromDiv) return 'conflict';

  // Exact division-level reverse swap
  if (postedDivMatch && wantsFromDiv) return 'exact-swap';

  // One side exact division & other side unspecified/zone-open
  if ((postedDivMatch || postedDivUnspecified) && (wantsFromDiv || wantedDivsEmpty)) {
    return 'zone-match';
  }

  // If explicit non-matching divisions exist on either side, treat as conflict for exactItems
  return 'conflict';
}

export function scoreListing(
  item: {
    zone: string;
    division: string;
    station: string;
    post: string;
    gradePay: string;
    category: string;
    wantedZones: string[];
    wantedDivisions: string[];
    isVerified: boolean;
    contactMobile?: string;
    updatedAt: string;
  },
  interpreted: InterpretedQuery,
  isNearby: boolean
): { score: number; tier: MatchTier; reason: string } {
  let score = 0;
  let tier: MatchTier = isNearby ? 'nearby' : 'zone-match';
  let reason = 'All-India Match';

  if (isNearby) {
    // Rank closest division higher inside Yellow (58–78) band
    let bestRank = 99;
    const refs: string[] = [];
    if (interpreted.toLocation?.division) refs.push(interpreted.toLocation.division);
    if (interpreted.fromLocation?.division) refs.push(interpreted.fromLocation.division);
    if (refs.length === 0 && interpreted.targetLocation?.division) {
      refs.push(interpreted.targetLocation.division);
    }

    for (const ref of refs) {
      const r1 = getDivisionProximityRank(ref, item.division);
      if (r1 >= 0 && r1 < bestRank) bestRank = r1;
      for (const wd of item.wantedDivisions || []) {
        const r2 = getDivisionProximityRank(ref, wd);
        if (r2 >= 0 && r2 < bestRank) bestRank = r2;
      }
    }

    score += bestRank <= 6 ? Math.max(58, 72 - bestRank * 2) : 56;
    const targetRef = interpreted.targetLocation?.division || interpreted.targetLocation?.zone || '';
    const divLabel = item.division && item.division !== 'Unspecified' ? `${item.division} Division` : item.zone;
    reason = targetRef ? `Near ${targetRef} • ${divLabel}` : `Nearby • ${divLabel}`;
    tier = 'nearby';
  } else if (interpreted.direction === 'route' && interpreted.fromLocation && interpreted.toLocation) {
    const strict = evaluateRouteStrictness(item, interpreted.fromLocation, interpreted.toLocation);
    if (strict === 'exact-swap') {
      score += 68;
      tier = 'exact-swap';
      reason = `Exact Swap • ${item.division || item.zone} → ${interpreted.fromLocation.division || interpreted.fromLocation.zone}`;
    } else {
      score += 46;
      tier = 'zone-match';
      reason = `Zone Route • ${item.division !== 'Unspecified' ? item.division : item.zone}`;
    }
  } else if (interpreted.targetLocation) {
    const loc = interpreted.targetLocation;
    const postedDiv = divisionMatchesLoc(item.division, loc);
    const postedZone = zoneMatchesLoc(item.zone, loc);
    const wantsDiv = (item.wantedDivisions || []).some((d) => divisionMatchesLoc(d, loc));
    const wantsZone = (item.wantedZones || []).some((z) => zoneMatchesLoc(z, loc));

    if (interpreted.direction === 'from') {
      // User explicitly said "Posted in X" -> prioritize staff wanting to COME to X
      if (wantsDiv) {
        score += 64;
        tier = 'exact-swap';
        reason = `Wants ${loc.division || item.division} • Direct Match`;
      } else if (wantsZone) {
        score += 48;
        tier = 'zone-match';
        reason = `Wants ${loc.zone}`;
      } else if (postedDiv) {
        score += 36;
        tier = 'zone-match';
        reason = `Posted in ${item.division}`;
      }
    } else {
      // direction === 'any' or 'to': ALWAYS prioritize staff CURRENTLY POSTED in target so user can swap IN!
      if (postedDiv) {
        score += 64;
        tier = 'exact-swap';
        reason = `Posted in ${item.division} • Available to Swap In`;
      } else if (postedZone) {
        score += 50;
        tier = 'zone-match';
        reason = `Posted in ${item.zone} (Wants out)`;
      } else if (wantsDiv) {
        score += 38;
        tier = 'zone-match';
        reason = `Also Wants ${loc.division || item.division}`;
      } else if (wantsZone) {
        score += 28;
        tier = 'zone-match';
        reason = `Wants ${loc.zone}`;
      }
    }
  } else {
    score += 42;
  }

  // Station exact boost
  if (
    interpreted.targetLocation?.station &&
    item.station?.toUpperCase() === interpreted.targetLocation.station.toUpperCase()
  ) {
    score += 12;
  }

  // Post / Grade Pay / Category boosts
  if (interpreted.post && item.post) {
    const pKey = interpreted.post.toLowerCase().split('(')[0].trim();
    if (item.post.toLowerCase().includes(pKey) || pKey.includes(item.post.toLowerCase())) {
      score += 14;
    }
  }
  if (interpreted.gradePay && String(item.gradePay) === String(interpreted.gradePay)) {
    score += 10;
  }
  if (interpreted.category && item.category === interpreted.category) {
    score += 8;
  }

  // Trust & freshness boosts
  if (item.isVerified) score += 6;
  if (item.contactMobile) score += 4;

  const ageDays = (Date.now() - new Date(item.updatedAt).getTime()) / (1000 * 60 * 60 * 24);
  if (ageDays <= 7) score += 5;
  else if (ageDays <= 30) score += 3;
  else if (ageDays <= 90) score += 1;

  // For exact-swap matches ensure minimum 85 (Strong Green band) if core location matched; keep nearby inside 58–78 (Yellow band)
  let finalScore = Math.min(100, Math.round(score));
  if (isNearby) {
    finalScore = Math.max(58, Math.min(78, finalScore));
  } else if (tier === 'exact-swap' && finalScore < 85) {
    finalScore = Math.min(100, finalScore + 22);
  }

  return {
    score: finalScore,
    tier,
    reason,
  };
}

/**
 * Pure hash-join 3-way chain route finder:
 * Finds closed loops [You (from → to), Partner B (to → Bridge X), Partner C (Bridge X → from/nearby)].
 */
export function computeSmartRouteChains(params: {
  fromLocation: ParsedLocation;
  toLocation: ParsedLocation;
  legBPool: SmartChainNode[];
  legCPool: SmartChainNode[];
  department?: string | null;
  post?: string | null;
  gradePay?: string | null;
  category?: SocialCategory | null;
  maxChains?: number;
}): SmartChainRoute[] {
  const { fromLocation, toLocation, legBPool, legCPool, maxChains = 6 } = params;
  const fromLabel = fromLocation.division || fromLocation.zone;
  const toLabel = toLocation.division || toLocation.zone;

  // Index legC by normalized division & zone for O(N) hash-join
  const cByDiv = new Map<string, SmartChainNode[]>();
  const cByZone = new Map<string, SmartChainNode[]>();

  const pushMap = (map: Map<string, SmartChainNode[]>, key: string, node: SmartChainNode) => {
    const k = key.toLowerCase().trim();
    if (!k || k === 'unspecified') return;
    let arr = map.get(k);
    if (!arr) {
      arr = [];
      map.set(k, arr);
    }
    arr.push(node);
  };

  for (const c of legCPool) {
    const canonDiv = (findZoneByDivision(c.division)?.division || c.division || '').toLowerCase();
    if (canonDiv) pushMap(cByDiv, canonDiv, c);
    for (const z of getAllZonesForDivision(c.division)) pushMap(cByZone, z, c);
    pushMap(cByZone, c.zone, c);
  }

  const chains: SmartChainRoute[] = [];
  const seenPairs = new Set<string>();

  for (const b of legBPool) {
    const bPostedExact = !toLocation.division || divisionMatchesLoc(b.division, toLocation);
    const bPostedNear =
      !bPostedExact &&
      Boolean(toLocation.division && b.division && areDivisionsNearby(toLocation.division, b.division));
    const bLegQuality: 'high' | 'medium' | 'low' = bPostedExact ? 'high' : 'medium';

    const bWantedDivs = (b.wantedDivisions || []).map((d) =>
      (findZoneByDivision(d)?.division || d).toLowerCase().trim()
    );
    const bWantedZones = (b.wantedZones || []).map((z) => z.toLowerCase().trim());

    const candidateCs = new Set<SmartChainNode>();
    for (const wd of bWantedDivs) {
      for (const c of cByDiv.get(wd) || []) candidateCs.add(c);
    }
    for (const wz of bWantedZones) {
      for (const c of cByZone.get(wz) || []) candidateCs.add(c);
    }

    for (const c of candidateCs) {
      if (c.id === b.id) continue;
      // Same grade pay AND officially compatible post/cadre required for valid mutual transfer chain
      if (String(b.gradePay) !== String(c.gradePay)) continue;
      const bcCadre = evaluatePostCadreCompatibility(b, c);
      if (!bcCadre.allowed) continue;

      if (params.post) {
        const reqSpec = {
          post: params.post,
          department: params.department || undefined,
          gradePay: params.gradePay || String(b.gradePay),
        };
        if (!evaluatePostCadreCompatibility(reqSpec, b).allowed) continue;
        if (!evaluatePostCadreCompatibility(reqSpec, c).allowed) continue;
      }

      const pairKey = `${b.id}|${c.id}`;
      if (seenPairs.has(pairKey)) continue;

      // Verify leg B → C bridge compatibility
      const cDivCanon = (findZoneByDivision(c.division)?.division || c.division || '').toLowerCase();
      const bWantsCDiv = bWantedDivs.length > 0 && bWantedDivs.includes(cDivCanon);
      const bWantsCZone =
        bWantedZones.includes(c.zone.toLowerCase()) ||
        getAllZonesForDivision(c.division).some((z) => bWantedZones.includes(z.toLowerCase()));
      if (!bWantsCDiv && !bWantsCZone) continue;

      // Skip degenerate bridge that equals origin or destination
      if (fromLocation.division && divisionMatchesLoc(c.division, fromLocation)) continue;
      if (toLocation.division && divisionMatchesLoc(c.division, toLocation)) continue;

      // Verify leg C → fromLocation (exact OR zone-open OR nearby division)
      const cWantedDivs = (c.wantedDivisions || []).filter(Boolean);
      const cWantsFromExact =
        fromLocation.division
          ? cWantedDivs.some((d) => divisionMatchesLoc(d, fromLocation))
          : (c.wantedZones || []).some((z) => zoneMatchesLoc(z, fromLocation));
      // Only treat zone match as open when partner didn't restrict to a different explicit division
      const cWantsFromZone =
        cWantedDivs.length === 0 && (c.wantedZones || []).some((z) => zoneMatchesLoc(z, fromLocation));
      const cWantsFromNear =
        !cWantsFromExact &&
        Boolean(fromLocation.division) &&
        cWantedDivs.some((d) => areDivisionsNearby(fromLocation.division, d));

      if (!cWantsFromExact && !cWantsFromZone && !cWantsFromNear) continue;

      seenPairs.add(pairKey);

      const bridgeLabel = c.division && c.division !== 'Unspecified' ? c.division : c.zone;
      const isNearbyBridge = bPostedNear || cWantsFromNear || !bWantsCDiv;
      const leg1Quality: 'high' | 'medium' | 'low' = bPostedExact ? 'high' : 'medium';
      const leg2Quality: 'high' | 'medium' | 'low' = bWantsCDiv ? 'high' : 'medium';
      const leg3Quality: 'high' | 'medium' | 'low' = cWantsFromExact
        ? 'high'
        : cWantsFromZone || cWantsFromNear
          ? 'medium'
          : 'low';

      let score = 94 + bcCadre.scoreDelta;
      if (bPostedNear) score -= 12;
      else if (!bPostedExact) score -= 8;
      if (!bWantsCDiv) score -= 10;
      if (cWantsFromNear) score -= 14;
      else if (!cWantsFromExact) score -= 8;

      if (b.isVerified) score += 2;
      if (c.isVerified) score += 2;

      let categoryWarning: string | undefined;
      if (params.category && ['SC', 'ST'].includes(params.category)) {
        if (b.category !== params.category || c.category !== params.category) {
          score -= 18;
          categoryWarning = `Category ${params.category} check: verify reservation roster across ${b.category} / ${c.category}.`;
        }
      }

      if (bcCadre.tier === 'level1_rbe99') {
        categoryWarning = categoryWarning
          ? `${categoryWarning} • ${bcCadre.ruleRef}`
          : `Level-1 Cross-Dept (${bcCadre.ruleRef}): confirm destination medical standard.`;
      }

      let finalScore = Math.max(40, Math.min(98, Math.round(score)));
      // Keep any nearby/zone-only OR cross-dept Level-1 bridge chain honestly inside Yellow (<=82%) so Green (85%+) strictly means Exact Same-Cadre 3-Way!
      if ((isNearbyBridge || bcCadre.tier === 'level1_rbe99') && finalScore > 82) {
        finalScore = 82;
      }
      const quality: 'high' | 'medium' | 'low' =
        finalScore >= 85 ? 'high' : finalScore >= 60 ? 'medium' : 'low';

      const youNode: SmartChainNode = {
        id: 'you-origin',
        hrmsId: 'YOU',
        name: `You (${fromLabel})`,
        zone: fromLocation.zone,
        division: fromLabel,
        department: b.department,
        post: b.post || params.department || 'Your Cadre',
        gradePay: String(b.gradePay),
        category: params.category || b.category,
        wantedZones: [toLocation.zone],
        wantedDivisions: toLocation.division ? [toLocation.division] : [],
        isVerified: true,
        listingType: 'you',
      };

      const returnDest = cWantsFromExact
        ? fromLabel
        : cWantsFromNear
          ? cWantedDivs.find((d) => areDivisionsNearby(fromLocation.division, d)) || fromLabel
          : fromLabel;

      chains.push({
        id: `chain-${b.id}-${c.id}`,
        type: '3-way',
        matchScore: finalScore,
        quality,
        bridgeLabel,
        isNearbyBridge,
        categoryWarning,
        summary: `You (${fromLabel} → ${toLabel}) • ${b.name} (${b.division || b.zone} → ${bridgeLabel}) • ${c.name} (${bridgeLabel} → ${returnDest})`,
        cycle: [youNode, b, c],
        legQualities: [leg1Quality, leg2Quality, leg3Quality],
      });

      if (leg1Quality === 'high' && leg2Quality === 'high' && leg3Quality === 'high' && chains.length >= 24) {
        break;
      }
      void bLegQuality;
    }
    if (chains.length >= 30) break;
  }

  return chains
    .sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return Number(a.isNearbyBridge) - Number(b.isNearbyBridge);
    })
    .slice(0, maxChains);
}

function buildFollowUpChips(interpreted: InterpretedQuery): FollowUpChip[] {
  const chips: FollowUpChip[] = [];
  const locWord = interpreted.targetLocation?.division || interpreted.targetLocation?.zone;
  const suffix = [
    interpreted.post ? interpreted.post.split(' ')[0] : '',
    interpreted.gradePay ? `GP ${interpreted.gradePay}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (locWord && interpreted.direction !== 'route') {
    chips.push({
      id: 'dir-to',
      label: `Moving to ${locWord}`,
      query: `${locWord} jana hai ${suffix}`.trim(),
      kind: 'direction',
    });
    chips.push({
      id: 'dir-from',
      label: `Posted in ${locWord}`,
      query: `${locWord} se ${suffix}`.trim(),
      kind: 'direction',
    });
  }

  for (const nd of interpreted.nearbyDivisions.slice(0, 4)) {
    chips.push({
      id: `near-${nd.division}`,
      label: `Include ${nd.division}`,
      query: `${nd.division} ${suffix}`.trim(),
      kind: 'nearby',
    });
  }

  if (!interpreted.post) {
    const base = locWord ? `${locWord} ` : '';
    chips.push({ id: 'post-alp', label: 'ALP (1900)', query: `${base}ALP 1900`.trim(), kind: 'post' });
    chips.push({ id: 'post-tm', label: 'Trackman (1800)', query: `${base}Trackman 1800`.trim(), kind: 'post' });
    chips.push({ id: 'post-sm', label: 'Station Master (4200)', query: `${base}Station Master 4200`.trim(), kind: 'post' });
    chips.push({ id: 'post-tech', label: 'Technician (1900)', query: `${base}Technician 1900`.trim(), kind: 'post' });
  }

  return chips;
}

export async function executeSmartSearch(params: {
  q: string;
  from?: string;
  to?: string;
  direction?: string;
  department?: string;
  gradePay?: string;
  category?: string;
  includeNearby?: boolean;
  isAuthenticated: boolean;
  limit?: number;
  page?: number;
}): Promise<SmartSearchResult> {
  const siteCfg = await getSiteConfig();
  const limit = Math.max(1, Math.min(40, params.limit || 24));
  const page = Math.max(1, params.page || 1);
  const effectiveMask = !params.isAuthenticated && siteCfg.maskGuestContacts;

  // Fast 30s LRU cache for guest queries (keeps directory snappy under high traffic)
  const cacheKey = !params.isAuthenticated
    ? `smart:${params.q}|${params.from || ''}|${params.to || ''}|${params.direction || ''}|${params.department || ''}|${params.gradePay || ''}|${params.category || ''}|${params.includeNearby !== false}|${limit}|${page}|${siteCfg.maskGuestContacts}`
    : '';
  if (cacheKey) {
    const cached = cache.get<SmartSearchResult>(cacheKey);
    if (cached) return cached;
  }

  const interpreted = parseNaturalTransferQuery(params.q);

  // Explicit 2-slot From/To overrides (e.g. Route Mode UI)
  const fromOverride = params.from ? extractSingleLocation(params.from) : null;
  const toOverride = params.to ? extractSingleLocation(params.to) : null;

  if (fromOverride && toOverride) {
    interpreted.direction = 'route';
    interpreted.fromLocation = fromOverride;
    interpreted.toLocation = toOverride;
    interpreted.targetLocation = toOverride;
    interpreted.nearbyDivisions = getNearbyDivisions(toOverride.division, toOverride.zone);
  } else if (toOverride) {
    interpreted.direction = 'to';
    interpreted.toLocation = toOverride;
    interpreted.targetLocation = toOverride;
    interpreted.nearbyDivisions = getNearbyDivisions(toOverride.division, toOverride.zone);
  } else if (fromOverride) {
    interpreted.direction = 'from';
    interpreted.fromLocation = fromOverride;
    interpreted.targetLocation = fromOverride;
    interpreted.nearbyDivisions = getNearbyDivisions(fromOverride.division, fromOverride.zone);
  }

  // Allow explicit UI chip overrides
  if (params.direction && ['any', 'to', 'from', 'route'].includes(params.direction)) {
    interpreted.direction = params.direction as InterpretedQuery['direction'];
  }
  if (params.department) interpreted.department = normalizeDepartment(params.department);
  if (params.gradePay) interpreted.gradePay = params.gradePay;
  if (params.category) interpreted.category = params.category as SocialCategory;

  // Rebuild summaryText after overrides
  interpreted.summaryText = buildSummaryText({
    rawQuery: interpreted.rawQuery,
    direction: interpreted.direction,
    targetLocation: interpreted.targetLocation,
    fromLocation: interpreted.fromLocation,
    toLocation: interpreted.toLocation,
    post: interpreted.post,
    gradePay: interpreted.gradePay,
    category: interpreted.category,
  });

  const followUpSuggestions = buildFollowUpChips(interpreted);

  if (!isDbConnected()) {
    return {
      interpreted,
      exactItems: [],
      exactTotal: 0,
      nearbyItems: [],
      nearbyTotal: 0,
      chainRoutes: [],
      followUpSuggestions,
      source: 'offline',
    };
  }

  const skip = (page - 1) * limit;
  const hrmsFilter = buildLocationQuery(interpreted, false);
  const poolFilter = buildLocationQuery(interpreted, true);

  let hrmsItems: any[] = [];
  let hrmsTotal = 0;
  let poolItems: any[] = [];
  let poolTotal = 0;

  // Bare-city search fix: fetch "Posted in Target" SEPARATELY so 10× more "Wants Target" posts never crowd out swappable staff!
  if (interpreted.direction === 'any' && interpreted.targetLocation) {
    const loc = interpreted.targetLocation;
    const divRe = getDivisionRegexPattern(loc);
    const postedClause = divRe
      ? { $or: [{ division: divRe }, { zone: { $in: loc.zones }, division: 'Unspecified' }] }
      : { zone: { $in: loc.zones } };
    const wantedClause = divRe
      ? { $or: [{ wantedDivisions: divRe }, { wantedZones: { $in: loc.zones } }] }
      : { wantedZones: { $in: loc.zones } };

    const baseExtra: Record<string, any> = { isActive: true };
    if (interpreted.department) baseExtra.department = interpreted.department;
    if (interpreted.gradePay) baseExtra.gradePay = interpreted.gradePay;
    if (interpreted.category) baseExtra.category = interpreted.category;

    const postedFilter = { ...baseExtra, ...postedClause };
    const wantedFilter = { ...baseExtra, ...wantedClause };

    const [pHrms, pHrmsCnt, wHrms, pPool, pPoolCnt, wPool, wPoolCnt] = await Promise.all([
      TransferRequest.find(postedFilter)
        .populate('userId', 'name hrmsId mobile isVerified status')
        .sort({ updatedAt: -1 })
        .skip(Math.floor(skip / 2))
        .limit(Math.ceil(limit / 2) + 6)
        .maxTimeMS(5000)
        .lean(),
      TransferRequest.countDocuments(postedFilter).maxTimeMS(5000),
      TransferRequest.find(wantedFilter)
        .populate('userId', 'name hrmsId mobile isVerified status')
        .sort({ updatedAt: -1 })
        .limit(8)
        .maxTimeMS(5000)
        .lean(),
      CommunityPost.find(postedFilter)
        .sort({ postedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(Math.ceil(limit * 0.75) + 8)
        .maxTimeMS(5000)
        .lean(),
      CommunityPost.countDocuments(postedFilter).maxTimeMS(5000),
      CommunityPost.find(wantedFilter)
        .sort({ postedAt: -1, createdAt: -1 })
        .limit(12)
        .maxTimeMS(5000)
        .lean(),
      CommunityPost.countDocuments(wantedFilter).maxTimeMS(5000),
    ]);

    const seenH = new Set<string>();
    for (const r of [...pHrms, ...wHrms] as any[]) {
      const id = String(r._id);
      if (!seenH.has(id)) {
        seenH.add(id);
        hrmsItems.push(r);
      }
    }
    hrmsTotal = pHrmsCnt || 0;

    const seenP = new Set<string>();
    for (const p of [...pPool, ...wPool] as any[]) {
      const id = String(p._id);
      if (!seenP.has(id)) {
        seenP.add(id);
        poolItems.push(p);
      }
    }
    poolTotal = Math.max(pPoolCnt || 0, (pPoolCnt || 0) + Math.min(wPoolCnt || 0, 12));
  } else {
    const [hI, hT, pI, pT] = await Promise.all([
      TransferRequest.find(hrmsFilter)
        .populate('userId', 'name hrmsId mobile isVerified status')
        .sort({ updatedAt: -1 })
        .skip(Math.floor(skip / 2))
        .limit(Math.ceil(limit / 2) + 8)
        .maxTimeMS(5000)
        .lean(),
      TransferRequest.countDocuments(hrmsFilter).maxTimeMS(5000),
      CommunityPost.find(poolFilter)
        .sort({ postedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit + 12)
        .maxTimeMS(5000)
        .lean(),
      CommunityPost.countDocuments(poolFilter).maxTimeMS(5000),
    ]);
    hrmsItems = hI as any[];
    hrmsTotal = hT;
    poolItems = pI as any[];
    poolTotal = pT;
  }

  const mapHrms = (r: any, isNearby: boolean): UnifiedListing | null => {
    const u = r.userId;
    if (!u) return null;
    const rawMob = u.mobile ? String(u.mobile) : undefined;
    const updatedAt = (r.updatedAt || r.createdAt || new Date()).toISOString();
    const scoring = scoreListing(
      {
        zone: r.zone,
        division: r.division,
        station: r.station,
        post: r.post,
        gradePay: String(r.gradePay),
        category: r.category,
        wantedZones: Array.isArray(r.wantedZones) ? r.wantedZones : [],
        wantedDivisions: Array.isArray(r.wantedDivisions) ? r.wantedDivisions : [],
        isVerified: Boolean(u.isVerified),
        contactMobile: rawMob,
        updatedAt,
      },
      interpreted,
      isNearby
    );
    return {
      id: `hrms-${r._id}`,
      listingType: 'hrms',
      badgeLabel: u.isVerified ? 'Verified' : 'Active',
      name: sanitizeEmployeeDisplayName(u.name, r.post, r.division),
      hrmsId: u.hrmsId,
      zone: r.zone,
      division: r.division,
      station: r.station,
      department: r.department,
      post: r.post,
      gradePay: String(r.gradePay),
      category: r.category,
      wantedZones: Array.isArray(r.wantedZones) ? r.wantedZones : [],
      wantedDivisions: Array.isArray(r.wantedDivisions) ? r.wantedDivisions : [],
      wantedStations: Array.isArray(r.wantedStations) ? r.wantedStations : [],
      contactMobile: rawMob ? maskPhoneNumber(rawMob) : undefined,
      phoneLocked: !params.isAuthenticated,
      isVerified: Boolean(u.isVerified),
      updatedAt,
      matchReason: scoring.reason,
      matchScore: scoring.score,
      matchTier: scoring.tier,
      isNearby,
    };
  };

  const mapPool = (p: any, isNearby: boolean): UnifiedListing => {
    const rawMob = p.contactMobile ? String(p.contactMobile) : undefined;
    const updatedAt = (p.postedAt || p.createdAt || new Date()).toISOString();
    const scoring = scoreListing(
      {
        zone: p.zone,
        division: p.division,
        station: p.station,
        post: p.post,
        gradePay: String(p.gradePay),
        category: p.category,
        wantedZones: Array.isArray(p.wantedZones) ? p.wantedZones : [],
        wantedDivisions: Array.isArray(p.wantedDivisions) ? p.wantedDivisions : [],
        isVerified: false,
        contactMobile: rawMob,
        updatedAt,
      },
      interpreted,
      isNearby
    );
    return {
      id: `pool-${p._id}`,
      listingType: 'pool',
      badgeLabel: 'Active',
      name: sanitizeEmployeeDisplayName(p.senderName, p.post, p.division),
      zone: p.zone,
      division: p.division,
      station: p.station,
      department: p.department,
      post: p.post,
      gradePay: String(p.gradePay),
      category: p.category,
      wantedZones: Array.isArray(p.wantedZones) ? p.wantedZones : [],
      wantedDivisions: Array.isArray(p.wantedDivisions) ? p.wantedDivisions : [],
      wantedStations: Array.isArray(p.wantedStations) ? p.wantedStations : [],
      contactMobile: rawMob ? (effectiveMask ? maskPhoneNumber(rawMob) : rawMob) : undefined,
      phoneLocked: Boolean(rawMob && effectiveMask),
      isVerified: false,
      updatedAt,
      matchReason: scoring.reason,
      matchScore: scoring.score,
      matchTier: scoring.tier,
      isNearby,
    };
  };

  // For route queries, separate out division conflicts so e.g. Jodhpur->Jabalpur does not pollute Kota->Jaipur exactItems
  const conflictOverflow: UnifiedListing[] = [];
  const exactNormalized: UnifiedListing[] = [];
  const exactPoolRawIds: any[] = [];
  const exactHrmsRawIds: any[] = [];

  for (const r of hrmsItems as any[]) {
    if (
      interpreted.direction === 'route' &&
      interpreted.fromLocation &&
      interpreted.toLocation &&
      evaluateRouteStrictness(r, interpreted.fromLocation, interpreted.toLocation) === 'conflict'
    ) {
      const m = mapHrms(r, true);
      if (m) conflictOverflow.push(m);
      continue;
    }
    const mapped = mapHrms(r, false);
    if (mapped) {
      exactNormalized.push(mapped);
      exactHrmsRawIds.push(r._id);
    }
  }

  for (const p of poolItems as any[]) {
    if (
      interpreted.direction === 'route' &&
      interpreted.fromLocation &&
      interpreted.toLocation &&
      evaluateRouteStrictness(p, interpreted.fromLocation, interpreted.toLocation) === 'conflict'
    ) {
      conflictOverflow.push(mapPool(p, true));
      continue;
    }
    exactNormalized.push(mapPool(p, false));
    exactPoolRawIds.push(p._id);
  }

  // Sort deterministically by matchScore desc -> Verified -> Recency
  exactNormalized.sort((a, b) => {
    const scoreDiff = (b.matchScore || 0) - (a.matchScore || 0);
    if (scoreDiff !== 0) return scoreDiff;
    if (a.isVerified !== b.isVerified) return a.isVerified ? -1 : 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  // Post-filter strictly by official cadre equivalence when a specific post was requested
  const filteredExact = interpreted.post
    ? exactNormalized.filter(
        (item) =>
          evaluatePostCadreCompatibility(
            {
              post: interpreted.post || undefined,
              department: interpreted.department || undefined,
              gradePay: interpreted.gradePay || undefined,
            },
            item
          ).allowed
      )
    : exactNormalized;

  const exactItems = filteredExact.slice(0, limit);
  const exactTotal =
    interpreted.post
      ? filteredExact.length
      : interpreted.direction === 'route' && conflictOverflow.length > 0
        ? exactNormalized.length
        : (hrmsTotal || 0) + (poolTotal || 0);

  // Direction-Aware & Route-Aware Nearby Discovery
  let nearbyItems: UnifiedListing[] = [];
  let nearbyTotal = 0;

  if (params.includeNearby !== false && interpreted.nearbyDivisions.length > 0) {
    const toDivRegexes = interpreted.nearbyDivisions.map((d) => new RegExp(escapeRegex(d.division), 'i'));

    const buildNearbyOr = (): any[] => {
      if (interpreted.direction === 'route' && interpreted.fromLocation && interpreted.toLocation) {
        const fromDivRe = getDivisionRegexPattern(interpreted.fromLocation);
        const toDivRe = getDivisionRegexPattern(interpreted.toLocation);
        const nearFromDivs = getNearbyDivisions(interpreted.fromLocation.division, interpreted.fromLocation.zone);
        const nearFromRegexes = nearFromDivs.map((d) => new RegExp(escapeRegex(d.division), 'i'));

        const branches: any[] = [
          // Posted near destination & wanting origin
          {
            division: { $in: toDivRegexes },
            $or: [
              ...(fromDivRe ? [{ wantedDivisions: fromDivRe }] : []),
              { wantedZones: { $in: interpreted.fromLocation.zones } },
            ],
          },
        ];
        if (nearFromRegexes.length > 0) {
          // Posted at destination & wanting near origin
          branches.push({
            $or: [
              ...(toDivRe ? [{ division: toDivRe }] : []),
              { zone: { $in: interpreted.toLocation.zones } },
            ],
            wantedDivisions: { $in: nearFromRegexes },
          });
        }
        return branches;
      }

      if (interpreted.direction === 'to') {
        return [{ division: { $in: toDivRegexes } }];
      }
      if (interpreted.direction === 'from') {
        return [{ wantedDivisions: { $in: toDivRegexes } }];
      }
      return [{ division: { $in: toDivRegexes } }, { wantedDivisions: { $in: toDivRegexes } }];
    };

    const nearOr = buildNearbyOr();
    const nearPoolFilter: Record<string, any> = {
      isActive: true,
      _id: { $nin: exactPoolRawIds },
      $or: nearOr,
    };
    const nearHrmsFilter: Record<string, any> = {
      isActive: true,
      _id: { $nin: exactHrmsRawIds },
      $or: nearOr,
    };

    if (interpreted.department) {
      nearPoolFilter.department = interpreted.department;
      nearHrmsFilter.department = interpreted.department;
    }
    if (interpreted.gradePay) {
      nearPoolFilter.gradePay = interpreted.gradePay;
      nearHrmsFilter.gradePay = interpreted.gradePay;
    }
    if (interpreted.category) {
      nearPoolFilter.category = interpreted.category;
      nearHrmsFilter.category = interpreted.category;
    }

    const [nHrms, nHrmsCount, nPool, nPoolCount] = await Promise.all([
      TransferRequest.find(nearHrmsFilter)
        .populate('userId', 'name hrmsId mobile isVerified status')
        .sort({ updatedAt: -1 })
        .limit(8)
        .maxTimeMS(5000)
        .lean(),
      TransferRequest.countDocuments(nearHrmsFilter).maxTimeMS(5000),
      CommunityPost.find(nearPoolFilter)
        .sort({ postedAt: -1, createdAt: -1 })
        .limit(16)
        .maxTimeMS(5000)
        .lean(),
      CommunityPost.countDocuments(nearPoolFilter).maxTimeMS(5000),
    ]);

    const seenNearIds = new Set<string>();
    const combinedNearby: UnifiedListing[] = [];
    for (const item of [
      ...nHrms.map((r: any) => mapHrms(r, true)).filter((x): x is UnifiedListing => x !== null),
      ...nPool.map((p: any) => mapPool(p, true)),
      ...conflictOverflow,
    ]) {
      if (!seenNearIds.has(item.id)) {
        seenNearIds.add(item.id);
        combinedNearby.push(item);
      }
    }

    combinedNearby.sort((a, b) => {
      const scoreDiff = (b.matchScore || 0) - (a.matchScore || 0);
      if (scoreDiff !== 0) return scoreDiff;
      if (a.isVerified !== b.isVerified) return a.isVerified ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    const filteredNearby = interpreted.post
      ? combinedNearby.filter(
          (item) =>
            evaluatePostCadreCompatibility(
              {
                post: interpreted.post || undefined,
                department: interpreted.department || undefined,
                gradePay: interpreted.gradePay || undefined,
              },
              item
            ).allowed
        )
      : combinedNearby;

    nearbyItems = filteredNearby.slice(0, 12);
    nearbyTotal = interpreted.post
      ? filteredNearby.length
      : (nHrmsCount || 0) + (nPoolCount || 0) + conflictOverflow.length;
  }

  // Live 3-Way Chain Route Discovery (e.g. Bhavnagar -> Jaipur -> Kota/Ahmedabad -> Bhavnagar)
  let chainRoutes: SmartChainRoute[] = [];
  if (
    page === 1 &&
    interpreted.direction === 'route' &&
    interpreted.fromLocation &&
    interpreted.toLocation
  ) {
    try {
      const fromLoc = interpreted.fromLocation;
      const toLoc = interpreted.toLocation;
      const toDivRe = getDivisionRegexPattern(toLoc);
      const fromDivRe = getDivisionRegexPattern(fromLoc);
      const nearToRegexes = getNearbyDivisions(toLoc.division, toLoc.zone).map(
        (d) => new RegExp(escapeRegex(d.division), 'i')
      );
      const nearFromRegexes = getNearbyDivisions(fromLoc.division, fromLoc.zone).map(
        (d) => new RegExp(escapeRegex(d.division), 'i')
      );

      const legBFilter: Record<string, any> = {
        isActive: true,
        $or: [
          ...(toDivRe ? [{ division: toDivRe }] : []),
          { zone: { $in: toLoc.zones } },
          ...(nearToRegexes.length > 0 ? [{ division: { $in: nearToRegexes } }] : []),
        ],
      };
      const legCFilter: Record<string, any> = {
        isActive: true,
        $or: [
          ...(fromDivRe ? [{ wantedDivisions: fromDivRe }] : []),
          { wantedZones: { $in: fromLoc.zones } },
          ...(nearFromRegexes.length > 0 ? [{ wantedDivisions: { $in: nearFromRegexes } }] : []),
        ],
      };

      const reqCadreInfo = resolvePostCadre(
        interpreted.post || '',
        interpreted.department || '',
        interpreted.gradePay || ''
      );
      const allowCrossDeptQuery =
        interpreted.gradePay === '1800' ||
        reqCadreInfo.cadreId === 'ALP_RUNNING' ||
        reqCadreInfo.cadreId === 'CCTC_COMMERCIAL';

      if (interpreted.department && !allowCrossDeptQuery) {
        legBFilter.department = interpreted.department;
        legCFilter.department = interpreted.department;
      }
      if (interpreted.gradePay) {
        legBFilter.gradePay = interpreted.gradePay;
        legCFilter.gradePay = interpreted.gradePay;
      }

      const [bHrms, bPool, cHrms, cPool] = await Promise.all([
        TransferRequest.find(legBFilter)
          .populate('userId', 'name hrmsId mobile isVerified status')
          .sort({ updatedAt: -1 })
          .limit(30)
          .maxTimeMS(4000)
          .lean(),
        CommunityPost.find(legBFilter)
          .sort({ confidence: -1, postedAt: -1 })
          .limit(60)
          .maxTimeMS(4000)
          .lean(),
        TransferRequest.find(legCFilter)
          .populate('userId', 'name hrmsId mobile isVerified status')
          .sort({ updatedAt: -1 })
          .limit(30)
          .maxTimeMS(4000)
          .lean(),
        CommunityPost.find(legCFilter)
          .sort({ confidence: -1, postedAt: -1 })
          .limit(60)
          .maxTimeMS(4000)
          .lean(),
      ]);

      const toChainNodeHrms = (r: any): SmartChainNode | null => {
        const u = r.userId;
        if (!u) return null;
        const rawMob = u.mobile ? String(u.mobile) : undefined;
        return {
          id: `hrms-${r._id}`,
          hrmsId: u.hrmsId,
          name: sanitizeEmployeeDisplayName(u.name, r.post, r.division),
          zone: r.zone,
          division: r.division || 'Unspecified',
          station: r.station,
          department: r.department,
          post: r.post,
          gradePay: String(r.gradePay),
          category: r.category || 'UR',
          wantedZones: Array.isArray(r.wantedZones) ? r.wantedZones : [],
          wantedDivisions: Array.isArray(r.wantedDivisions) ? r.wantedDivisions : [],
          isVerified: Boolean(u.isVerified),
          listingType: 'hrms',
          contactMobile: rawMob ? maskPhoneNumber(rawMob) : undefined,
          phoneLocked: !params.isAuthenticated,
        };
      };

      const toChainNodePool = (p: any): SmartChainNode => {
        const rawMob = p.contactMobile ? String(p.contactMobile) : undefined;
        return {
          id: `pool-${p._id}`,
          hrmsId: p.hrmsId || `POOL${String(p._id).slice(-4).toUpperCase()}`,
          name: sanitizeEmployeeDisplayName(p.senderName, p.post, p.division),
          zone: p.zone,
          division: p.division || 'Unspecified',
          station: p.station,
          department: p.department,
          post: p.post,
          gradePay: String(p.gradePay),
          category: p.category || 'UR',
          wantedZones: Array.isArray(p.wantedZones) ? p.wantedZones : [],
          wantedDivisions: Array.isArray(p.wantedDivisions) ? p.wantedDivisions : [],
          isVerified: false,
          listingType: 'pool',
          contactMobile: rawMob ? (effectiveMask ? maskPhoneNumber(rawMob) : rawMob) : undefined,
          phoneLocked: Boolean(rawMob && effectiveMask),
        };
      };

      const legBPool: SmartChainNode[] = [
        ...bHrms.map(toChainNodeHrms).filter((x): x is SmartChainNode => x !== null),
        ...bPool.map(toChainNodePool),
      ];
      const legCPool: SmartChainNode[] = [
        ...cHrms.map(toChainNodeHrms).filter((x): x is SmartChainNode => x !== null),
        ...cPool.map(toChainNodePool),
      ];

      chainRoutes = computeSmartRouteChains({
        fromLocation: fromLoc,
        toLocation: toLoc,
        legBPool,
        legCPool,
        department: interpreted.department,
        post: interpreted.post,
        gradePay: interpreted.gradePay,
        category: interpreted.category,
        maxChains: 6,
      });
    } catch {
      chainRoutes = [];
    }
  }

  const finalResult: SmartSearchResult = {
    interpreted,
    exactItems,
    exactTotal,
    page,
    hasMore: skip + exactItems.length < exactTotal,
    nearbyItems,
    nearbyTotal,
    chainRoutes,
    followUpSuggestions,
    source: 'live',
  };
  if (cacheKey) {
    cache.set(cacheKey, finalResult, 30_000);
  }
  return finalResult;
}
