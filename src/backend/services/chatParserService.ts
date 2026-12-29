import crypto from 'node:crypto';
import {
  DIVISION_TO_ZONE,
  MAJOR_STATION_MAP,
  PAY_LEVEL_TO_GP,
  ZONE_ALIASES,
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
  /\b(?:mutual|transfer|trf|mt|want|wanted|need|required|chahiye|chahye|exchange|swap|gp|grade\s*pay|level|l-?[1-9]|group\s*d|hrms|alp|loco\s*pilot|station\s*master|asm|trackman|track\s*maintainer|pointsman|guard|train\s*manager|tc|tte|cctc|je|sse|tech|technician|clerk|os|jaa|esm|tcm|rpf|division|div|zone|nr|nwr|ncr|ner|nfr|wr|wcr|cr|er|ecr|ecor|sr|scr|scor|ser|secr|swr|mrk)\b/i;

// Broader candidate signal for Gemini AI smart filtering (captures Hinglish / unstructured transfer posts)
const POTENTIAL_TRANSFER_CANDIDATE_RE =
  /(?:(?<!\d)(?:\+91[\s-]?|0)?[6-9]\d{9}(?!\d)|\b(?:mutual|transfer|trf|mt|jana|aana|chahiye|chahye|swap|exchange|posting|posted|working|want(?:ed)?|need(?:ed)?|required|division|div|zone|station|stn|railway|rly|hrms|alp|loco|sm|asm|guard|trackman|pointsman|tech|je|sse|clerk|cctc|tte|tc|gp|level|group\s*d)\b|->|→|=>)/i;

// Android WhatsApp: supports "/", "-", "." separators, YYYY-MM-DD, and narrow no-break spaces (\u202f, \u00a0) before am/pm
const WA_ANDROID_RE =
  /^(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)[\s\u00a0\u202f]*[-–][\s\u00a0\u202f]*([^:]{1,80}):\s*([\s\S]*)$/i;
// Android WhatsApp system line (no colon sender)
const WA_ANDROID_SYS_RE =
  /^(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)[\s\u00a0\u202f]*[-–][\s\u00a0\u202f]+/i;
// iOS WhatsApp: "[12/05/2025, 10:30:15 AM] Ramesh Kumar: ..."
const WA_IOS_RE =
  /^\[(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)\][\s\u00a0\u202f]*([^:]{1,80}):\s*([\s\S]*)$/i;
const WA_IOS_SYS_RE =
  /^\[(\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}),?[\s\u00a0\u202f]+(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u00a0\u202f]*[ap]\.?m\.?)?)\][\s\u00a0\u202f]+/i;

// Precompiled combined alternation regexes (longest-first) — O(1) scan instead of looping 100+ regexes per message
const escapeAlias = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SORTED_ZONE_KEYS = Object.keys(ZONE_ALIASES)
  .filter((k) => k.length >= 2)
  .sort((a, b) => b.length - a.length);

const COMBINED_ZONE_RE = new RegExp(
  `(?<![a-z0-9])(?:${SORTED_ZONE_KEYS.map(escapeAlias).join('|')})(?![a-z0-9])`,
  'gi'
);

// Avoid ambiguous 2-letter/short division keys in free-form text unless matched cleanly
const AMBIGUOUS_SHORT_DIVISIONS = new Set(['r', 'bb', 'sa', 'sr', 'sc', 'dr', 'st', 'et']);
const SORTED_DIVISION_KEYS = Object.keys(DIVISION_TO_ZONE)
  .filter((k) => k.length >= 3 && !AMBIGUOUS_SHORT_DIVISIONS.has(k))
  .sort((a, b) => b.length - a.length);

const COMBINED_DIVISION_RE = new RegExp(
  `(?<![a-z0-9])(?:${SORTED_DIVISION_KEYS.map(escapeAlias).join('|')})(?![a-z0-9])`,
  'gi'
);

