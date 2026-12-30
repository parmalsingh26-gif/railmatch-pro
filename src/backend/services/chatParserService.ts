import crypto from 'node:crypto';
import {
  BASIC_PAY_TO_GP,
  DIVISION_TO_ZONE,
  HINDI_RAILWAY_MAP,
  MAJOR_STATION_MAP,
  PAY_LEVEL_TO_GP,
  SPECIAL_RAILWAY_UNITS,
  STATE_TO_ZONES_MAP,
  ZONE_ALIASES,
  getAllZonesForDivision,
  normalizeDepartment,
  resolvePostAndDepartment,
  sanitizeEmployeeDisplayName,
  type SocialCategory,
} from '../../data/railwayMasterData';

export type ChatFormat = 'auto' | 'whatsapp' | 'telegram_json' | 'raw';
export type ChatSource = 'whatsapp' | 'telegram' | 'facebook' | 'manual';

export interface ParsedCommunityPost {
  contentHash: string;
  dedupKey: string;
  source: ChatSource;
  sourceGroup: string;
  senderName: string;
  contactMobile?: string;
  hrmsId?: string;
  zone: string;
  division: string;
  station: string;
  department: string;
  post: string;
  gradePay: string;
  category: SocialCategory;
  wantedZones: string[];
  wantedDivisions: string[];
  wantedStations: string[];
  rawMessage: string;
  confidence: number;
  postedAt: string;
  warnings: string[];
}

export interface AmbiguousCandidate {
  idx: number;
  text: string;
  sender?: string;
  postedAt: string;
  reason: 'unparsed' | 'low_confidence';
}

export interface ParseResult {
  posts: ParsedCommunityPost[];
  ambiguousCandidates?: AmbiguousCandidate[];
  stats: {
    detectedFormat: Exclude<ChatFormat, 'auto'>;
    totalScanned: number;
    validFound: number;
    noiseSkipped: number;
    datedBeforeCutoff?: number;
    duplicatesRemoved: number;
    durationMs: number;
  };
}

interface RawMessageChunk {
  text: string;
  sender?: string;
  postedAt?: Date;
}

const NOISE_PATTERNS = [
  /<media omitted>/i,
  /image omitted/i,
  /video omitted/i,
  /audio omitted/i,
  /sticker omitted/i,
  /document omitted/i,
  /messages and calls are end-to-end encrypted/i,
  /joined using this group's invite link/i,
  /created group "/i,
  /changed the subject/i,
  /changed this group's icon/i,
  /added \+?\d+/i,
  /\bleft$/i,
  /this message was deleted/i,
  /you deleted this message/i,
  /waiting for this message/i,
  /^null$/i,
];

const TRANSFER_SIGNAL_RE =
  /\b(?:mutual|transfer|trf|mt|want|wanted|need|required|chahiye|chahye|exchange|swap|gp|grade\s*pay|basic\s*pay|level|l-?[1-9]|group\s*d|hrms|alp|loco\s*pilot|station\s*master|asm|trackman|track\s*maintainer|pointsman|guard|train\s*manager|tc|tte|cctc|je|sse|tech|technician|clerk|os|jaa|translator|rajbhasha|esm|tcm|rpf|division|div|zone|nr|nwr|ncr|ner|nfr|wr|wcr|cr|er|ecr|ecor|sr|scr|scor|ser|secr|swr|mrk|konkan)\b/i;

const POTENTIAL_TRANSFER_CANDIDATE_RE =
  /(?:(?<!\d)(?:\+91[\s-]?|0)?[6-9]\d{9}(?!\d)|\b(?:mutual|transfer|trf|mt|jana|aana|chahiye|chahye|swap|exchange|posting|posted|working|want(?:ed)?|need(?:ed)?|required|division|div|zone|station|stn|railway|rly|hrms|alp|loco|sm|asm|guard|trackman|pointsman|tech|je|sse|clerk|cctc|tte|tc|gp|level|basic\s*pay|jaa|translator|rajbhasha|group\s*d)\b|->|→|=>)/i;

const WA_ANDROID_RE =
  /^(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)[\s\u00a0\u202f]*[-–][\s\u00a0\u202f]*([^:]{1,80}):\s*([\s\S]*)$/i;
const WA_ANDROID_SYS_RE =
  /^(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)[\s\u00a0\u202f]*[-–][\s\u00a0\u202f]+/i;
const WA_IOS_RE =
  /^\[(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)\][\s\u00a0\u202f]*([^:]{1,80}):\s*([\s\S]*)$/i;
const WA_IOS_SYS_RE =
  /^\[(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)\][\s\u00a0\u202f]+/i;

const escapeAlias = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SORTED_ZONE_KEYS = Object.keys(ZONE_ALIASES)
  .filter((k) => k.length >= 2)
  .sort((a, b) => b.length - a.length);

const COMBINED_ZONE_RE = new RegExp(
  `(?<![a-z0-9])(?:${SORTED_ZONE_KEYS.map(escapeAlias).join('|')})(?![a-z0-9])`,
  'gi'
);

const AMBIGUOUS_SHORT_DIVISIONS = new Set(['r', 'bb', 'sa', 'sr', 'sc', 'dr', 'st', 'et']);
const SORTED_DIVISION_KEYS = Object.keys(DIVISION_TO_ZONE)
  .filter((k) => k.length >= 3 && !AMBIGUOUS_SHORT_DIVISIONS.has(k))
  .sort((a, b) => b.length - a.length);

const COMBINED_DIVISION_RE = new RegExp(
  `(?<![a-z0-9])(?:${SORTED_DIVISION_KEYS.map(escapeAlias).join('|')})(?![a-z0-9])`,
  'gi'
);

const SORTED_HINDI_KEYS = Object.keys(HINDI_RAILWAY_MAP).sort((a, b) => b.length - a.length);
const SORTED_STATE_KEYS = Object.keys(STATE_TO_ZONES_MAP).sort((a, b) => b.length - a.length);
const SORTED_SPECIAL_UNIT_KEYS = Object.keys(SPECIAL_RAILWAY_UNITS).sort((a, b) => b.length - a.length);

