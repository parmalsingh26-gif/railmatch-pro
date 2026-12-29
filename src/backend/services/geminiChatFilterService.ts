import { GoogleGenAI } from '@google/genai';
import {
  DIVISION_TO_ZONE,
  ZONE_ALIASES,
  findZoneByDivision,
  normalizeDepartment,
  resolvePostAndDepartment,
  sanitizeEmployeeDisplayName,
  type SocialCategory,
} from '../../data/railwayMasterData';
import { ENV } from '../config/env';
import {
  computeContentHash,
  computeDedupKey,
  type AmbiguousCandidate,
  type ChatSource,
  type ParsedCommunityPost,
} from './chatParserService';

export interface GeminiFilterResult {
  rescuedPosts: ParsedCommunityPost[];
  confirmedNoiseIndices: number[];
  batchesProcessed: number;
  aiError?: string;
}

const GEMINI_FILTER_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'] as const;

const VALID_CATEGORIES = new Set<SocialCategory>(['UR', 'OBC', 'SC', 'ST', 'EWS']);
const VALID_GPS = new Set(['1800', '1900', '2000', '2400', '2800', '4200', '4600', '4800', '5400']);

function normalizeZoneName(raw?: string, fallbackDiv?: string): string {
  const s = String(raw || '').trim();
  if (s) {
    const low = s.toLowerCase();
    if (ZONE_ALIASES[low]) return ZONE_ALIASES[low];
    // Partial match against known zone names
    for (const [alias, fullName] of Object.entries(ZONE_ALIASES)) {
      if (alias.length >= 3 && (low === fullName.toLowerCase() || low.includes(fullName.toLowerCase()))) {
        return fullName;
      }
    }
  }
  if (fallbackDiv) {
    const divInfo = findZoneByDivision(fallbackDiv) || DIVISION_TO_ZONE[fallbackDiv.toLowerCase()];
    if (divInfo?.zone) return divInfo.zone;
  }
  return s || 'None';
}

function normalizeDivisionName(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s || s.toLowerCase() === 'unspecified' || s.toLowerCase() === 'n/a') return 'Unspecified';
  const info = findZoneByDivision(s) || DIVISION_TO_ZONE[s.toLowerCase()];
  return info?.division || s.slice(0, 60);
}

function extractMobileStrict(raw?: string, fallbackText?: string): string | undefined {
  const cleaned = String(raw || '').replace(/\D/g, '').slice(-10);
  if (/^[6-9]\d{9}$/.test(cleaned)) return cleaned;
  if (fallbackText) {
    const m = fallbackText.match(/(?<!\d)(?:\+91[\s-]?|0)?([6-9]\d{9})(?!\d)/);
    if (m) return m[1];
  }
  return undefined;
}

