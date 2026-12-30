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
  type: '3-way' | '4-way';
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
  const qClean = q
    .replace(/^(?:muje|mujhe|mujhko|mereko|humko|hume|i\s+want\s+(?:a\s+)?(?:mutual\s+)?(?:transfer\s+)?(?:to\s+)?|i\s+need\s+(?:a\s+)?(?:mutual\s+)?(?:transfer\s+)?(?:to\s+)?|want\s+(?:transfer\s+)?(?:to\s+)?|need\s+(?:transfer\s+)?(?:to\s+)?|looking\s+for\s+(?:transfer\s+)?(?:to\s+)?)\s+/i, '')
    .replace(/\s+(?:jana\s*hai|jaana\s*hai|jana\s*h|jaana\s*h|jaana|jana|aana\s*hai|aana\s*h|chahiye|chahye|chaiye)\s*$/i, '')
    .trim();
  const low = q.toLowerCase();
  const hasGoingToIntent = /\b(?:jana\s*hai|jaana\s*hai|jana\s*h|jaana\s*h|aana\s*hai|aana\s*h|want(?:ed)?|chahiye|chahye|chaiye|need|to\s+go|looking\s+for|transfer\s+to)\b/i.test(
    low
  );

  let direction: InterpretedQuery['direction'] = 'any';
  let fromLocation: ParsedLocation | null = null;
  let toLocation: ParsedLocation | null = null;
  let targetLocation: ParsedLocation | null = null;

  // 1. Standard explicit origin -> destination route phrasing FIRST when "X se Y jana hai" / "X to Y" / "X -> Y"
  //    Examples: "muje bhavnagar se kota jana hai", "bhavnagar se kota", "kota to jaipur", "from kota to jaipur", "WR -> NWR"
  {
    const qStripped = qClean.replace(/^\s*from\s+/i, '').trim();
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

  // 2. Destination-first + from/se phrasing:
  //    Examples: "jaipur jana hai kota se", "muje jaipur jana h bhavnagar se", "need jaipur from kota", "jaipur chahiye kota se", "jaipur aana h kota se"
  if (direction !== 'route') {
    const destFirstMatch =
      q.match(/^(?:muje|mujhe|mujhko|mereko|want\s+(?:transfer\s+)?(?:to\s+)?|need\s+|looking\s+for\s+)?\s*(.+?)\s+(?:jana\s*hai|jaana\s*hai|jana\s*h|jaana\s*h|aana\s*hai|aana\s*h|chahiye|chahye|chaiye|from)\s+(.+)$/i) ||
      q.match(/^(?:muje|mujhe|want\s+(?:transfer\s+)?(?:to\s+)?|need\s+)?\s*(.+?)\s+(?:ke\s+liye\s+)?se\s+(.+)$/i);

    if (destFirstMatch) {
      const firstPart = destFirstMatch[1].trim();
      const secondPart = destFirstMatch[2].trim();
      const isExplicitDestFirst =
        /\b(?:jana\s*hai|jaana\s*hai|jana\s*h|jaana\s*h|aana\s*hai|aana\s*h|chahiye|chahye|chaiye|from)\b/i.test(destFirstMatch[0]);

      if (isExplicitDestFirst) {
        const destLoc = extractSingleLocation(firstPart);
        const srcClean = secondPart.replace(/\b(?:se|posted|hu|hun|mein|me|jana\s*hai|jana\s*h|jaana\s*hai|chahiye)\b/gi, ' ').trim();
        const srcLoc = extractSingleLocation(srcClean);
        if (destLoc && srcLoc && (destLoc.division !== srcLoc.division || destLoc.zone !== srcLoc.zone)) {
          direction = 'route';
          fromLocation = srcLoc;
          toLocation = destLoc;
          targetLocation = destLoc;
        }
      }
    }
  }

  // 3. Posted-first two-location phrasing:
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

  // 4. Fallback: detect two ordered locations or single target location
  if (direction !== 'route' && !targetLocation) {
    const locs = extractAllLocations(qClean || q);
    if (locs.length > 0) {
      targetLocation = locs[0];
      if (hasGoingToIntent) {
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
        // Bare city searches (e.g. "Kota", "Jaipur") default to showing employees currently posted there (leaving target)
        direction = 'to';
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
      `${opts.fromLocation.division || opts.fromLocation.zone} → ${opts.toLocation.division || opts.toLocation.zone} (Direct swaps from ${opts.toLocation.division || opts.toLocation.zone} + 3-Way / 4-Way chains)`
    );
  } else if (opts.targetLocation) {
    const targetName = opts.targetLocation.division || opts.targetLocation.zone;
    const dirLabel =
      opts.direction === 'from'
        ? `Wanting transfer to ${targetName}`
        : `Currently posted in ${targetName} (leaving ${targetName})`;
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
    // User is in fromLocation, wants to go to toLocation -> find people posted in toLocation wanting fromLocation (or nearby fromLocation / open zone)!
    const fromDivRe = getDivisionRegexPattern(interpreted.fromLocation);
    const toDivRe = getDivisionRegexPattern(interpreted.toLocation);
    const nearFromRegexes = getNearbyDivisions(
      interpreted.fromLocation.division,
      interpreted.fromLocation.zone
    ).map((d) => new RegExp(escapeRegex(d.division), 'i'));

    const toClauses: any[] = [];
    if (toDivRe) {
      toClauses.push({ division: toDivRe });
      toClauses.push({ zone: { $in: interpreted.toLocation.zones }, division: 'Unspecified' });
    } else {
      toClauses.push({ zone: { $in: interpreted.toLocation.zones } });
    }

    const wantFromClauses: any[] = [{ wantedZones: { $in: interpreted.fromLocation.zones } }];
    if (fromDivRe) wantFromClauses.push({ wantedDivisions: fromDivRe });
    if (nearFromRegexes.length > 0) wantFromClauses.push({ wantedDivisions: { $in: nearFromRegexes } });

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

    if (interpreted.direction === 'from') {
      Object.assign(filter, wantedClause);
    } else {
      // 'to' or bare city ('any') -> show ONLY employees currently posted in target (leaving target)!
      Object.assign(filter, currentClause);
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
 * conflicting explicit divisions (e.g. Jabalpur -> Mumbai Central MUST return 'conflict' for Bhavnagar -> Kota).
 */
export function evaluateRouteStrictness(
  item: { zone: string; division: string; wantedZones: string[]; wantedDivisions: string[] },
  fromLoc: ParsedLocation,
  toLoc: ParsedLocation
): 'exact-swap' | 'nearby-dest-match' | 'zone-match' | 'conflict' {
  const postedDivMatch = !toLoc.division || divisionMatchesLoc(item.division, toLoc);
  const postedDivUnspecified = !item.division || item.division === 'Unspecified';
  const postedZoneMatch = zoneMatchesLoc(item.zone, toLoc);

  // Immediately reject unrelated origin divisions (e.g., Jabalpur when user wants Kota)
  if (!postedDivMatch && !(postedDivUnspecified && postedZoneMatch)) {
    return 'conflict';
  }

  const wantedDivs = Array.isArray(item.wantedDivisions) ? item.wantedDivisions.filter(Boolean) : [];
  const wantsFromDiv = !fromLoc.division || wantedDivs.some((d) => divisionMatchesLoc(d, fromLoc));
  const wantsNearFromDiv =
    Boolean(fromLoc.division) && wantedDivs.some((d) => areDivisionsNearby(fromLoc.division, d));
  const wantsFromZone = (item.wantedZones || []).some((z) => zoneMatchesLoc(z, fromLoc));

  // Exact division-level reverse swap (e.g., Posted in Kota, wants Bhavnagar)
  if (postedDivMatch && wantsFromDiv) return 'exact-swap';

  // Posted in Kota, wants division nearby Bhavnagar (e.g., Rajkot, Ahmedabad, Vadodara)
  if (postedDivMatch && wantsNearFromDiv) return 'nearby-dest-match';

  // Posted in Kota (or unspecified in target zone), wants open origin zone with no conflicting explicit division
  if ((postedDivMatch || (postedDivUnspecified && postedZoneMatch)) && wantsFromZone && wantedDivs.length === 0) {
    return 'zone-match';
  }

  return 'conflict';
}

function summarizeWantedShort(item: { wantedDivisions?: string[]; wantedZones?: string[] }): string {
  const divs = (item.wantedDivisions || []).filter((d) => d && d !== 'Unspecified');
  if (divs.length > 0) return divs.slice(0, 2).join(', ');
  const zones = (item.wantedZones || [])
    .filter((z) => z && z !== 'Unspecified')
    .map((z) => z.replace(/\s*Railway$/i, '').trim());
  if (zones.length > 0) return zones.slice(0, 2).join(', ');
  return 'Open / Any Zone';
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
  const divName = item.division && item.division !== 'Unspecified' ? item.division : item.zone.replace(/\s*Railway$/i, '');
  const wantedSummary = summarizeWantedShort(item);

  if (isNearby) {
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

    score += bestRank <= 6 ? Math.max(58, 74 - bestRank * 2) : 58;
    const toName = interpreted.toLocation?.division || interpreted.toLocation?.zone || '';
    const fromName = interpreted.fromLocation?.division || interpreted.fromLocation?.zone || '';
    const targetName = interpreted.targetLocation?.division || interpreted.targetLocation?.zone || '';

    if (
      interpreted.direction === 'route' &&
      interpreted.toLocation &&
      divisionMatchesLoc(item.division, interpreted.toLocation)
    ) {
      reason = `Posted in ${divName} — Wants ${wantedSummary} (use for 3-Way / 4-Way Chain)`;
      score = Math.max(score, 68);
    } else if (interpreted.direction === 'route' && toName && fromName) {
      reason = `Near ${toName} (${divName}) — Wants ${wantedSummary}`;
    } else if (targetName) {
      reason = `Near ${targetName} (${divName}) — Wants ${wantedSummary}`;
    } else {
      reason = `Nearby (${divName}) — Wants ${wantedSummary}`;
    }
    tier = 'nearby';
  } else if (interpreted.direction === 'route' && interpreted.fromLocation && interpreted.toLocation) {
    const strict = evaluateRouteStrictness(item, interpreted.fromLocation, interpreted.toLocation);
    const fromName = interpreted.fromLocation.division || interpreted.fromLocation.zone.replace(/\s*Railway$/i, '');
    if (strict === 'exact-swap') {
      score += 72;
      tier = 'exact-swap';
      reason = `Direct 1-to-1 Swap — Currently in ${divName}, wants ${fromName}`;
    } else if (strict === 'nearby-dest-match') {
      const nearWanted =
        (item.wantedDivisions || []).find((d) => areDivisionsNearby(interpreted.fromLocation!.division, d)) ||
        wantedSummary;
      score += 56;
      tier = 'zone-match';
      reason = `Currently in ${divName} — Wants ${nearWanted} (near ${fromName})`;
    } else {
      const fromZoneShort = interpreted.fromLocation.zone.replace(/\s*Railway$/i, '');
      score += 52;
      tier = 'zone-match';
      reason = `Currently in ${divName} — Wants ${fromZoneShort} (Open)`;
    }
  } else if (interpreted.targetLocation) {
    const loc = interpreted.targetLocation;
    const targetName = loc.division || loc.zone.replace(/\s*Railway$/i, '');
    const postedDiv = divisionMatchesLoc(item.division, loc);
    const postedZone = zoneMatchesLoc(item.zone, loc);
    const wantsDiv = (item.wantedDivisions || []).some((d) => divisionMatchesLoc(d, loc));

    if (interpreted.direction === 'from') {
      if (wantsDiv) {
        score += 68;
        tier = 'exact-swap';
        reason = `Currently in ${divName} — Wants to come to ${targetName}`;
      } else {
        score += 54;
        tier = 'zone-match';
        reason = `Currently in ${divName} — Wants ${loc.zone.replace(/\s*Railway$/i, '')} (Open)`;
      }
    } else {
      if (postedDiv) {
        score += 68;
        tier = 'exact-swap';
        reason = `Currently in ${divName} — Leaving towards ${wantedSummary}`;
      } else if (postedZone) {
        score += 56;
        tier = 'zone-match';
        reason = `Currently in ${divName} — Leaving towards ${wantedSummary}`;
      } else {
        score += 46;
        tier = 'zone-match';
        reason = `Wants ${targetName} (${divName})`;
      }
    }
  } else {
    score += 42;
    reason = `Currently in ${divName} — Wants ${wantedSummary}`;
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

  // Enforce clean visual color bands:
  // Exact-Swap / Direct Target = Green (85–100)
  // Route Nearby-Dest / Zone-Open = Amber (74–84)
  // Nearby = Amber (58–78)
  let finalScore = Math.min(100, Math.round(score));
  if (isNearby) {
    finalScore = Math.max(58, Math.min(78, finalScore));
  } else if (tier === 'exact-swap') {
    finalScore = Math.max(85, Math.min(100, finalScore < 85 ? finalScore + 20 : finalScore));
  } else if (interpreted.direction === 'route') {
    finalScore = Math.max(72, Math.min(84, finalScore));
  }

  return {
    score: finalScore,
    tier,
    reason,
  };
}

/**
 * Pure hash-join 3-way & 4-way chain route finder:
 * - 3-way: You (from → to) • B (to → X) • C (X → from/nearby)
 * - 4-way: You (from → to) • B (to → X) • M (X → Y) • C (Y → from/nearby)
 */
export function computeSmartRouteChains(params: {
  fromLocation: ParsedLocation;
  toLocation: ParsedLocation;
  legBPool: SmartChainNode[];
  legCPool: SmartChainNode[];
  legMidPool?: SmartChainNode[];
  department?: string | null;
  post?: string | null;
  gradePay?: string | null;
  category?: SocialCategory | null;
  maxChains?: number;
}): SmartChainRoute[] {
  const { fromLocation, toLocation, legBPool, legCPool, maxChains = 8 } = params;
  const fromLabel = fromLocation.division || fromLocation.zone;
  const toLabel = toLocation.division || toLocation.zone;
  const fromCanon = (findZoneByDivision(fromLocation.division || '')?.division || fromLocation.division || '').toLowerCase();
  const toCanon = (findZoneByDivision(toLocation.division || '')?.division || toLocation.division || '').toLowerCase();

  // Deduplicated pool for intermediate hop M in 4-way chains
  const midMap = new Map<string, SmartChainNode>();
  for (const n of [...(params.legMidPool || []), ...legBPool, ...legCPool]) {
    if (!midMap.has(n.id)) midMap.set(n.id, n);
  }
  const midPool = Array.from(midMap.values());

  // Index legC and midPool by normalized division & zone for O(N) hash-join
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

  const cByDiv = new Map<string, SmartChainNode[]>();
  const cByZone = new Map<string, SmartChainNode[]>();
  for (const c of legCPool) {
    const canonDiv = (findZoneByDivision(c.division)?.division || c.division || '').toLowerCase();
    if (canonDiv) pushMap(cByDiv, canonDiv, c);
    for (const z of getAllZonesForDivision(c.division)) pushMap(cByZone, z, c);
    pushMap(cByZone, c.zone, c);
  }

  const mByDiv = new Map<string, SmartChainNode[]>();
  const mByZone = new Map<string, SmartChainNode[]>();
  for (const m of midPool) {
    const canonDiv = (findZoneByDivision(m.division)?.division || m.division || '').toLowerCase();
    if (canonDiv) pushMap(mByDiv, canonDiv, m);
    for (const z of getAllZonesForDivision(m.division)) pushMap(mByZone, z, m);
    pushMap(mByZone, m.zone, m);
  }

  const getWantedNorm = (node: SmartChainNode) => ({
    divs: (node.wantedDivisions || [])
      .filter((d) => d && d !== 'Unspecified')
      .map((d) => (findZoneByDivision(d)?.division || d).toLowerCase().trim()),
    rawDivs: (node.wantedDivisions || []).filter((d) => d && d !== 'Unspecified'),
    zones: (node.wantedZones || []).filter((z) => z && z !== 'Unspecified').map((z) => z.toLowerCase().trim()),
  });

  const nodeWantsTarget = (
    srcWanted: { divs: string[]; zones: string[] },
    target: SmartChainNode
  ): 'exact' | 'zone' | 'none' => {
    const tCanon = (findZoneByDivision(target.division)?.division || target.division || '').toLowerCase();
    if (tCanon && srcWanted.divs.includes(tCanon)) return 'exact';
    if (
      srcWanted.divs.length === 0 &&
      (srcWanted.zones.includes(target.zone.toLowerCase()) ||
        getAllZonesForDivision(target.division).some((z) => srcWanted.zones.includes(z.toLowerCase())))
    ) {
      return 'zone';
    }
    return 'none';
  };

  const evaluateClosingLeg = (c: SmartChainNode): { mode: 'exact' | 'zone' | 'near' | 'none'; returnDest: string } => {
    const cWantedDivs = (c.wantedDivisions || []).filter((d) => d && d !== 'Unspecified');
    const cWantsFromExact =
      fromLocation.division
        ? cWantedDivs.some((d) => divisionMatchesLoc(d, fromLocation))
        : (c.wantedZones || []).some((z) => zoneMatchesLoc(z, fromLocation));
    if (cWantsFromExact) return { mode: 'exact', returnDest: fromLabel };
    const cWantsFromZone =
      cWantedDivs.length === 0 && (c.wantedZones || []).some((z) => zoneMatchesLoc(z, fromLocation));
    if (cWantsFromZone) return { mode: 'zone', returnDest: fromLabel };
    const nearMatch =
      fromLocation.division
        ? cWantedDivs.find((d) => areDivisionsNearby(fromLocation.division, d))
        : undefined;
    if (nearMatch) return { mode: 'near', returnDest: nearMatch };
    return { mode: 'none', returnDest: fromLabel };
  };

  const isReqPostOk = (node: SmartChainNode) => {
    if (!params.post) return true;
    return evaluatePostCadreCompatibility(
      {
        post: params.post,
        department: params.department || undefined,
        gradePay: params.gradePay || String(node.gradePay),
      },
      node
    ).allowed;
  };

  const threeWayChains: SmartChainRoute[] = [];
  const fourWayChains: SmartChainRoute[] = [];
  const seen3 = new Set<string>();
  const seen4 = new Set<string>();

  for (const b of legBPool) {
    if (!isReqPostOk(b)) continue;
    const bCanon = (findZoneByDivision(b.division)?.division || b.division || '').toLowerCase();
    const bPostedExact = !toLocation.division || divisionMatchesLoc(b.division, toLocation);
    const bPostedNear =
      !bPostedExact &&
      Boolean(toLocation.division && b.division && areDivisionsNearby(toLocation.division, b.division));
    const bWanted = getWantedNorm(b);

    // ─── 3-Way Hash Join: You → B → C → You ───
    const candidateCs = new Set<SmartChainNode>();
    for (const wd of bWanted.divs) {
      for (const c of cByDiv.get(wd) || []) candidateCs.add(c);
    }
    if (bWanted.divs.length === 0) {
      for (const wz of bWanted.zones) {
        for (const c of cByZone.get(wz) || []) candidateCs.add(c);
      }
    }

    for (const c of candidateCs) {
      if (c.id === b.id) continue;
      if (String(b.gradePay) !== String(c.gradePay)) continue;
      if (!isReqPostOk(c)) continue;
      const bcCadre = evaluatePostCadreCompatibility(b, c);
      if (!bcCadre.allowed) continue;

      const pairKey = `${b.id}|${c.id}`;
      if (seen3.has(pairKey)) continue;

      const cCanon = (findZoneByDivision(c.division)?.division || c.division || '').toLowerCase();
      if (fromCanon && cCanon === fromCanon) continue;
      if (toCanon && cCanon === toCanon) continue;

      const bToC = nodeWantsTarget(bWanted, c);
      if (bToC === 'none') continue;

      const close = evaluateClosingLeg(c);
      if (close.mode === 'none') continue;

      seen3.add(pairKey);

      const bridgeLabel = c.division && c.division !== 'Unspecified' ? c.division : c.zone;
      const isNearbyBridge = bPostedNear || close.mode === 'near' || bToC === 'zone' || close.mode === 'zone';
      const leg1Quality: 'high' | 'medium' | 'low' = bPostedExact ? 'high' : 'medium';
      const leg2Quality: 'high' | 'medium' | 'low' = bToC === 'exact' ? 'high' : 'medium';
      const leg3Quality: 'high' | 'medium' | 'low' = close.mode === 'exact' ? 'high' : 'medium';

      let score = 95 + bcCadre.scoreDelta;
      if (bPostedNear) score -= 12;
      else if (!bPostedExact) score -= 8;
      if (bToC !== 'exact') score -= 9;
      if (close.mode === 'near') score -= 12;
      else if (close.mode === 'zone') score -= 8;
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
        post: b.post || params.post || 'Your Cadre',
        gradePay: String(b.gradePay),
        category: params.category || b.category,
        wantedZones: [toLocation.zone],
        wantedDivisions: toLocation.division ? [toLocation.division] : [],
        isVerified: true,
        listingType: 'you',
      };

      threeWayChains.push({
        id: `chain3-${b.id}-${c.id}`,
        type: '3-way',
        matchScore: finalScore,
        quality,
        bridgeLabel,
        isNearbyBridge,
        categoryWarning,
        summary: `You (${fromLabel} → ${toLabel}) • ${b.name} (${b.division || b.zone} → ${bridgeLabel}) • ${c.name} (${bridgeLabel} → ${close.returnDest})`,
        cycle: [youNode, b, c],
        legQualities: [leg1Quality, leg2Quality, leg3Quality],
      });
      if (threeWayChains.length >= 24) break;
    }

    // ─── 4-Way Hash Join: You → B → M → C → You ───
    if (fourWayChains.length < 18) {
      const candidateMs = new Set<SmartChainNode>();
      for (const wd of bWanted.divs) {
        for (const m of mByDiv.get(wd) || []) candidateMs.add(m);
      }
      if (bWanted.divs.length === 0) {
        for (const wz of bWanted.zones) {
          for (const m of mByZone.get(wz) || []) candidateMs.add(m);
        }
      }

      for (const m of candidateMs) {
        if (m.id === b.id) continue;
        if (String(b.gradePay) !== String(m.gradePay)) continue;
        if (!isReqPostOk(m)) continue;
        const mCanon = (findZoneByDivision(m.division)?.division || m.division || '').toLowerCase();
        if (!mCanon || mCanon === fromCanon || mCanon === toCanon || mCanon === bCanon) continue;

        const bmCadre = evaluatePostCadreCompatibility(b, m);
        if (!bmCadre.allowed) continue;
        const bToM = nodeWantsTarget(bWanted, m);
        if (bToM === 'none') continue;

        const mWanted = getWantedNorm(m);
        const mCandidateCs = new Set<SmartChainNode>();
        for (const wd of mWanted.divs) {
          for (const c of cByDiv.get(wd) || []) mCandidateCs.add(c);
        }
        if (mWanted.divs.length === 0) {
          for (const wz of mWanted.zones) {
            for (const c of cByZone.get(wz) || []) mCandidateCs.add(c);
          }
        }

        for (const c of mCandidateCs) {
          if (c.id === b.id || c.id === m.id) continue;
          if (String(m.gradePay) !== String(c.gradePay)) continue;
          if (!isReqPostOk(c)) continue;
          const cCanon = (findZoneByDivision(c.division)?.division || c.division || '').toLowerCase();
          if (!cCanon || cCanon === fromCanon || cCanon === toCanon || cCanon === bCanon || cCanon === mCanon) continue;

          const key4 = `${b.id}|${m.id}|${c.id}`;
          if (seen4.has(key4)) continue;

          const mcCadre = evaluatePostCadreCompatibility(m, c);
          const bcCadre = evaluatePostCadreCompatibility(b, c);
          if (!mcCadre.allowed || !bcCadre.allowed) continue;

          const mToC = nodeWantsTarget(mWanted, c);
          if (mToC === 'none') continue;

          const close = evaluateClosingLeg(c);
          if (close.mode === 'none') continue;

          seen4.add(key4);

          const mLabel = m.division && m.division !== 'Unspecified' ? m.division : m.zone;
          const cLabel = c.division && c.division !== 'Unspecified' ? c.division : c.zone;
          const isNearbyBridge =
            bPostedNear || bToM === 'zone' || mToC === 'zone' || close.mode !== 'exact';
          const leg1Q: 'high' | 'medium' | 'low' = bPostedExact ? 'high' : 'medium';
          const leg2Q: 'high' | 'medium' | 'low' = bToM === 'exact' ? 'high' : 'medium';
          const leg3Q: 'high' | 'medium' | 'low' = mToC === 'exact' ? 'high' : 'medium';
          const leg4Q: 'high' | 'medium' | 'low' = close.mode === 'exact' ? 'high' : 'medium';

          // Slightly below equivalent 3-way so 3-way always ranks ahead when equally exact
          let score = 92 + Math.min(bmCadre.scoreDelta, mcCadre.scoreDelta, bcCadre.scoreDelta);
          if (bPostedNear) score -= 10;
          else if (!bPostedExact) score -= 6;
          if (bToM !== 'exact') score -= 7;
          if (mToC !== 'exact') score -= 7;
          if (close.mode === 'near') score -= 10;
          else if (close.mode === 'zone') score -= 6;
          if (b.isVerified) score += 1;
          if (m.isVerified) score += 1;
          if (c.isVerified) score += 1;

          let categoryWarning: string | undefined;
          if (params.category && ['SC', 'ST'].includes(params.category)) {
            if (b.category !== params.category || m.category !== params.category || c.category !== params.category) {
              score -= 16;
              categoryWarning = `Category ${params.category} check: verify roster across ${b.category} / ${m.category} / ${c.category}.`;
            }
          }
          if (bmCadre.tier === 'level1_rbe99' || mcCadre.tier === 'level1_rbe99' || bcCadre.tier === 'level1_rbe99') {
            categoryWarning = categoryWarning
              ? `${categoryWarning} • RBE 99/2018`
              : `Level-1 Cross-Dept (RBE 99/2018): confirm destination medical standards.`;
          }

          let finalScore = Math.max(40, Math.min(94, Math.round(score)));
          if (isNearbyBridge && finalScore > 80) finalScore = 80;
          const quality: 'high' | 'medium' | 'low' =
            finalScore >= 85 ? 'high' : finalScore >= 60 ? 'medium' : 'low';

          const youNode: SmartChainNode = {
            id: 'you-origin',
            hrmsId: 'YOU',
            name: `You (${fromLabel})`,
            zone: fromLocation.zone,
            division: fromLabel,
            department: b.department,
            post: b.post || params.post || 'Your Cadre',
            gradePay: String(b.gradePay),
            category: params.category || b.category,
            wantedZones: [toLocation.zone],
            wantedDivisions: toLocation.division ? [toLocation.division] : [],
            isVerified: true,
            listingType: 'you',
          };

          fourWayChains.push({
            id: `chain4-${b.id}-${m.id}-${c.id}`,
            type: '4-way',
            matchScore: finalScore,
            quality,
            bridgeLabel: `${mLabel} → ${cLabel}`,
            isNearbyBridge,
            categoryWarning,
            summary: `You (${fromLabel} → ${toLabel}) • ${b.name} (${toLabel} → ${mLabel}) • ${m.name} (${mLabel} → ${cLabel}) • ${c.name} (${cLabel} → ${close.returnDest})`,
            cycle: [youNode, b, m, c],
            legQualities: [leg1Q, leg2Q, leg3Q, leg4Q],
          });

          if (fourWayChains.length >= 18) break;
        }
        if (fourWayChains.length >= 18) break;
      }
    }

    if (threeWayChains.length >= 24 && fourWayChains.length >= 18) break;
  }

  const sortChains = (arr: SmartChainRoute[]) =>
    arr.sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return Number(a.isNearbyBridge) - Number(b.isNearbyBridge);
    });

  const best3 = sortChains(threeWayChains).slice(0, 5);
  const best4 = sortChains(fourWayChains).slice(0, 4);
  return sortChains([...best3, ...best4]).slice(0, maxChains);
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

  // Bare-city & target searches ("Kota", "muje kota jana hai") show ONLY employees CURRENTLY POSTED in target (leaving target)!
  // Only explicit direction='from' queries show employees wanting to come to target.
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

  // For route queries, strictly reject division conflicts (NEVER dump unrelated pairs like Jabalpur->Mumbai into exactItems or nearbyItems!)
  let rejectedConflictCount = 0;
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
      rejectedConflictCount++;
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
      rejectedConflictCount++;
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
      : interpreted.direction === 'route' && rejectedConflictCount > 0
        ? exactNormalized.length
        : (hrmsTotal || 0) + (poolTotal || 0);

  // Direction-Aware & Route-Aware Nearby Discovery (strictly relevant only!)
  let nearbyItems: UnifiedListing[] = [];
  let nearbyTotal = 0;

  if (params.includeNearby !== false && interpreted.targetLocation) {
    const toDivRegexes = interpreted.nearbyDivisions.map((d) => new RegExp(escapeRegex(d.division), 'i'));

    const buildNearbyOr = (): any[] => {
      if (interpreted.direction === 'route' && interpreted.fromLocation && interpreted.toLocation) {
        const fromDivRe = getDivisionRegexPattern(interpreted.fromLocation);
        const toDivRe = getDivisionRegexPattern(interpreted.toLocation);
        const nearFromDivs = getNearbyDivisions(interpreted.fromLocation.division, interpreted.fromLocation.zone);
        const nearFromRegexes = nearFromDivs.map((d) => new RegExp(escapeRegex(d.division), 'i'));

        const branches: any[] = [];
        // 1. Employees posted in target (e.g. Kota) leaving towards ANY other division (useful for 3-way/4-way chains!)
        if (toDivRe) {
          branches.push({ division: toDivRe });
        } else {
          branches.push({ zone: { $in: interpreted.toLocation.zones } });
        }
        // 2. Employees posted NEAR target (e.g. Ratlam, Jaipur, Ajmer, Bhopal) wanting origin or nearby origin
        if (toDivRegexes.length > 0) {
          branches.push({
            division: { $in: toDivRegexes },
            $or: [
              ...(fromDivRe ? [{ wantedDivisions: fromDivRe }] : []),
              ...(nearFromRegexes.length > 0 ? [{ wantedDivisions: { $in: nearFromRegexes } }] : []),
              { wantedZones: { $in: interpreted.fromLocation.zones } },
            ],
          });
        }
        return branches;
      }

      if (interpreted.direction === 'from') {
        return toDivRegexes.length > 0 ? [{ wantedDivisions: { $in: toDivRegexes } }] : [];
      }
      // Target-only ('to' / bare city): show ONLY employees posted in nearby divisions (ready to leave nearby!)
      return toDivRegexes.length > 0 ? [{ division: { $in: toDivRegexes } }] : [];
    };

    const nearOr = buildNearbyOr();
    if (nearOr.length > 0) {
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

      const [nHrms, nPool] = await Promise.all([
        TransferRequest.find(nearHrmsFilter)
          .populate('userId', 'name hrmsId mobile isVerified status')
          .sort({ updatedAt: -1 })
          .limit(10)
          .maxTimeMS(5000)
          .lean(),
        CommunityPost.find(nearPoolFilter)
          .sort({ postedAt: -1, createdAt: -1 })
          .limit(24)
          .maxTimeMS(5000)
          .lean(),
      ]);

      const isStrictlyRelevantRouteNearby = (item: UnifiedListing): boolean => {
        if (interpreted.direction !== 'route' || !interpreted.fromLocation || !interpreted.toLocation) {
          return true;
        }
        // Allowed (A): Currently posted in exact target division (e.g. Kota leaving for elsewhere)
        if (divisionMatchesLoc(item.division, interpreted.toLocation)) return true;
        // Allowed (B): Currently posted near target (e.g. Ratlam/Jaipur) AND wants origin / nearby origin / origin zone open
        const postedNearTo = Boolean(
          interpreted.toLocation.division &&
            item.division &&
            areDivisionsNearby(interpreted.toLocation.division, item.division)
        );
        if (!postedNearTo) return false;
        const wDivs = (item.wantedDivisions || []).filter((d) => d && d !== 'Unspecified');
        const wantsFrom = wDivs.some((d) => divisionMatchesLoc(d, interpreted.fromLocation!));
        const wantsNearFrom = Boolean(
          interpreted.fromLocation.division &&
            wDivs.some((d) => areDivisionsNearby(interpreted.fromLocation!.division, d))
        );
        const wantsFromZoneOpen =
          wDivs.length === 0 &&
          (item.wantedZones || []).some((z) => zoneMatchesLoc(z, interpreted.fromLocation!));
        return wantsFrom || wantsNearFrom || wantsFromZoneOpen;
      };

      const seenNearIds = new Set<string>();
      const combinedNearby: UnifiedListing[] = [];
      for (const item of [
        ...nHrms.map((r: any) => mapHrms(r, true)).filter((x): x is UnifiedListing => x !== null),
        ...nPool.map((p: any) => mapPool(p, true)),
      ]) {
        if (!seenNearIds.has(item.id) && isStrictlyRelevantRouteNearby(item)) {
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
      nearbyTotal = filteredNearby.length;
    }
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

      const midFilter: Record<string, any> = { isActive: true };
      if (interpreted.department && !allowCrossDeptQuery) {
        midFilter.department = interpreted.department;
      }
      if (interpreted.gradePay) {
        midFilter.gradePay = interpreted.gradePay;
      }

      const [bHrms, bPool, cHrms, cPool, mPool] = await Promise.all([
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
        CommunityPost.find(midFilter)
          .sort({ confidence: -1, postedAt: -1 })
          .limit(80)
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

      const legMidPool: SmartChainNode[] = mPool.map(toChainNodePool);

      chainRoutes = computeSmartRouteChains({
        fromLocation: fromLoc,
        toLocation: toLoc,
        legBPool,
        legCPool,
        legMidPool,
        department: interpreted.department,
        post: interpreted.post,
        gradePay: interpreted.gradePay,
        category: interpreted.category,
        maxChains: 8,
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