const AMBIGUOUS_STATION_WORDS = new Set(['THE', 'AND', 'HQ', 'NEW', 'ALL', 'FOR', 'LOC', 'MOB', 'CAT', 'GEN', 'OBC', 'EWS', 'URI', 'PAY']);
const SR_POST_PREFIX_RE = /^sr\.?\s*(?:clerk|guard|cc|cctc|tech|alp|lp|sm|je|sse|section|commercial|ticket|dm|os|accounts|translator)\b/i;

// ─── Unicode, Emoji & Hindi Normalization ───
export function normalizeUnicodeText(text: string): string {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u00a0\u202f\u2007\u2009\u200a]/g, ' ')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff\ufe0e\ufe0f]/g, '')
    .replace(/[\u{1F3FB}-\u{1F3FF}]/gu, '') // emoji skin-tone modifiers
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '') // regional indicator letters (🇲🇺🇹🇺🇦🇱)
    .replace(/[━═─—]{3,}/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .trim();
}

export function transliterateHindiRailwayTerms(text: string): string {
  let out = String(text || '');
  if (!/[\u0900-\u097F]/.test(out)) return out;
  for (const hi of SORTED_HINDI_KEYS) {
    if (out.includes(hi)) {
      out = out.split(hi).join(HINDI_RAILWAY_MAP[hi]);
    }
  }
  return out;
}

function stripLeadingDecorators(line: string): string {
  return String(line || '')
    .replace(/^(?:\s|[\p{Emoji_Presentation}\p{Extended_Pictographic}\u2600-\u27BF]|[•▪▫➤►▸◆◇○●★☆■□✓✔✗✘]|(?:\d{1,2}[.)]\s+)|(?:[-–—*+]{1,2}\s+))+/gu, '')
    .replace(/^(?:[\s\u200c\u200d\ufe0f])+/g, '')
    .trim();
}

function cleanLabelValue(rawVal: string): string {
  return String(rawVal || '')
    .replace(/^[:=\-–—.\s]+/, '')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\u2600-\u27BF]/gu, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractLabeledField(lines: string[], labelRe: RegExp): string {
  for (const rawLine of lines) {
    const clean = stripLeadingDecorators(rawLine);
    const m = clean.match(labelRe);
    if (m) {
      const val = cleanLabelValue(m[1] || '');
      if (val) return val;
    }
  }
  return '';
}

function parseDateFlexible(datePart: string, timePart?: string): Date {
  const parts = datePart.split(/[\/\-.]/).map((n) => parseInt(n, 10));
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    let d: number;
    let m: number;
    let y: number;
    if (parts[0] >= 1900) {
      [y, m, d] = parts;
    } else {
      [d, m, y] = parts;
      if (y < 100) y += 2000;
      if (m > 12 && d <= 12) [d, m] = [m, d];
    }
    let hours = 12;
    let mins = 0;
    if (timePart) {
      const normalizedTime = timePart.replace(/[\u00a0\u202f]/g, ' ');
      const tm = normalizedTime.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?/i);
      if (tm) {
        hours = parseInt(tm[1], 10);
        mins = parseInt(tm[2], 10);
        const ap = tm[3]?.toLowerCase().replace(/\./g, '');
        if (ap === 'pm' && hours < 12) hours += 12;
        if (ap === 'am' && hours === 12) hours = 0;
      }
    }
    const dt = new Date(y, m - 1, d, hours, mins);
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() >= 2018 && dt.getFullYear() <= 2035) {
      return dt;
    }
  }
  return new Date();
}

function flattenTelegramText(text: unknown): string {
  if (typeof text === 'string') return text;
  if (Array.isArray(text)) {
    return text
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part) return String((part as any).text || '');
        return '';
      })
      .join('');
  }
  return '';
}

function splitTelegramJson(rawText: string): { chunks: RawMessageChunk[]; groupName?: string } | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const messages = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.messages) ? parsed.messages : null;
    if (!messages) return null;
    const groupName = !Array.isArray(parsed) && typeof parsed?.name === 'string' ? parsed.name.trim() : undefined;
    const chunks: RawMessageChunk[] = [];
    for (const msg of messages) {
      if (!msg || typeof msg !== 'object') continue;
      if (msg.type && msg.type !== 'message') continue;
      const text = flattenTelegramText(msg.text).trim();
      if (!text) continue;
      const sender = typeof msg.from === 'string' ? msg.from.trim() : undefined;
      const postedAt = msg.date ? new Date(msg.date) : undefined;
      chunks.push({
        text,
        sender,
        postedAt: postedAt && !Number.isNaN(postedAt.getTime()) ? postedAt : undefined,
      });
    }
    return { chunks, groupName };
  } catch {
    return null;
  }
}