function parseJsonObjectSafe(rawText: string): { transfers?: any[] } | null {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) return { transfers: parsed };
    if (parsed && typeof parsed === 'object') return parsed;
    return null;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function normalizeGeminiTransferItem(
  item: any,
  candidate: AmbiguousCandidate,
  source: ChatSource,
  sourceGroup: string
): ParsedCommunityPost | null {
  if (!item || typeof item !== 'object') return null;

  const rawDiv = normalizeDivisionName(item.division);
  const zone = normalizeZoneName(item.zone, rawDiv !== 'Unspecified' ? rawDiv : undefined);

  const wantedDivisions: string[] = Array.isArray(item.wantedDivisions)
    ? Array.from(
        new Set(
          item.wantedDivisions
            .map((d: any) => normalizeDivisionName(String(d || '')))
            .filter((d: string) => d && d !== 'Unspecified')
        )
      )
    : [];

  const wantedZoneSet = new Set<string>();
  if (Array.isArray(item.wantedZones)) {
    for (const wz of item.wantedZones) {
      const nz = normalizeZoneName(String(wz || ''));
      if (nz && nz !== 'None' && nz !== 'Unspecified') wantedZoneSet.add(nz);
    }
  }
  for (const wd of wantedDivisions) {
    const info = findZoneByDivision(wd) || DIVISION_TO_ZONE[wd.toLowerCase()];
    if (info?.zone) wantedZoneSet.add(info.zone);
  }
  const wantedZones = Array.from(wantedZoneSet);

  // Must have at least a current zone OR a wanted zone to be a valid transfer post
  if ((zone === 'None' || zone === 'Unspecified') && wantedZones.length === 0) return null;

  const postResolved = resolvePostAndDepartment(`${String(item.post || '')} ${candidate.text}`);
  const department = normalizeDepartment(
    String(item.department || postResolved?.department || 'Operating (Traffic)')
  );
  const post = String(item.post || postResolved?.post || 'Unspecified').trim().slice(0, 80) || 'Unspecified';

  const rawGp = String(item.gradePay || postResolved?.defaultGradePay || '1800').replace(/\D/g, '');
  const gradePay = VALID_GPS.has(rawGp) ? rawGp : postResolved?.defaultGradePay || '1800';

  const catRaw = String(item.category || 'UR').toUpperCase().trim() as SocialCategory;
  const category: SocialCategory = VALID_CATEGORIES.has(catRaw) ? catRaw : 'UR';

  const contactMobile = extractMobileStrict(item.contactMobile, candidate.text);
  const rawHrms = String(item.hrmsId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const hrmsId = rawHrms.length >= 5 ? rawHrms : undefined;

  const station = String(item.station || 'Unspecified').trim().toUpperCase().slice(0, 60) || 'UNSPECIFIED';
  const normalizedStation = station === 'UNSPECIFIED' ? 'Unspecified' : station;
  const wantedStations: string[] = Array.isArray(item.wantedStations)
    ? Array.from(
        new Set(
          item.wantedStations
            .map((s: any) => String(s || '').trim().toUpperCase().slice(0, 40))
            .filter(Boolean)
        )
      )
    : [];

  const senderName = sanitizeEmployeeDisplayName(
    String(item.senderName || candidate.sender || '').trim().slice(0, 60),
    post,
    rawDiv
  );
  const rawMessage = candidate.text.slice(0, 1950);

  const contentHash = computeContentHash({
    contactMobile,
    senderName,
    zone,
    department,
    gradePay,
    wantedZones,
    rawMessage,
  });

  const dedupKey = computeDedupKey({
    hrmsId,
    contactMobile,
    senderName,
    zone,
    division: rawDiv,
    department,
    gradePay,
    wantedZones,
    wantedDivisions,
  });

  const dt = candidate.postedAt ? new Date(candidate.postedAt) : new Date();
  const postedAt = Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();

  return {
    contentHash,
    dedupKey,
    source,
    sourceGroup,
    senderName,
    contactMobile,
    hrmsId,
    zone,
    division: rawDiv,
    station: normalizedStation,
    department,
    post,
    gradePay,
    category,
    wantedZones: wantedZones.slice(0, 18),
    wantedDivisions: wantedDivisions.slice(0, 30),
    wantedStations: wantedStations.slice(0, 30),
    rawMessage,
    confidence: zone !== 'None' && zone !== 'Unspecified' && wantedZones.length > 0 ? 86 : 72,
    postedAt,
    warnings: [],
  };
}

function buildGeminiBatchPrompt(batch: AmbiguousCandidate[]): string {
  const formatted = batch.map((c) => ({
    idx: c.idx,
    sender: c.sender || '',
    text: c.text.slice(0, 750),
  }));

  return `You are a precision data extractor for Indian Railways Mutual Transfer group chats (WhatsApp/Telegram, Hindi/Hinglish/English, years 2020 to present).

TASK:
1. STRICTLY FILTER OUT non-transfer messages: greetings (Good Morning/Night, Diwali/Holi), jokes, coaching/job ads, exam/RRB news, YouTube links, politics, mutual fund spam, polls, media captions, general chat.
2. EXTRACT ONLY genuine Indian Railways employee mutual transfer requests (even if written casually in Hinglish like "bhai mera bhavnagar se jaipur jana hai alp 1900 mob 98...").
3. Return ONLY a JSON object with this exact shape (no markdown fences):
{
  "transfers": [
    {
      "idx": number,
      "senderName": string,
      "contactMobile": string,
      "hrmsId": string,
      "zone": string,
      "division": string,
      "station": string,
      "department": string,
      "post": string,
      "gradePay": "1800"|"1900"|"2000"|"2400"|"2800"|"4200"|"4600"|"4800"|"5400",
      "category": "UR"|"OBC"|"SC"|"ST"|"EWS",
      "wantedZones": string[],
      "wantedDivisions": string[],
      "wantedStations": string[]
    }
  ]
}
Use full Indian Railways zone names (e.g., "North Western Railway", "Western Railway", "Northern Railway", "West Central Railway", "Central Railway", "Eastern Railway", "East Central Railway", "Southern Railway", "South Central Railway", "South Eastern Railway", "South East Central Railway", "South Western Railway", "North Central Railway", "North Eastern Railway", "Northeast Frontier Railway", "East Coast Railway", "Konkan Railway", "Metro Railway Kolkata").
Leave unknown string fields as "" and unknown arrays as []. Keep every genuine transfer request from any year (2020+).

Messages:
${JSON.stringify(formatted)}`;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Gemini batch timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runGeminiTransferFilter(params: {
  candidates: AmbiguousCandidate[];
  source: ChatSource;
  sourceGroup: string;
  maxBatches?: number;
  batchSize?: number;
  apiKey?: string;
  customGenerate?: (prompt: string) => Promise<string>;
}): Promise<GeminiFilterResult> {
  const apiKey = params.apiKey ?? ENV.GEMINI_API_KEY;
  if ((!apiKey && !params.customGenerate) || !Array.isArray(params.candidates) || params.candidates.length === 0) {
    return { rescuedPosts: [], confirmedNoiseIndices: [], batchesProcessed: 0 };
  }

  const batchSize = Math.max(10, Math.min(50, params.batchSize ?? 40));
  const maxBatches = Math.max(1, Math.min(10, params.maxBatches ?? 6));
  const batches: AmbiguousCandidate[][] = [];
  for (let i = 0; i < params.candidates.length && batches.length < maxBatches; i += batchSize) {
    batches.push(params.candidates.slice(i, i + batchSize));
  }

  const ai = params.customGenerate ? null : new GoogleGenAI({ apiKey: apiKey! });
  const callModel = async (prompt: string): Promise<string> => {
    if (params.customGenerate) return params.customGenerate(prompt);
    let lastErr: any;
    for (const model of GEMINI_FILTER_MODELS) {
      try {
        const response = await withTimeout(
          ai!.models.generateContent({ model, contents: prompt }),
          25_000
        );
        return response.text || '';
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message || '');
        const isNotFound = msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('no longer available');
        if (!isNotFound) throw err;
      }
    }
    throw lastErr || new Error('No available Gemini model responded');
  };

  const rescuedPosts: ParsedCommunityPost[] = [];
  const confirmedNoiseIndices: number[] = [];
  let batchesProcessed = 0;
  let aiError: string | undefined;

  // Run batches with concurrency 2 for speed & quota safety
  for (let i = 0; i < batches.length; i += 2) {
    const slice = batches.slice(i, i + 2);
    const results = await Promise.all(
      slice.map(async (batch) => {
        try {
          const prompt = buildGeminiBatchPrompt(batch);
          const rawResp = await callModel(prompt);
          const parsed = parseJsonObjectSafe(rawResp);
          const transfers = Array.isArray(parsed?.transfers) ? parsed!.transfers : [];
          const byIdx = new Map(batch.map((c) => [c.idx, c]));
          const matchedIndices = new Set<number>();
          const foundPosts: ParsedCommunityPost[] = [];

          for (const item of transfers) {
            const idxNum = Number(item?.idx);
            const candidate = byIdx.get(idxNum);
            if (!candidate) continue;
            const normalized = normalizeGeminiTransferItem(item, candidate, params.source, params.sourceGroup);
            if (normalized) {
              matchedIndices.add(idxNum);
              foundPosts.push(normalized);
            }
          }

          const noise = batch.filter((c) => !matchedIndices.has(c.idx)).map((c) => c.idx);
          return { ok: true as const, foundPosts, noise };
        } catch (err: any) {
          return { ok: false as const, error: err?.message || 'Gemini request failed' };
        }
      })
    );

    for (const r of results) {
      if (r.ok) {
        batchesProcessed++;
        rescuedPosts.push(...r.foundPosts);
        confirmedNoiseIndices.push(...r.noise);
      } else if (!aiError) {
        aiError = r.error;
      }
    }
  }

  return {
    rescuedPosts,
    confirmedNoiseIndices,
    batchesProcessed,
    ...(aiError ? { aiError } : {}),
  };
}