const AMBIGUOUS_STATION_WORDS = new Set(['THE', 'AND']);
const SR_POST_PREFIX_RE = /^sr\.?\s*(?:clerk|guard|cc|cctc|tech|alp|lp|sm|je|sse|section|commercial|ticket|dm|os|accounts)\b/i;

function parseDateFlexible(datePart: string, timePart?: string): Date {
  const parts = datePart.split(/[\/\-.]/).map((n) => parseInt(n, 10));
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    let d: number;
    let m: number;
    let y: number;
    // Support YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
    if (parts[0] >= 1900) {
      [y, m, d] = parts;
    } else {
      [d, m, y] = parts;
      if (y < 100) y += 2000;
      // Handle MM/DD/YYYY if second number > 12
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

function splitRawPosts(rawText: string): RawMessageChunk[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/[\u200e\u200f\ufeff]/g, '').trim();
  if (!normalized) return [];

  // Split by explicit dividers, blank lines, or numbered post prefixes
  const blocks = normalized
    .split(/\n\s*(?:[-=_*]{3,}\s*\n|\n+)|(?=\n\s*(?:post\s*#?\d+[:.)]|\d+[.)]\s+(?:name|current|present|from|post|zone|alp|sm|trackman)))/i)
    .map((b) => b.trim())
    .filter(Boolean);

  // If a single block has multiple one-liner arrow posts (e.g. "1. WCR to NWR ALP ..."), split line-by-line
  const finalChunks: RawMessageChunk[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const arrowLineCount = lines.filter((l) => /(?:->|→|=>|\bto\b)/i.test(l) && TRANSFER_SIGNAL_RE.test(l) && l.length >= 20).length;
    if (lines.length >= 2 && arrowLineCount >= 2 && !/^\s*(?:name|current|present|from|want|post|zone|div|gp|grade|mob|cat)/im.test(block)) {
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

function extractLocationsFromSegment(segment: string): ExtractedLocations {
  const zones: string[] = [];
  const divisions: string[] = [];
  const stations: string[] = [];
  const addUnique = (arr: string[], val: string) => {
    if (val && !arr.includes(val)) arr.push(val);
  };

  if (!segment) return { zones, divisions, stations };

  // Strip common non-location noise words that collide with aliases (e.g. "central" in "central government")
  const cleaned = segment
    .replace(/\b(?:central\s+govt|central\s+government|eastern\s+time|western\s+style|northern\s+india|southern\s+india)\b/gi, ' ')
    .replace(/\b(?:general|gen)\b/gi, ' ');

  // 1. Explicit divisions (auto-infer parent zone!) — single combined regex scan
  for (const m of cleaned.matchAll(COMBINED_DIVISION_RE)) {
    const info = DIVISION_TO_ZONE[m[0].toLowerCase()];
    if (info) {
      addUnique(divisions, info.division);
      addUnique(zones, info.zone);
    }
  }

  // 2. Explicit station codes — O(1) lookup over uppercase tokens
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
        addUnique(divisions, st.division);
        addUnique(zones, st.zone);
      } else {
        // Avoid matching common English/Hindi words like "SC" (Scheduled Caste category!) unless accompanied by station/div clue
        if (token === 'SC' && !/\b(?:st(?:atio)?n|div|scr|secunderabad|from|to|want)\b/i.test(cleaned)) continue;
        if (token === 'ST' && !/\b(?:st(?:atio)?n|div|wr|surat|from|to|want)\b/i.test(cleaned)) continue;
        if (['JP', 'JU', 'MB', 'ET', 'DR'].includes(token) || /\b(?:st(?:atio)?n|code|jn)\b/i.test(cleaned)) {
          addUnique(stations, token);
          addUnique(divisions, st.division);
          addUnique(zones, st.zone);
        }
      }
    }
  }

  // 3. Explicit zone names & codes — single combined regex scan
  for (const m of cleaned.matchAll(COMBINED_ZONE_RE)) {
    const key = m[0].toLowerCase();
    // Skip bare "sr" if it looks like "Sr. Clerk" / "Sr. Guard" / "Sr CC"
    if (key === 'sr' && SR_POST_PREFIX_RE.test(cleaned.slice(m.index ?? 0, (m.index ?? 0) + 32))) {
      continue;
    }
    const zoneName = ZONE_ALIASES[key];
    if (zoneName) {
      addUnique(zones, zoneName);
    }
  }

  return { zones, divisions, stations };
}

const ARROW_SEP_RE = /(?:->|→|=>|↔|<->)/;
const INLINE_WANT_SEP_RE = /\b(?:want(?:ed)?|need(?:ed)?|required|chahiye|chahye|looking\s+for|to\s+go(?:\s+to)?)\b/i;
const INLINE_TO_SEP_RE = /\s+\bto\b\s+/i;

function splitCurrentAndWanted(text: string): { currentPart: string; wantedPart: string } {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const currentLines: string[] = [];
  const wantedLines: string[] = [];

  const wantedLabelRe =
    /(?:^|\b)(?:wanted|want(?:s|\s+to\s+(?:go|transfer|come))?|required|need(?:ed)?|chahiye|chahye|looking\s+for|desired|preference|pref|dest(?:ination)?|target|to\s+go|home\s*(?:zone|div|division|town)?)\s*[:=\-–]?/i;
  const currentLabelRe =
    /(?:^|\b)(?:current(?:ly)?|present(?:ly)?|working\s*(?:at|in)?|posted\s*(?:at|in)?|posting|from|my\s+(?:zone|div|division|station|posting)|abhi|filhal)\s*[:=\-–]?/i;

  // First try line-by-line classification (works best for structured WhatsApp/Telegram templates)
  if (lines.length >= 2) {
    let mode: 'none' | 'current' | 'wanted' = 'none';
    let foundWanted = false;
    let foundCurrent = false;

    for (const line of lines) {
      // Handle single line like "Current: Kota -> Wanted: Jaipur" linearly (no [\s\S]+? backtracking)
      if (wantedLabelRe.test(line) && currentLabelRe.test(line)) {
        const inlineSep = ARROW_SEP_RE.exec(line) || INLINE_WANT_SEP_RE.exec(line) || INLINE_TO_SEP_RE.exec(line);
        if (inlineSep && inlineSep.index > 0) {
          currentLines.push(line.slice(0, inlineSep.index));
          wantedLines.push(line.slice(inlineSep.index + inlineSep[0].length));
          foundCurrent = true;
          foundWanted = true;
          continue;
        }
      }

      if (/^\s*(?:want(?:ed)?|need(?:ed)?|required|chahiye|looking\s+for|desired|pref(?:erence)?|target|home\s*(?:zone|div|town)?|going\s+to|to\s*[:=\-–])/i.test(line)) {
        wantedLines.push(line);
        mode = 'wanted';
        foundWanted = true;
      } else if (/^\s*(?:current(?:ly)?|present(?:ly)?|working|posted|posting|from\s*[:=\-–]?|my\s+(?:zone|div|station|posting))/i.test(line)) {
        currentLines.push(line);
        mode = 'current';
        foundCurrent = true;
      } else if (mode === 'wanted') {
        wantedLines.push(line);
      } else if (mode === 'current') {
        currentLines.push(line);
      } else {
        currentLines.push(line);
      }
    }

    if (foundWanted) {
      return {
        currentPart: currentLines.join(' \n '),
        wantedPart: wantedLines.join(' \n '),
      };
    }
    if (foundCurrent && lines.some((l) => ARROW_SEP_RE.test(l))) {
      const flat = text.replace(/\n/g, ' ');
      const mArrowLine = ARROW_SEP_RE.exec(flat);
      if (mArrowLine) {
        return {
          currentPart: flat.slice(0, mArrowLine.index),
          wantedPart: flat.slice(mArrowLine.index + mArrowLine[0].length),
        };
      }
    }
  }

  // Fallback 1: explicit arrow "X -> Y" / "X → Y" / "X => Y" (O(N), zero backtracking)
  const mArrow = ARROW_SEP_RE.exec(text);
  if (mArrow && mArrow.index > 0) {
    return {
      currentPart: text.slice(0, mArrow.index),
      wantedPart: text.slice(mArrow.index + mArrow[0].length),
    };
  }

  // Fallback 2: inline "wanted / want / need / required / chahiye" (O(N), zero backtracking)
  const mWant = INLINE_WANT_SEP_RE.exec(text);
  if (mWant && mWant.index >= 0) {
    const afterWant = text.slice(mWant.index + mWant[0].length);
    // Handle phrases like "Mutual needed from Bhavnagar to Jaipur" or "Want transfer from Kota to Ajmer"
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

  // Fallback 3: inline "from X to Y" or "X to Y" (O(N), zero backtracking)
  const mTo = INLINE_TO_SEP_RE.exec(text);
  if (mTo && mTo.index > 0) {
    return {
      currentPart: text.slice(Math.max(0, mTo.index - 80), mTo.index),
      wantedPart: text.slice(mTo.index + mTo[0].length, mTo.index + mTo[0].length + 120),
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
  // Check labeled first to avoid colliding with station code "SC" / "ST"
  const labeled = text.match(/(?:cat(?:egory)?|caste|community|roster)[\s:.\-]*(ur|gen(?:eral)?|obc|sc|st|ews)\b/i);
  if (labeled) {
    const val = labeled[1].toUpperCase();
    if (val === 'GEN' || val === 'GENERAL') return { category: 'UR', found: true };
    return { category: val as SocialCategory, found: true };
  }
  if (/\b(?:OBC)\b/i.test(text)) return { category: 'OBC', found: true };
  if (/\b(?:EWS)\b/i.test(text)) return { category: 'EWS', found: true };
  if (/\b(?:UR|GENERAL)\b/i.test(text)) return { category: 'UR', found: true };
  // For SC/ST unanchored, require uppercase or slash combo like "SC/ST"
  if (/(?<![A-Za-z])SC(?![A-Za-z])/.test(text) && !/\b(?:SC\s+div|SCR|secunderabad)\b/i.test(text)) {
    return { category: 'SC', found: true };
  }
  if (/(?<![A-Za-z])ST(?![A-Za-z])/.test(text) && !/\b(?:ST\s+div|surat)\b/i.test(text)) {
    return { category: 'ST', found: true };
  }
  return { category: 'UR', found: false };
}

function extractGradePay(text: string, defaultGp?: string): { gradePay: string; found: boolean } {
  // Explicit GP pattern: "GP 4200", "GP-2800", "Grade Pay: 1900", "GP ₹1800"
  const gpMatch = text.match(/(?:grade\s*pay|g\.?p\.?)[\s:₹.\-]*(1800|1900|2000|2400|2800|4200|4600|4800|5400)\b/i);
  if (gpMatch) return { gradePay: gpMatch[1], found: true };

  // Bare 4-digit GP if accompanied by "basic"/"salary"/"pay" or standalone common GP
  const bareGp = text.match(/\b(1800|1900|2000|2400|2800|4200|4600|4800|5400)\s*(?:gp|grade\s*pay)?\b/i);
  if (bareGp && !/\b(?:18|19|20)\d{2}\s*(?:am|pm|hrs)\b/i.test(bareGp[0])) {
    // Reject obvious year values like 2000 when "year"/"2000 batch"
    const num = bareGp[1];
    if (num !== '2000' || /gp|pay|level|grade/i.test(text)) {
      return { gradePay: num, found: true };
    }
  }

  // Pay Level: "Level 6", "Level-2", "L-1", "L5", "Group D"
  const lvlMatch = text.match(/(?:pay\s*level|level|(?<![a-z])l[\s-]?)(10|[1-9])\b/i);
  if (lvlMatch && PAY_LEVEL_TO_GP[lvlMatch[1]]) {
    return { gradePay: PAY_LEVEL_TO_GP[lvlMatch[1]], found: true };
  }
  if (/\bgroup[\s-]?d\b/i.test(text)) {
    return { gradePay: '1800', found: true };
  }

  return { gradePay: defaultGp || '1800', found: false };
}

function extractSenderName(text: string, headerSender?: string, post?: string, division?: string): string {
  const labeled = text.match(/(?:^|\n)\s*name\s*[:=\-–]\s*([A-Za-z][A-Za-z .]{1,45})/i);
  if (labeled) {
    const cleaned = labeled[1].replace(/\s+(?:post|zone|div|mob|hrms|cat|gp).*$/i, '').trim();
    if (cleaned.length >= 2) return sanitizeEmployeeDisplayName(cleaned.slice(0, 60), post, division);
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

/**
 * Semantic fingerprint independent of wording, emojis, or timestamps.
 * Prevents duplicate entries when the same employee reposts their transfer request.
 */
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
      text: text.slice(0, 1200),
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
    const text = chunk.text.trim();
    if (text.length < 18) {
      noiseSkipped++;
      continue;
    }
    if (NOISE_PATTERNS.some((re) => re.test(text))) {
      noiseSkipped++;
      continue;
    }
    if (!TRANSFER_SIGNAL_RE.test(text)) {
      noiseSkipped++;
      pushAmbiguous(chunkIdx, text, chunk.sender, chunk.postedAt, 'unparsed');
      continue;
    }

    const { currentPart, wantedPart } = splitCurrentAndWanted(text);
    const currentLocs = extractLocationsFromSegment(currentPart);
    const wantedLocs = extractLocationsFromSegment(wantedPart);

    // If no wanted zone extracted from wantedPart, check if currentPart had 2+ zones and text mentions "to"
    if (wantedLocs.zones.length === 0 && currentLocs.zones.length >= 2 && /\b(?:to|want|need|chahiye|->|→)\b/i.test(text)) {
      wantedLocs.zones.push(...currentLocs.zones.slice(1));
      currentLocs.zones.splice(1);
    }

    // Short-circuit BEFORE post/GP/mobile extraction if no railway zone/division/station was found anywhere
    if (!currentLocs.zones[0] && wantedLocs.zones.length === 0) {
      noiseSkipped++;
      pushAmbiguous(chunkIdx, text, chunk.sender, chunk.postedAt, 'unparsed');
      continue;
    }

    // Extract post, department & grade pay
    const postRes = resolvePostAndDepartment(text);
    const deptLabelMatch = text.match(/(?:dept|department)[\s:.\-]*([A-Za-z &()]{3,35})/i);
    const department = normalizeDepartment(
      postRes?.department || (deptLabelMatch ? deptLabelMatch[1].trim() : 'Operating (Traffic)')
    );
    const post = postRes?.post || 'Unspecified';
    const gpRes = extractGradePay(text, postRes?.defaultGradePay);
    const catRes = extractCategory(text);
    const contactMobile = extractMobile(text);
    const hrmsId = extractHrmsId(text);
    const zone = currentLocs.zones[0] || '';
    const division = currentLocs.divisions[0] || 'Unspecified';
    const station = currentLocs.stations[0] || 'Unspecified';
    const senderName = extractSenderName(text, chunk.sender, post, division);

    // Calculate honest confidence score
    let confidence = 10;
    const warnings: string[] = [];
    if (zone) confidence += 25;
    else warnings.push('Current zone missing — please verify');
    if (wantedLocs.zones.length > 0) confidence += 25;
    else warnings.push('Wanted zone missing — please edit');
    if (postRes) confidence += 15;
    else warnings.push('Post/designation inferred');
    if (gpRes.found) confidence += 15;
    else warnings.push('Grade Pay defaulted');
    if (contactMobile) confidence += 10;
    else warnings.push('No 10-digit mobile found');

    const finalZone = zone || 'None';
    const rawSnippet = text.slice(0, 1950);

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
    if (finalConfidence < 65) {
      pushAmbiguous(chunkIdx, text, chunk.sender, chunk.postedAt, 'low_confidence');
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