function splitWhatsApp(rawText: string): RawMessageChunk[] | null {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  let headerHits = 0;
  for (let i = 0; i < Math.min(lines.length, 40); i++) {
    if (WA_ANDROID_RE.test(lines[i]) || WA_IOS_RE.test(lines[i]) || WA_ANDROID_SYS_RE.test(lines[i]) || WA_IOS_SYS_RE.test(lines[i])) {
      headerHits++;
    }
  }
  if (headerHits === 0) return null;

  const chunks: RawMessageChunk[] = [];
  let current: RawMessageChunk | null = null;

  for (const line of lines) {
    const cleanedLine = line.replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '');
    const mAndroid = cleanedLine.match(WA_ANDROID_RE);
    const mIos = !mAndroid ? cleanedLine.match(WA_IOS_RE) : null;
    const m = mAndroid || mIos;

    if (m) {
      if (current) chunks.push(current);
      current = {
        postedAt: parseDateFlexible(m[1], m[2]),
        sender: m[3].trim(),
        text: m[4].trim(),
      };
      continue;
    }

    if (WA_ANDROID_SYS_RE.test(cleanedLine) || WA_IOS_SYS_RE.test(cleanedLine)) {
      if (current) {
        chunks.push(current);
        current = null;
      }
      continue;
    }

    if (current) {
      current.text += `\n${cleanedLine}`;
    } else if (cleanedLine.trim()) {
      current = { text: cleanedLine.trim() };
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const TELEGRAM_BOT_HEADER_RE = /(?:^|\n)(?=(?:[^\w\n]{0,8})?NEW\s+MUTUAL\s+TRANSFER\s+REQUEST\b)/i;
const SINGLE_FIELD_LINE_RE = /^(?:name|candidate|department|dept|category|cat|grade\s*pay|basic\s*pay|pay|level|post|designation|zone|division|div|station|stn|hq|unit|wanted|want|need|contact|mob|mobile|phone|whatsapp|hrms)\s*[:=\-–]/i;

function splitRawPosts(rawText: string): RawMessageChunk[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/[\u200e\u200f\ufeff]/g, '').trim();
  if (!normalized) return [];

  // 1. If Telegram bot template header "NEW MUTUAL TRANSFER REQUEST" appears multiple times,
  //    split strictly at outer headers (ignoring nested "📋 NEW MUTUAL TRANSFER REQUEST" right under "📝 Transfer Details:")
  const outerHeaderMatches = [...normalized.matchAll(/(?:^|\n)\s*(?:[^\w\n]{0,8})?NEW\s+MUTUAL\s+TRANSFER\s+REQUEST\b/gi)];
  if (outerHeaderMatches.length >= 2) {
    const startOffsets: number[] = [];
    for (const m of outerHeaderMatches) {
      const idx = m.index ?? 0;
      const before = normalized.slice(Math.max(0, idx - 60), idx);
      // Skip nested duplicate header right after "Transfer Details:"
      if (/transfer\s+details\s*:/i.test(before)) continue;
      startOffsets.push(idx);
    }
    if (startOffsets.length >= 2) {
      const chunks: RawMessageChunk[] = [];
      for (let i = 0; i < startOffsets.length; i++) {
        const start = startOffsets[i];
        const end = i + 1 < startOffsets.length ? startOffsets[i + 1] : normalized.length;
        const body = normalized.slice(start, end).trim();
        if (body.length >= 18) chunks.push({ text: body });
      }
      if (chunks.length >= 2) return chunks;
    }
  }
  void TELEGRAM_BOT_HEADER_RE;

  // 2. Fallback: split by blank lines / dividers, then merge consecutive single-field "Key :- Value" blocks
  const rawBlocks = normalized
    .split(/\n\s*(?:[-=_*]{3,}\s*\n|\n+)|(?=\n\s*(?:post\s*#?\d+[:.)]|\d+[.)]\s+(?:name|current|present|from|post|zone|alp|sm|trackman)))/i)
    .map((b) => b.trim())
    .filter(Boolean);

  const mergedBlocks: string[] = [];
  for (const blk of rawBlocks) {
    const blkLines = blk.split('\n').map((l) => stripLeadingDecorators(l)).filter(Boolean);
    const isShortFieldBlock =
      blkLines.length <= 2 &&
      blkLines.every((l) => SINGLE_FIELD_LINE_RE.test(l) || /^(?:mutual\s*transfer|transfer\s*details|new\s*mutual)/i.test(l));
    const prev = mergedBlocks.length > 0 ? mergedBlocks[mergedBlocks.length - 1] : '';
    const prevHasContact = /(?:contact|mob|mobile|phone)[\s:.\-+]*\d{10}/i.test(prev);
    const prevHasWanted = /(?:^|\n)\s*(?:[^\w\n]{0,8})?(?:wanted|want\s+location)/im.test(prev);
    const blkIsNewStart = /^(?:new\s+mutual\s+transfer|candidate\s*:)/i.test(blkLines[0] || '');

    if (
      prev &&
      !blkIsNewStart &&
      !(prevHasContact && prevHasWanted) &&
      (isShortFieldBlock || /^(?:candidate|transfer\s*details|name|department|dept|category|grade\s*pay|basic\s*pay|post|zone|division|station|wanted|mob|contact)\s*[:=\-–]/i.test(blkLines[0] || ''))
    ) {
      mergedBlocks[mergedBlocks.length - 1] = `${prev}\n${blk}`;
    } else {
      mergedBlocks.push(blk);
    }
  }

  const finalChunks: RawMessageChunk[] = [];
  for (const block of mergedBlocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const arrowLineCount = lines.filter((l) => /(?:->|→|=>|\bto\b)/i.test(l) && TRANSFER_SIGNAL_RE.test(l) && l.length >= 20).length;
    if (lines.length >= 2 && arrowLineCount >= 2 && !/^\s*(?:[^\w\n]{0,8})?(?:name|candidate|current|present|from|want|post|zone|div|gp|grade|basic|mob|cat|dept|station)/im.test(block)) {
      for (const line of lines) {
        finalChunks.push({ text: line.replace(/^\d+[.)]\s*/, '') });
      }
    } else {
      finalChunks.push({ text: block });
    }
  }
  return finalChunks;
}

interface ExtractedLocations {
  zones: string[];
  divisions: string[];
  stations: string[];
}

function resolveZoneFromText(text: string): { zone: string; isSpecialUnit: boolean } | null {
  const low = text.toLowerCase();

  // Check special railway units first (Konkan Railway, CLW, ICF, etc.)
  for (const key of SORTED_SPECIAL_UNIT_KEYS) {
    const re = new RegExp(`(?<![a-z0-9])${escapeAlias(key)}(?![a-z0-9])`, 'i');
    if (re.test(low)) {
      return { zone: SPECIAL_RAILWAY_UNITS[key], isSpecialUnit: true };
    }
  }

  for (const m of text.matchAll(COMBINED_ZONE_RE)) {
    const key = m[0].toLowerCase();
    if (key === 'sr' && SR_POST_PREFIX_RE.test(text.slice(m.index ?? 0, (m.index ?? 0) + 36))) {
      continue;
    }
    const zoneName = ZONE_ALIASES[key];
    if (zoneName) {
      return { zone: zoneName, isSpecialUnit: false };
    }
  }
  return null;
}

function disambiguateDivisionForZone(divisionName: string, explicitZone: string): string {
  const dLow = divisionName.toLowerCase().trim();
  if (!explicitZone) return divisionName;
  if (explicitZone === 'Western Railway' && dLow === 'mumbai') {
    return 'Mumbai Central';
  }
  if (explicitZone === 'Central Railway' && dLow === 'mumbai central') {
    return 'Mumbai';
  }
  return divisionName;
}

function extractLocationsFromSegment(segment: string, isWanted = false): ExtractedLocations {
  const zones: string[] = [];
  const divisions: string[] = [];
  const stations: string[] = [];
  const addUnique = (arr: string[], val: string) => {
    if (val && !arr.includes(val)) arr.push(val);
  };

  if (!segment) return { zones, divisions, stations };

  const cleaned = segment
    .replace(/\b(?:central\s+govt|central\s+government|eastern\s+time|western\s+style|northern\s+india|southern\s+india)\b/gi, ' ')
    .replace(/\b(?:general|gen)\b/gi, ' ');

  // 1. Explicit zone names/codes & special units FIRST (so "Mumbai WR" keeps WR!)
  const explicitZoneHit = !isWanted ? resolveZoneFromText(cleaned) : null;
  if (explicitZoneHit) {
    addUnique(zones, explicitZoneHit.zone);
  }

  for (const key of SORTED_SPECIAL_UNIT_KEYS) {
    const re = new RegExp(`(?<![a-z0-9])${escapeAlias(key)}(?![a-z0-9])`, 'i');
    if (re.test(cleaned)) {
      addUnique(zones, SPECIAL_RAILWAY_UNITS[key]);
    }
  }

  // 2. Explicit divisions (auto-infer parent zone ONLY if no conflicting explicit zone on current posting!)
  for (const m of cleaned.matchAll(COMBINED_DIVISION_RE)) {
    const matchedKey = m[0].toLowerCase();
    const info = DIVISION_TO_ZONE[matchedKey];
    if (!info) continue;

    if (explicitZoneHit && !isWanted) {
      const divName = disambiguateDivisionForZone(info.division, explicitZoneHit.zone);
      addUnique(divisions, divName);
      // Do NOT add default zone if explicit zone already overrides it (e.g. Kolkata HQ (SER) must NOT add Eastern Railway!)
      const divZones = getAllZonesForDivision(divName);
      if (!explicitZoneHit.isSpecialUnit && divZones.includes(explicitZoneHit.zone)) {
        addUnique(zones, explicitZoneHit.zone);
      }
    } else {
      addUnique(divisions, info.division);
      addUnique(zones, info.zone);
    }
  }

  // 3. Explicit station codes — O(1) lookup
  const upperMatches = cleaned.match(/\b[A-Z]{2,4}\b/g);
  if (upperMatches) {
    const seenTokens = new Set<string>();
    for (const token of upperMatches) {
      if (seenTokens.has(token) || AMBIGUOUS_STATION_WORDS.has(token)) continue;
      seenTokens.add(token);
      const st = MAJOR_STATION_MAP[token];
      if (!st) continue;
      if (token.length >= 3) {
        addUnique(stations, token);
        addUnique(divisions, explicitZoneHit && !isWanted ? disambiguateDivisionForZone(st.division, explicitZoneHit.zone) : st.division);
        if (!explicitZoneHit || isWanted) addUnique(zones, st.zone);
      } else {
        if (token === 'SC' && !/\b(?:st(?:atio)?n|div|scr|secunderabad|from|to|want)\b/i.test(cleaned)) continue;
        if (token === 'ST' && !/\b(?:st(?:atio)?n|div|wr|surat|from|to|want)\b/i.test(cleaned)) continue;
        if (['JP', 'JU', 'MB', 'ET', 'DR'].includes(token) || /\b(?:st(?:atio)?n|code|jn)\b/i.test(cleaned)) {
          addUnique(stations, token);
          addUnique(divisions, st.division);
          if (!explicitZoneHit || isWanted) addUnique(zones, st.zone);
        }
      }
    }
  }

  // 4. All explicit zone names & codes
  for (const m of cleaned.matchAll(COMBINED_ZONE_RE)) {
    const key = m[0].toLowerCase();
    if (key === 'sr' && SR_POST_PREFIX_RE.test(cleaned.slice(m.index ?? 0, (m.index ?? 0) + 36))) {
      continue;
    }
    const zoneName = ZONE_ALIASES[key];
    if (zoneName) addUnique(zones, zoneName);
  }

  // 5. State-to-zone hints on wantedPart (e.g. "(Near Rajasthan)" -> North Western Railway)
  if (isWanted) {
    const low = cleaned.toLowerCase();
    for (const stKey of SORTED_STATE_KEYS) {
      const re = new RegExp(`(?<![a-z0-9])${escapeAlias(stKey)}(?![a-z0-9])`, 'i');
      if (re.test(low)) {
        for (const z of STATE_TO_ZONES_MAP[stKey]) {
          addUnique(zones, z);
        }
      }
    }

    // Preserve extra unmatched clean city/station tokens from wanted list
    const strippedWanted = cleaned
      .replace(/^(?:wanted(?:\s+location)?|want|need|required|chahiye|desired|preference|pref|target|dest(?:ination)?)\s*[:=\-–]?/i, '')
      .replace(/\([^)]*\)/g, ' ');
    const rawTokens = strippedWanted
      .split(/[\/,;|&]+/)
      .map((t) => cleanLabelValue(t))
      .filter((t) => t.length >= 2 && t.length <= 36);
    for (const tok of rawTokens) {
      const tLow = tok.toLowerCase();
      if (/^(?:any|all|open|near|nearby|around|zone|div|division|hq|station|stn|anywhere|or|and|india|home|town)$/i.test(tLow)) continue;
      if (DIVISION_TO_ZONE[tLow] || ZONE_ALIASES[tLow] || STATE_TO_ZONES_MAP[tLow] || MAJOR_STATION_MAP[tok.toUpperCase()]) continue;
      if (/^[A-Za-z][A-Za-z0-9 .\-]{1,30}$/.test(tok) && !/\d{6,}/.test(tok)) {
        addUnique(stations, tok.toUpperCase());
      }
    }
  }

  return { zones, divisions, stations };
}

const ARROW_SEP_RE = /(?:->|→|=>|↔|<->)/;
const INLINE_WANT_SEP_RE = /\b(?:want(?:ed)?(?:\s+location)?|need(?:ed)?|required|chahiye|chahye|looking\s+for|to\s+go(?:\s+to)?)\b/i;
const INLINE_TO_SEP_RE = /\s+\bto\b\s+/i;

function splitCurrentAndWanted(text: string): { currentPart: string; wantedPart: string } {
  const lines = text.split('\n').map((l) => stripLeadingDecorators(l)).filter(Boolean);
  const currentLines: string[] = [];
  const wantedLines: string[] = [];

  const wantedStartRe =
    /^(?:wanted(?:\s+(?:location|place|zone|div(?:ision)?|stn|station))?|want(?:s|\s+to\s+(?:go|transfer|come))?|required|need(?:ed)?|chahiye|chahye|looking\s+for|desired(?:\s+location)?|preference|pref|target|dest(?:ination)?|home\s*(?:zone|div|division|town)?|going\s+to|to)\s*(?:[:=\-–]|$)/i;
  const nonWantedFieldRe =
    /^(?:contact|mob(?:ile)?|ph(?:one)?|call|w\.?a\.?|whatsapp|hrms|name|candidate|post|designation|cadre|cat(?:egory)?|caste|roster|grade\s*pay|g\.?p\.?|basic\s*pay|pay|level|department|dept|current(?:ly)?|present(?:ly)?|working|posted|posting|my\s+(?:zone|div|division|station|posting)|zone|division|div|station|stn|hq|unit|lobby|depot)\s*[:=\-–]/i;

  if (lines.length >= 2) {
    let mode: 'none' | 'current' | 'wanted' = 'none';
    let foundWanted = false;

    for (const line of lines) {
      // Handle single line like "Current: Kota -> Wanted: Jaipur"
      if (wantedStartRe.test(line) === false && /\b(?:current|present|from|posted)\b/i.test(line) && /\b(?:wanted|want|need|chahiye)\b/i.test(line)) {
        const inlineSep = ARROW_SEP_RE.exec(line) || INLINE_WANT_SEP_RE.exec(line) || INLINE_TO_SEP_RE.exec(line);
        if (inlineSep && inlineSep.index > 0) {
          currentLines.push(line.slice(0, inlineSep.index));
          wantedLines.push(line.slice(inlineSep.index + inlineSep[0].length));
          foundWanted = true;
          continue;
        }
      }

      if (wantedStartRe.test(line)) {
        wantedLines.push(line);
        mode = 'wanted';
        foundWanted = true;
      } else if (nonWantedFieldRe.test(line)) {
        mode = 'current';
        // Only push location-bearing lines into currentLines (skip pure Contact/Mob lines so phone digits never confuse parsers)
        if (!/^(?:contact|mob(?:ile)?|ph(?:one)?|call|w\.?a\.?|whatsapp|hrms)\s*[:=\-–]/i.test(line)) {
          currentLines.push(line);
        }
      } else if (mode === 'wanted') {
        wantedLines.push(line);
      } else {
        currentLines.push(line);
      }
    }

    if (foundWanted) {
      return {
        currentPart: currentLines.join('\n'),
        wantedPart: wantedLines.join('\n'),
      };
    }

    if (lines.some((l) => ARROW_SEP_RE.test(l))) {
      const flat = lines.join(' ');
      const mArrowLine = ARROW_SEP_RE.exec(flat);
      if (mArrowLine) {
        return {
          currentPart: flat.slice(0, mArrowLine.index),
          wantedPart: flat.slice(mArrowLine.index + mArrowLine[0].length),
        };
      }
    }
  }

  const mArrow = ARROW_SEP_RE.exec(text);
  if (mArrow && mArrow.index > 0) {
    return {
      currentPart: text.slice(0, mArrow.index),
      wantedPart: text.slice(mArrow.index + mArrow[0].length),
    };
  }

  const mWant = INLINE_WANT_SEP_RE.exec(text);
  if (mWant && mWant.index >= 0) {
    const afterWant = text.slice(mWant.index + mWant[0].length);
    const mFromAfter = /\bfrom\b\s+/i.exec(afterWant);
    if (mFromAfter && mFromAfter.index < 30) {
      const fromBody = afterWant.slice(mFromAfter.index + mFromAfter[0].length);
      const mToAfterFrom = INLINE_TO_SEP_RE.exec(fromBody);
      if (mToAfterFrom && mToAfterFrom.index > 0) {
        return {
          currentPart: fromBody.slice(0, mToAfterFrom.index),
          wantedPart: fromBody.slice(mToAfterFrom.index + mToAfterFrom[0].length),
        };
      }
    }
    return {
      currentPart: text.slice(0, mWant.index),
      wantedPart: afterWant,
    };
  }

  const mTo = INLINE_TO_SEP_RE.exec(text);
  if (mTo && mTo.index > 0) {
    return {
      currentPart: text.slice(Math.max(0, mTo.index - 80), mTo.index),
      wantedPart: text.slice(mTo.index + mTo[0].length, mTo.index + mTo[0].length + 140),
    };
  }

  return { currentPart: text, wantedPart: '' };
}

function extractMobile(text: string): string | undefined {
  const labeled = text.match(/(?:mob(?:ile)?|ph(?:one)?|no\.?|call|contact|w\.?a\.?|whatsapp)[\s:.\-+]*?(?:91[\s-]?)?([6-9]\d{9})(?!\d)/i);
  if (labeled) return labeled[1];
  const raw = text.match(/(?<!\d)(?:\+91[\s-]?|0)?([6-9]\d{9})(?!\d)/);
  return raw ? raw[1] : undefined;
}

function extractHrmsId(text: string): string | undefined {
  const m = text.match(/(?:hrms(?:\s*id)?)[\s:.\-]*([A-Z0-9]{5,10})\b/i);
  return m ? m[1].toUpperCase() : undefined;
}

function extractCategory(text: string): { category: SocialCategory; found: boolean } {
  const labeled = text.match(/(?:cat(?:egory)?|caste|community|roster)[\s:=\-–.]*(ur|gen(?:eral)?|obc|sc|st|ews)\b/i);
  if (labeled) {
    const val = labeled[1].toUpperCase();
    if (val === 'GEN' || val === 'GENERAL') return { category: 'UR', found: true };
    return { category: val as SocialCategory, found: true };
  }
  if (/\b(?:OBC)\b/i.test(text)) return { category: 'OBC', found: true };
  if (/\b(?:EWS)\b/i.test(text)) return { category: 'EWS', found: true };
  if (/\b(?:UR|GENERAL)\b/i.test(text)) return { category: 'UR', found: true };
  if (/(?<![A-Za-z])SC(?![A-Za-z])/.test(text) && !/\b(?:SC\s+div|SCR|secunderabad)\b/i.test(text)) {
    return { category: 'SC', found: true };
  }
  if (/(?<![A-Za-z])ST(?![A-Za-z])/.test(text) && !/\b(?:ST\s+div|surat)\b/i.test(text)) {
    return { category: 'ST', found: true };
  }
  return { category: 'UR', found: false };
}

function extractGradePay(text: string, defaultGp?: string): { gradePay: string; found: boolean } {
  // 1. Explicit GP or Level/GP combo: "GP 4200", "GRADE PAY - 4200 Level-6", "(Level 5/2800)"
  const gpMatch = text.match(/(?:grade\s*pay|g\.?p\.?|level\s*[\-]?\s*\d{1,2}\s*\/)[\s:₹.\-]*(1800|1900|2000|2400|2800|4200|4600|4800|5400)\b/i);
  if (gpMatch) return { gradePay: gpMatch[1], found: true };

  // 2. Basic Pay mapping (e.g. "BASIC PAY - 29,200" -> 2800, "35400" -> 4200)
  const basicMatch = text.match(/(?:basic(?:\s*pay)?|pay)[\s:=₹\-–]*([1-5]\d,?\d{3})\b/i);
  if (basicMatch) {
    const bp = basicMatch[1].replace(/,/g, '');
    if (BASIC_PAY_TO_GP[bp]) return { gradePay: BASIC_PAY_TO_GP[bp], found: true };
  }

  // 3. Bare 4-digit GP
  const bareGp = text.match(/\b(1800|1900|2000|2400|2800|4200|4600|4800|5400)\s*(?:gp|grade\s*pay|level)?\b/i);
  if (bareGp && !/\b(?:18|19|20)\d{2}\s*(?:am|pm|hrs)\b/i.test(bareGp[0])) {
    const num = bareGp[1];
    if (num !== '2000' || /gp|pay|level|grade/i.test(text)) {
      return { gradePay: num, found: true };
    }
  }

  // 4. Pay Level: "Level 6", "Level-2", "L-1", "L5", "Group D"
  const lvlMatch = text.match(/(?:pay\s*level|level|(?<![a-z])l[\s-]?)(10|[1-9])\b/i);
  if (lvlMatch && PAY_LEVEL_TO_GP[lvlMatch[1]]) {
    return { gradePay: PAY_LEVEL_TO_GP[lvlMatch[1]], found: true };
  }
  if (/\bgroup[\s-]?d\b/i.test(text)) {
    return { gradePay: '1800', found: true };
  }

  return { gradePay: defaultGp || '1800', found: false };
}

function cleanPostLabel(rawPost: string): string {
  return rawPost
    .replace(/\(\s*cen[\s\w\/\-]*\)/gi, '')
    .replace(/\(\s*level[\s\w\/\-,]*\)/gi, '')
    .replace(/\(\s*gp[\s₹\d\/\-]*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 75);
}

function extractSenderName(lines: string[], headerSender?: string, post?: string, division?: string): string {
  const labeledName = extractLabeledField(lines, /^name\s*[:=\-–]+\s*(.+)$/i);
  const cleanedName = labeledName
    .replace(/\(@[^)]+\)/g, '')
    .replace(/\s+(?:post|zone|div|mob|hrms|cat|gp).*$/i, '')
    .trim();

  const labeledCandidate = extractLabeledField(lines, /^candidate\s*[:=\-–]+\s*(.+)$/i);
  const cleanedCandidate = labeledCandidate
    .replace(/\(@[^)]+\)/g, '')
    .replace(/\([^)]*\)/g, '')
    .trim();

  // Prefer Candidate if Name is missing or just 2-letter initials like "PL"
  if (cleanedName.length >= 3 && !/^[A-Z]{2}$/.test(cleanedName)) {
    return sanitizeEmployeeDisplayName(cleanedName.slice(0, 60), post, division);
  }
  if (cleanedCandidate.length >= 2) {
    return sanitizeEmployeeDisplayName(cleanedCandidate.slice(0, 60), post, division);
  }
  if (cleanedName.length >= 2) {
    return sanitizeEmployeeDisplayName(cleanedName.slice(0, 60), post, division);
  }
  if (headerSender) {
    const cleanHeader = headerSender.replace(/[^\w\s.+()-]/g, '').trim();
    if (cleanHeader && !/^\+?\d[\d\s\-()]{6,}$/.test(cleanHeader)) {
      return sanitizeEmployeeDisplayName(cleanHeader.slice(0, 60), post, division);
    }
  }
  return sanitizeEmployeeDisplayName('', post, division);
}

export function computeContentHash(post: {
  contactMobile?: string;
  senderName: string;
  zone: string;
  department: string;
  gradePay: string;
  wantedZones: string[];
  rawMessage: string;
}): string {
  const identity = (post.contactMobile || post.senderName || 'anon').toLowerCase().trim();
  const sortedWanted = [...post.wantedZones].sort().join(',');
  const snippet = post.rawMessage
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 120);
  const payload = `${identity}|${post.zone.toLowerCase()}|${post.department.toLowerCase()}|${post.gradePay}|${sortedWanted}|${snippet}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function computeDedupKey(post: {
  hrmsId?: string;
  contactMobile?: string;
  senderName?: string;
  zone: string;
  division?: string;
  department: string;
  gradePay: string;
  wantedZones: string[];
  wantedDivisions?: string[];
}): string {
  const norm = (s?: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();
  const hrms = norm(post.hrmsId);
  const mob = String(post.contactMobile || '').replace(/\D/g, '').slice(-10);
  const hasStrongId = Boolean(hrms || /^[6-9]\d{9}$/.test(mob));
  const idPart = hasStrongId ? `id:${hrms || mob}` : `sig:${norm(post.senderName) || 'emp'}`;
  const wantedZones = [...new Set((post.wantedZones || []).map(norm).filter(Boolean))].sort().join(',');
  const wantedDivs = [...new Set((post.wantedDivisions || []).map(norm).filter(Boolean))].sort().join(',');
  const core = `${idPart}|${norm(post.zone)}|${norm(post.division)}|${norm(post.department)}|${norm(post.gradePay)}|${wantedZones}`;
  const payload = hasStrongId ? core : `${core}|${wantedDivs}`;
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 32);
}

export interface PreExtractedMessageChunk {
  text: string;
  sender?: string;
  postedAt?: string | Date;
}

export function parseChatDump(input: {
  rawText?: string;
  chunks?: PreExtractedMessageChunk[];
  format?: ChatFormat;
  source?: ChatSource;
  sourceGroup?: string;
  maxPosts?: number;
  sinceDate?: string;
  collectAmbiguous?: boolean;
  maxAmbiguous?: number;
}): ParseResult {
  const startedAt = Date.now();
  const rawText = String(input.rawText || '');
  const requestedFormat = input.format || 'auto';
  const maxPosts = Math.max(1, Math.min(10000, input.maxPosts || 10000));
  const collectAmbiguous = Boolean(input.collectAmbiguous);
  const maxAmbiguous = Math.max(0, Math.min(600, input.maxAmbiguous ?? 400));
  const sinceMs = input.sinceDate ? new Date(input.sinceDate).getTime() : NaN;
  const hasSinceFilter = !Number.isNaN(sinceMs) && sinceMs > 0;

  let detectedFormat: Exclude<ChatFormat, 'auto'> = 'raw';
  let chunks: RawMessageChunk[] = [];
  let inferredGroup = input.sourceGroup?.trim();

  if (Array.isArray(input.chunks) && input.chunks.length > 0) {
    detectedFormat = requestedFormat === 'auto' ? 'telegram_json' : requestedFormat;
    chunks = input.chunks
      .filter((c) => c && typeof c.text === 'string' && c.text.trim().length > 0)
      .map((c) => {
        const dt = c.postedAt ? new Date(c.postedAt) : undefined;
        return {
          text: c.text,
          sender: typeof c.sender === 'string' ? c.sender.trim() : undefined,
          postedAt: dt && !Number.isNaN(dt.getTime()) ? dt : undefined,
        };
      });
  } else {
    if (requestedFormat === 'telegram_json' || (requestedFormat === 'auto' && rawText.trim().startsWith('{'))) {
      const tg = splitTelegramJson(rawText);
      if (tg) {
        detectedFormat = 'telegram_json';
        chunks = tg.chunks;
        if (!inferredGroup && tg.groupName) inferredGroup = tg.groupName;
      }
    }

    if (chunks.length === 0 && (requestedFormat === 'whatsapp' || requestedFormat === 'auto')) {
      const wa = splitWhatsApp(rawText);
      if (wa && wa.length > 0) {
        detectedFormat = 'whatsapp';
        chunks = wa;
      }
    }

    if (chunks.length === 0) {
      detectedFormat = 'raw';
      chunks = splitRawPosts(rawText);
    }
  }

  const effectiveSource: ChatSource =
    input.source || (detectedFormat === 'telegram_json' ? 'telegram' : 'whatsapp');
  const effectiveGroup = (inferredGroup || 'Railway Mutual Group').slice(0, 120);

  const posts: ParsedCommunityPost[] = [];
  const ambiguousCandidates: AmbiguousCandidate[] = [];
  const seenHashes = new Set<string>();
  const seenDedupKeys = new Set<string>();
  let noiseSkipped = 0;
  let datedBeforeCutoff = 0;
  let duplicatesRemoved = 0;

  const pushAmbiguous = (
    idx: number,
    text: string,
    sender: string | undefined,
    postedAt: Date | undefined,
    reason: 'unparsed' | 'low_confidence'
  ) => {
    if (!collectAmbiguous || ambiguousCandidates.length >= maxAmbiguous) return;
    if (text.length < 18 || NOISE_PATTERNS.some((re) => re.test(text))) return;
    if (!POTENTIAL_TRANSFER_CANDIDATE_RE.test(text)) return;
    ambiguousCandidates.push({
      idx,
      text: text.slice(0, 1400),
      sender,
      postedAt: (postedAt || new Date()).toISOString(),
      reason,
    });
  };

  for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
    const chunk = chunks[chunkIdx];
    if (posts.length >= maxPosts) break;
    if (hasSinceFilter && chunk.postedAt && chunk.postedAt.getTime() < sinceMs) {
      datedBeforeCutoff++;
      continue;
    }

    const originalText = chunk.text.trim();
    if (originalText.length < 18) {
      noiseSkipped++;
      continue;
    }
    if (NOISE_PATTERNS.some((re) => re.test(originalText))) {
      noiseSkipped++;
      continue;
    }

    const hasDevanagari = /[\u0900-\u097F]/.test(originalText);
    const normalizedText = normalizeUnicodeText(originalText);
    const text = transliterateHindiRailwayTerms(normalizedText);

    if (!TRANSFER_SIGNAL_RE.test(text)) {
      noiseSkipped++;
      pushAmbiguous(chunkIdx, originalText, chunk.sender, chunk.postedAt, 'unparsed');
      continue;
    }

    const allLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const { currentPart, wantedPart } = splitCurrentAndWanted(text);
    const currentLines = currentPart.split('\n').map((l) => l.trim()).filter(Boolean);

    // Explicit labeled location fields strictly from CURRENT part (above Wanted)
    const labeledZoneVal = extractLabeledField(currentLines, /^zone\s*[:=\-–]+\s*(.+)$/i);
    const labeledDivVal = extractLabeledField(currentLines, /^(?:division|div|unit|hq)\s*[:=\-–]+\s*(.+)$/i);
    const labeledStnVal = extractLabeledField(currentLines, /^(?:station|stn|lobby|depot|office)\s*[:=\-–]+\s*(.+)$/i);

    const currentLocs = extractLocationsFromSegment(currentPart, false);
    const wantedLocs = extractLocationsFromSegment(wantedPart, true);

    // Zone override priority: explicit Zone line > explicit Division line zone tag > inferred from currentPart
    const explicitZoneFromLine =
      (labeledZoneVal ? resolveZoneFromText(labeledZoneVal) : null) ||
      (labeledDivVal ? resolveZoneFromText(labeledDivVal) : null);

    let zone = '';
    if (explicitZoneFromLine) {
      zone = explicitZoneFromLine.zone;
    } else if (currentLocs.zones[0]) {
      zone = currentLocs.zones[0];
    } else if (labeledZoneVal && labeledZoneVal.length >= 2 && labeledZoneVal.length <= 45) {
      zone = labeledZoneVal;
    }

    // Division priority: explicit labeled Division (cleaned of "(SER)" / "(WR)") -> disambiguated canonical division
    let division = 'Unspecified';
    if (labeledDivVal) {
      const divNoZoneTag = labeledDivVal.replace(/\([^)]*\)/g, '').replace(/\b(?:nr|nwr|ncr|ner|nfr|wr|wcr|cr|er|ecr|ecor|sr|scr|scor|ser|secr|swr|mrk)\b/gi, '').trim();
      const matchedInDivLine = extractLocationsFromSegment(labeledDivVal, false).divisions[0];
      if (/hq\b/i.test(divNoZoneTag)) {
        // Keep exact HQ label like "Kolkata HQ"
        division = cleanLabelValue(divNoZoneTag).slice(0, 60);
      } else if (matchedInDivLine) {
        division = zone ? disambiguateDivisionForZone(matchedInDivLine, zone) : matchedInDivLine;
      } else if (divNoZoneTag.length >= 2) {
        division = cleanLabelValue(divNoZoneTag).slice(0, 60);
      }
    } else if (currentLocs.divisions[0]) {
      division = zone ? disambiguateDivisionForZone(currentLocs.divisions[0], zone) : currentLocs.divisions[0];
    }

    // Station priority: explicit labeled Station (e.g. "चर्चगेट HQ" -> "Churchgate HQ") > station code
    let station = 'Unspecified';
    if (labeledStnVal) {
      station = cleanLabelValue(labeledStnVal).slice(0, 60) || 'Unspecified';
    } else if (currentLocs.stations[0]) {
      station = currentLocs.stations[0];
    }

    // If no wanted zone extracted from wantedPart, check if currentPart had 2+ zones and text mentions "to"
    if (wantedLocs.zones.length === 0 && !wantedPart && currentLocs.zones.length >= 2 && /\b(?:to|want|need|chahiye|->|→)\b/i.test(text)) {
      wantedLocs.zones.push(...currentLocs.zones.slice(1));
    }

    // Short-circuit if ZERO railway zone/division/station found anywhere
    if (!zone && wantedLocs.zones.length === 0 && wantedLocs.divisions.length === 0) {
      noiseSkipped++;
      pushAmbiguous(chunkIdx, originalText, chunk.sender, chunk.postedAt, 'unparsed');
      continue;
    }

    // Labeled Post & Department extraction (NEVER throw away unrecognized Post!)
    const labeledPostRaw = extractLabeledField(allLines, /^(?:post|designation|cadre)\s*[:=\-–]+\s*(.+)$/i);
    const cleanedLabeledPost = cleanPostLabel(labeledPostRaw);
    const postRes =
      (cleanedLabeledPost ? resolvePostAndDepartment(cleanedLabeledPost) : null) ||
      resolvePostAndDepartment(text);

    const labeledDeptRaw = extractLabeledField(allLines, /^(?:department|dept)\s*[:=\-–]+\s*(.+)$/i);
    const rawDeptCandidate = labeledDeptRaw || postRes?.department || 'Operating (Traffic)';
    const normDept = normalizeDepartment(rawDeptCandidate);
    const department =
      normDept && normDept !== 'Unspecified'
        ? normDept.slice(0, 60)
        : rawDeptCandidate.slice(0, 60) || 'Operating (Traffic)';

    const post = postRes?.post || cleanedLabeledPost || 'Unspecified';
    const gpRes = extractGradePay(text, postRes?.defaultGradePay);
    const catRes = extractCategory(text);
    const contactMobile = extractMobile(text);
    const hrmsId = extractHrmsId(text);
    const senderName = extractSenderName(allLines, chunk.sender, post, division);

    // Calculate honest confidence score
    let confidence = 10;
    const warnings: string[] = [];
    if (zone) confidence += 25;
    else warnings.push('Current zone missing — please verify');
    if (wantedLocs.zones.length > 0 || wantedLocs.divisions.length > 0) confidence += 25;
    else warnings.push('Wanted zone missing — please edit');
    if (postRes || cleanedLabeledPost) confidence += 15;
    else warnings.push('Post/designation inferred');
    if (gpRes.found) confidence += 15;
    else warnings.push('Grade Pay defaulted');
    if (contactMobile) confidence += 10;
    else warnings.push('No 10-digit mobile found');

    const finalZone = zone || 'None';
    const rawSnippet = originalText.slice(0, 1950);

    const hash = computeContentHash({
      contactMobile,
      senderName,
      zone: finalZone,
      department,
      gradePay: gpRes.gradePay,
      wantedZones: wantedLocs.zones,
      rawMessage: rawSnippet,
    });

    const dedupKey = computeDedupKey({
      hrmsId,
      contactMobile,
      senderName,
      zone: finalZone,
      division,
      department,
      gradePay: gpRes.gradePay,
      wantedZones: wantedLocs.zones,
      wantedDivisions: wantedLocs.divisions,
    });

    if (seenHashes.has(hash) || seenDedupKeys.has(dedupKey)) {
      duplicatesRemoved++;
      continue;
    }
    seenHashes.add(hash);
    seenDedupKeys.add(dedupKey);

    const finalConfidence = Math.min(100, confidence);
    const needsAiRefinement =
      post === 'Unspecified' ||
      division === 'Unspecified' ||
      finalZone === 'None' ||
      wantedLocs.zones.length === 0 ||
      hasDevanagari ||
      finalConfidence < 75;

    if (needsAiRefinement) {
      pushAmbiguous(chunkIdx, originalText, chunk.sender, chunk.postedAt, 'low_confidence');
    }

    posts.push({
      contentHash: hash,
      dedupKey,
      source: effectiveSource,
      sourceGroup: effectiveGroup,
      senderName,
      contactMobile,
      hrmsId,
      zone: finalZone,
      division,
      station,
      department,
      post,
      gradePay: gpRes.gradePay,
      category: catRes.category,
      wantedZones: wantedLocs.zones.slice(0, 18),
      wantedDivisions: wantedLocs.divisions.slice(0, 30),
      wantedStations: wantedLocs.stations.slice(0, 30),
      rawMessage: rawSnippet,
      confidence: finalConfidence,
      postedAt: (chunk.postedAt || new Date()).toISOString(),
      warnings,
    });
  }

  return {
    posts,
    ...(collectAmbiguous ? { ambiguousCandidates } : {}),
    stats: {
      detectedFormat,
      totalScanned: chunks.length,
      validFound: posts.length,
      noiseSkipped,
      datedBeforeCutoff,
      duplicatesRemoved,
      durationMs: Date.now() - startedAt,
    },
  };
}
