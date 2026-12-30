import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Bot,
  FileJson,
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  FileUp,
  Trash2,
  Sparkles,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  Calendar,
  History,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useUser } from '../context/UserContext';
import {
  PAY_LEVELS,
  RAILWAY_DEPARTMENTS,
  RAILWAY_ZONES,
  SOCIAL_CATEGORIES,
} from '../data/railwayMasterData';

interface ParsedRow {
  contentHash: string;
  dedupKey?: string;
  source: 'whatsapp' | 'telegram' | 'facebook' | 'manual';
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
  category: string;
  wantedZones: string[];
  wantedDivisions: string[];
  wantedStations: string[];
  rawMessage: string;
  confidence: number;
  postedAt: string;
  warnings?: string[];
  selected?: boolean;
  isExisting?: boolean;
}

interface ImportCheckpoint {
  sourceGroup: string;
  source: string;
  count: number;
  lastPostedAt: string;
  lastImportedAt: string;
}

const MAX_FILE_BYTES = 250 * 1024 * 1024; // 250 MB
const LARGE_TEXT_THRESHOLD = 500 * 1024; // >500 KB stored in ref, not textarea state
const TG_CHUNK_SIZE = 1500; // messages per server request
const WA_CHUNK_BYTES = 1_500_000; // ~1.5 MB per server request
const PREVIEW_PAGE_SIZE = 50;

const WA_HEADER_START_RE = /^(?:\[)?\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4},?[\s\u00a0\u202f]+\d{1,2}:\d{2}/;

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

function splitTextIntoSafeChunks(text: string, maxChars: number): string[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const chunks: string[] = [];
  let buf: string[] = [];
  let bufLen = 0;

  for (const line of lines) {
    // Prefer splitting at WhatsApp message boundary or blank line once buffer passes ~85% of target
    const isBoundary = WA_HEADER_START_RE.test(line) || line.trim() === '';
    if (bufLen >= maxChars * 0.85 && isBoundary && buf.length > 0) {
      chunks.push(buf.join('\n'));
      buf = [];
      bufLen = 0;
    } else if (bufLen + line.length > maxChars && buf.length > 0) {
      chunks.push(buf.join('\n'));
      buf = [];
      bufLen = 0;
    }
    buf.push(line);
    bufLen += line.length + 1;
  }
  if (buf.length > 0) chunks.push(buf.join('\n'));
  return chunks;
}

type DateRangeOption = 'since2020' | 'all' | '365d' | '180d' | '90d';

function computeSinceIso(range: DateRangeOption): string | undefined {
  if (range === 'all') return undefined;
  if (range === 'since2020') return '2020-01-01T00:00:00.000Z';
  const days = range === '90d' ? 90 : range === '180d' ? 180 : 365;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

export default function BulkChatImporter({ onImported }: { onImported?: () => void }) {
  const { user } = useUser();
  const [rawText, setRawText] = useState('');
  const [loadedFileMeta, setLoadedFileMeta] = useState<{ name: string; sizeBytes: number; storedInRef: boolean } | null>(null);
  const largeFileContentRef = useRef<string | null>(null);

  const [source, setSource] = useState<'whatsapp' | 'telegram' | 'facebook'>('whatsapp');
  const [sourceGroup, setSourceGroup] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeOption>('since2020');
  const [customSinceIso, setCustomSinceIso] = useState<string | null>(null);
  const [refreshExisting, setRefreshExisting] = useState(false);
  const [checkpoints, setCheckpoints] = useState<ImportCheckpoint[]>([]);
  const [useAI, setUseAI] = useState(true);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

  const [parsedRows, setParsedRows] = useState<ParsedRow[] | null>(null);
  const [parseStats, setParseStats] = useState<any>(null);
  const [aiNote, setAiNote] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Preview table pagination & filter state
  const [previewFilter, setPreviewFilter] = useState<'new' | 'all' | 'existing' | 'high'>('all');
  const [previewPage, setPreviewPage] = useState(1);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadCheckpoints = () => {
    if (user?.role !== 'admin') return;
    apiFetch('/api/admin/import-checkpoints').then(({ ok, data }) => {
      if (ok && Array.isArray(data?.checkpoints)) {
        setCheckpoints(data.checkpoints);
      }
    });
  };

  useEffect(() => {
    loadCheckpoints();
  }, [user]);

  const clearLoadedContent = () => {
    largeFileContentRef.current = null;
    setLoadedFileMeta(null);
    setRawText('');
    setParsedRows(null);
    setParseStats(null);
    setAiNote('');
    setError('');
    setPreviewPage(1);
    setPreviewFilter('all');
  };

  const readFileContent = (file: File) => {
    setError('');
    setSuccess('');
    setParsedRows(null);
    setParseStats(null);

    if (file.size > MAX_FILE_BYTES) {
      setError('File size exceeds 250 MB limit. Please export a smaller date range (e.g. last 6–12 months).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const isLarge = content.length > LARGE_TEXT_THRESHOLD;

      if (isLarge) {
        largeFileContentRef.current = content;
        setRawText(''); // Keep textarea empty so React/browser never freezes on 40MB strings
      } else {
        largeFileContentRef.current = null;
        setRawText(content);
      }

      setLoadedFileMeta({ name: file.name, sizeBytes: file.size, storedInRef: isLarge });

      if (file.name.toLowerCase().endsWith('.json')) {
        setSource('telegram');
      } else if (file.name.toLowerCase().endsWith('.txt')) {
        setSource('whatsapp');
      }
      if (!sourceGroup) {
        const cleanName = file.name
          .replace(/\.(txt|json)$/i, '')
          .replace(/^WhatsApp Chat with\s*/i, '')
          .trim();
        if (cleanName) setSourceGroup(cleanName.slice(0, 80));
      }
    };
    reader.onerror = () => setError('Could not read the selected file.');
    reader.readAsText(file, 'utf-8');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readFileContent(file);
  };

  const handleProcess = async () => {
    const content = largeFileContentRef.current ?? rawText;
    if (!content.trim()) {
      setError('Please upload a WhatsApp (.txt) / Telegram (result.json) export file or paste chat messages first.');
      return;
    }

    setIsProcessing(true);
    setError('');
    setSuccess('');
    setParsedRows(null);
    setParseStats(null);
    setAiNote('');
    setPreviewPage(1);
    setPreviewFilter('all');

    const sinceIso = customSinceIso || computeSinceIso(dateRange);
    const sinceMs = sinceIso ? new Date(sinceIso).getTime() : 0;

    try {
      const trimmedStart = content.trimStart();
      const isLikelyJson = trimmedStart.startsWith('{') || trimmedStart.startsWith('[');
      const seenHashes = new Set<string>();
      const seenDedupKeys = new Set<string>();
      const allRows: ParsedRow[] = [];
      let totalScanned = 0;
      let noiseSkipped = 0;
      let datedBeforeCutoff = 0;
      let duplicatesRemoved = 0;
      let aiRescuedCount = 0;
      let aiBatchesProcessed = 0;
      let detectedFormat = isLikelyJson ? 'telegram_json' : 'auto';
      let aiEnhancedAny = false;
      let aiAvailable = true;
      let aiWarningMsg = '';

      if (isLikelyJson) {
        setProgressLabel('Reading Telegram JSON structure in browser...');
        let parsedJson: any = null;
        try {
          parsedJson = JSON.parse(content);
        } catch {
          parsedJson = null;
        }

        const rawMessages: any[] | null = Array.isArray(parsedJson)
          ? parsedJson
          : Array.isArray(parsedJson?.messages)
            ? parsedJson.messages
            : null;

        if (!rawMessages) {
          setError('Invalid Telegram JSON export. Expected an object with a "messages" array (result.json).');
          return;
        }

        const effectiveGroup =
          sourceGroup.trim() ||
          (!Array.isArray(parsedJson) && typeof parsedJson?.name === 'string' ? parsedJson.name.trim() : '') ||
          'Telegram Mutual Group';
        if (!sourceGroup.trim() && effectiveGroup !== 'Telegram Mutual Group') {
          setSourceGroup(effectiveGroup.slice(0, 80));
        }

        // Pre-filter client-side (only keep non-empty text messages matching date range)
        const filteredMessages: Array<{ text: string; sender?: string; postedAt?: string }> = [];
        for (const msg of rawMessages) {
          totalScanned++;
          if (!msg || typeof msg !== 'object') {
            noiseSkipped++;
            continue;
          }
          if (msg.type && msg.type !== 'message') {
            noiseSkipped++;
            continue;
          }
          if (sinceMs > 0 && msg.date) {
            const dt = new Date(msg.date).getTime();
            if (!Number.isNaN(dt) && dt < sinceMs) {
              datedBeforeCutoff++;
              continue;
            }
          }
          const flat = flattenTelegramText(msg.text).trim();
          if (flat.length < 20) {
            noiseSkipped++;
            continue;
          }
          filteredMessages.push({
            text: flat.slice(0, 4000),
            sender: typeof msg.from === 'string' ? msg.from.trim().slice(0, 100) : undefined,
            postedAt: typeof msg.date === 'string' ? msg.date : undefined,
          });
        }

        // Free giant JSON reference immediately
        parsedJson = null;

        if (filteredMessages.length === 0) {
          setParsedRows([]);
          setParseStats({
            detectedFormat: 'telegram_json',
            totalScanned,
            validFound: 0,
            noiseSkipped,
            duplicatesRemoved: 0,
          });
          return;
        }

        const effectiveTgChunk = useAI ? 1000 : TG_CHUNK_SIZE;
        const totalChunks = Math.ceil(filteredMessages.length / effectiveTgChunk);
        setProgress({ current: 0, total: totalChunks });

        for (let i = 0; i < filteredMessages.length; i += effectiveTgChunk) {
          const chunkIdx = Math.floor(i / effectiveTgChunk) + 1;
          const chunk = filteredMessages.slice(i, i + effectiveTgChunk);
          setProgressLabel(
            useAI
              ? `Scanning chunk ${chunkIdx} / ${totalChunks} with Gemini AI filter — ${allRows.length} unique post(s) found...`
              : `Scanning chunk ${chunkIdx} / ${totalChunks} — ${allRows.length} unique transfer post(s) found...`
          );

          const { ok, data } = await apiFetch('/api/community/parse', {
            method: 'POST',
            timeoutMs: 90_000,
            body: JSON.stringify({
              messages: chunk,
              format: 'telegram_json',
              source,
              sourceGroup: effectiveGroup,
              sinceDate: sinceIso,
              useAI,
            }),
          });

          if (!ok) {
            setError(data?.message || `Failed to parse chunk ${chunkIdx}.`);
            return;
          }

          if (data?.stats) {
            noiseSkipped += Number(data.stats.noiseSkipped) || 0;
            datedBeforeCutoff += Number(data.stats.datedBeforeCutoff) || 0;
            duplicatesRemoved += Number(data.stats.duplicatesRemoved) || 0;
            aiRescuedCount += Number(data.stats.aiRescuedCount) || 0;
            aiBatchesProcessed += Number(data.stats.aiBatchesProcessed) || 0;
          }
          if (data?.aiEnhanced) aiEnhancedAny = true;
          if (data?.aiAvailable === false) aiAvailable = false;
          if (data?.aiWarning && !aiWarningMsg) aiWarningMsg = String(data.aiWarning);
          for (const p of Array.isArray(data?.posts) ? data.posts : []) {
            if (seenHashes.has(p.contentHash) || (p.dedupKey && seenDedupKeys.has(p.dedupKey))) {
              duplicatesRemoved++;
              continue;
            }
            seenHashes.add(p.contentHash);
            if (p.dedupKey) seenDedupKeys.add(p.dedupKey);
            const normalizedZone = !p.zone || p.zone === 'Unspecified' ? 'None' : p.zone;
            allRows.push({
              ...p,
              zone: normalizedZone,
              selected: true,
            });
          }
          setProgress({ current: chunkIdx, total: totalChunks });
        }
      } else {
        // WhatsApp .txt / raw Facebook text — chunk safely at ~1.5 MB boundaries
        const textChunks =
          content.length > WA_CHUNK_BYTES ? splitTextIntoSafeChunks(content, WA_CHUNK_BYTES) : [content];
        setProgress({ current: 0, total: textChunks.length });

        for (let i = 0; i < textChunks.length; i++) {
          const chunkIdx = i + 1;
          setProgressLabel(
            textChunks.length > 1
              ? `Scanning chunk ${chunkIdx} / ${textChunks.length} — ${allRows.length} post(s) found...`
              : 'Extracting transfer posts...'
          );

          const { ok, data } = await apiFetch('/api/community/parse', {
            method: 'POST',
            timeoutMs: 90_000,
            body: JSON.stringify({
              rawText: textChunks[i],
              format: 'auto',
              source,
              sourceGroup: sourceGroup.trim() || undefined,
              sinceDate: sinceIso,
              useAI,
            }),
          });

          if (!ok) {
            setError(data?.message || `Failed to parse chunk ${chunkIdx}.`);
            return;
          }

          if (data?.stats) {
            detectedFormat = data.stats.detectedFormat || detectedFormat;
            totalScanned += Number(data.stats.totalScanned) || 0;
            noiseSkipped += Number(data.stats.noiseSkipped) || 0;
            datedBeforeCutoff += Number(data.stats.datedBeforeCutoff) || 0;
            duplicatesRemoved += Number(data.stats.duplicatesRemoved) || 0;
            aiRescuedCount += Number(data.stats.aiRescuedCount) || 0;
            aiBatchesProcessed += Number(data.stats.aiBatchesProcessed) || 0;
          }
          if (data?.aiEnhanced) aiEnhancedAny = true;
          if (data?.aiAvailable === false) aiAvailable = false;
          if (data?.aiWarning && !aiWarningMsg) aiWarningMsg = String(data.aiWarning);

          for (const p of Array.isArray(data?.posts) ? data.posts : []) {
            if (seenHashes.has(p.contentHash) || (p.dedupKey && seenDedupKeys.has(p.dedupKey))) {
              duplicatesRemoved++;
              continue;
            }
            seenHashes.add(p.contentHash);
            if (p.dedupKey) seenDedupKeys.add(p.dedupKey);
            const normalizedZone = !p.zone || p.zone === 'Unspecified' ? 'None' : p.zone;
            allRows.push({
              ...p,
              zone: normalizedZone,
              selected: true,
            });
          }
          setProgress({ current: chunkIdx, total: textChunks.length });
        }
      }

      // Cross-check against existing database records so ONLY genuinely NEW entries are auto-selected
      let alreadyInDb = 0;
      if (allRows.length > 0) {
        setProgressLabel('Checking which entries already exist in database...');
        const checkHashes = new Set<string>();
        const checkDedupKeys = new Set<string>();
        const CHECK_BATCH = 2000;
        for (let i = 0; i < allRows.length; i += CHECK_BATCH) {
          const slice = allRows.slice(i, i + CHECK_BATCH);
          const { ok, data } = await apiFetch('/api/community/check-existing', {
            method: 'POST',
            timeoutMs: 30_000,
            body: JSON.stringify({
              contentHashes: slice.map((r) => r.contentHash),
              dedupKeys: slice.map((r) => r.dedupKey).filter(Boolean),
            }),
          });
          if (ok && data) {
            for (const h of data.existingHashes || []) checkHashes.add(h);
            for (const k of data.existingDedupKeys || []) checkDedupKeys.add(k);
          }
        }
        for (const r of allRows) {
          const exists = checkHashes.has(r.contentHash) || (Boolean(r.dedupKey) && checkDedupKeys.has(r.dedupKey!));
          r.isExisting = exists;
          if (exists) {
            alreadyInDb++;
            r.selected = false; // Auto-deselect already-imported entries!
          }
        }
      }

      setParsedRows(allRows);
      setPreviewFilter(alreadyInDb > 0 ? 'new' : 'all');
      setParseStats({
        detectedFormat,
        totalScanned,
        validFound: allRows.length,
        newFound: allRows.length - alreadyInDb,
        alreadyInDb,
        noiseSkipped,
        datedBeforeCutoff,
        duplicatesRemoved,
        aiRescuedCount,
        aiBatchesProcessed,
      });

      if (aiEnhancedAny) {
        setAiNote(
          `Gemini AI filter ran ${aiBatchesProcessed} batch(es): rescued/upgraded ${aiRescuedCount.toLocaleString()} Hinglish/unstructured transfer post(s) and filtered non-transfer noise.`
        );
      } else if (useAI && !aiAvailable) {
        setAiNote('GEMINI_API_KEY is not set on server — used instant built-in Indian Railways parser instead.');
      } else if (useAI && aiWarningMsg) {
        setAiNote(`Gemini AI note (${aiWarningMsg}) — deterministic parser kept all structured transfer posts safely.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Unexpected error while scanning file.');
    } finally {
      setIsProcessing(false);
      setProgress(null);
      setProgressLabel('');
    }
  };

  const updateRowByHash = (hash: string, patch: Partial<ParsedRow>) => {
    setParsedRows((prev) => (prev ? prev.map((r) => (r.contentHash === hash ? { ...r, ...patch } : r)) : null));
  };

  const removeRowByHash = (hash: string) => {
    setParsedRows((prev) => (prev ? prev.filter((r) => r.contentHash !== hash) : null));
  };

  const toggleAll = (checked: boolean) => {
    setParsedRows((prev) => (prev ? prev.map((r) => ({ ...r, selected: checked })) : null));
  };

  const filteredPreviewRows = useMemo(() => {
    if (!parsedRows) return [];
    if (previewFilter === 'new') return parsedRows.filter((r) => !r.isExisting);
    if (previewFilter === 'existing') return parsedRows.filter((r) => r.isExisting);
    if (previewFilter === 'high') return parsedRows.filter((r) => r.confidence >= 75);
    return parsedRows;
  }, [parsedRows, previewFilter]);

  const totalPreviewPages = Math.max(1, Math.ceil(filteredPreviewRows.length / PREVIEW_PAGE_SIZE));
  const safePreviewPage = Math.min(previewPage, totalPreviewPages);
  const pageRows = filteredPreviewRows.slice(
    (safePreviewPage - 1) * PREVIEW_PAGE_SIZE,
    safePreviewPage * PREVIEW_PAGE_SIZE
  );

  const handleBulkImport = async () => {
    if (!parsedRows) return;
    const selected = parsedRows
      .filter((r) => r.selected)
      .map(({ selected: _sel, warnings: _w, isExisting: _ex, ...rest }) => ({
        ...rest,
        zone: !rest.zone || rest.zone === 'Unspecified' ? 'None' : rest.zone,
        wantedZones: Array.isArray(rest.wantedZones) ? rest.wantedZones.slice(0, 18) : [],
        wantedDivisions: Array.isArray(rest.wantedDivisions) ? rest.wantedDivisions.slice(0, 30) : [],
        wantedStations: Array.isArray(rest.wantedStations) ? rest.wantedStations.slice(0, 30) : [],
      }));

    if (selected.length === 0) {
      setError('Select at least one row before importing.');
      return;
    }

    setIsProcessing(true);
    setError('');
    setSuccess('');
    setProgress({ current: 0, total: selected.length });

    let totalInserted = 0;
    let totalDupes = 0;
    let totalRefreshed = 0;
    let failedBatches = 0;
    let firstError = '';
    const failedRowHashes = new Set<string>();
    const CHUNK = user?.role === 'admin' ? 500 : 50;
    const totalBatches = Math.ceil(selected.length / CHUNK);

    try {
      for (let i = 0; i < selected.length; i += CHUNK) {
        const batchNum = Math.floor(i / CHUNK) + 1;
        const chunk = selected.slice(i, i + CHUNK);
        setProgressLabel(
          `Importing batch ${batchNum} / ${totalBatches} — ${totalInserted.toLocaleString()} inserted, ${totalDupes.toLocaleString()} dupes skipped...`
        );

        let res = { ok: false, status: 0, data: null as any };
        for (let attempt = 0; attempt < 3; attempt++) {
          res = await apiFetch('/api/community/import', {
            method: 'POST',
            timeoutMs: 90_000,
            body: JSON.stringify({ posts: chunk, refreshExisting }),
          });
          if (res.ok) break;
          const retryable = res.status === 0 || res.status === 429 || res.status >= 500;
          if (!retryable || attempt === 2) break;
          setProgressLabel(
            `Batch ${batchNum} busy (HTTP ${res.status || 'timeout'}) — retrying (${attempt + 1}/2)...`
          );
          await new Promise((r) => setTimeout(r, (attempt + 1) * 1500));
        }

        if (!res.ok) {
          const msg = res.data?.message || `HTTP ${res.status || 'network error'}`;
          if (!firstError) firstError = `Batch ${batchNum} (rows ${i + 1}–${i + chunk.length}): ${msg}`;
          if (res.status === 401 || res.status === 403) {
            setError(`Import stopped due to auth error: ${msg}`);
            for (let k = i; k < selected.length; k++) {
              failedRowHashes.add(selected[k].contentHash);
            }
            failedBatches++;
            break;
          }
          failedBatches++;
          for (const row of chunk) failedRowHashes.add(row.contentHash);
          setProgress({ current: Math.min(selected.length, i + chunk.length), total: selected.length });
          continue;
        }

        totalInserted += Number(res.data?.inserted) || 0;
        totalDupes += Number(res.data?.duplicatesSkipped) || 0;
        totalRefreshed += Number(res.data?.refreshed) || 0;
        setProgress({ current: Math.min(selected.length, i + chunk.length), total: selected.length });
      }

      if (failedBatches === 0) {
        setSuccess(
          `Done! Imported ${totalInserted.toLocaleString()} new post(s) into searchable database (${totalDupes.toLocaleString()} existing/duplicate(s) skipped${totalRefreshed > 0 ? `, ${totalRefreshed.toLocaleString()} refreshed` : ''}).`
        );
        clearLoadedContent();
        setCustomSinceIso(null);
        loadCheckpoints();
        onImported?.();
      } else {
        setSuccess(
          totalInserted > 0 || totalDupes > 0
            ? `Imported ${totalInserted.toLocaleString()} new post(s) (${totalDupes.toLocaleString()} dupes skipped).`
            : ''
        );
        setError(
          `${failedBatches} batch(es) failed (${failedRowHashes.size.toLocaleString()} row(s) kept below to retry). First error: ${firstError}`
        );
        setParsedRows((prev) =>
          prev ? prev.filter((r) => failedRowHashes.has(r.contentHash)).map((r) => ({ ...r, selected: true })) : null
        );
        setPreviewPage(1);
        loadCheckpoints();
        onImported?.();
      }
    } finally {
      setIsProcessing(false);
      setProgress(null);
      setProgressLabel('');
    }
  };

  const selectedCount = parsedRows?.filter((r) => r.selected).length || 0;
  const newCount = parsedRows?.filter((r) => !r.isExisting).length || 0;
  const existingCount = parsedRows?.filter((r) => r.isExisting).length || 0;
  const readyCount = parsedRows?.filter((r) => !r.isExisting).length || 0;
  const highConfCount = parsedRows?.filter((r) => r.confidence >= 75).length || 0;
  const sizeLabel = loadedFileMeta
    ? loadedFileMeta.sizeBytes >= 1024 * 1024
      ? `${(loadedFileMeta.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(loadedFileMeta.sizeBytes / 1024))} KB`
    : '';

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="w-11 h-11 bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center shrink-0">
          <Bot size={24} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">Smart WhatsApp / Telegram / Facebook Importer</h2>
          <p className="text-slate-500 text-xs">
            Supports <strong>large exports up to 250 MB</strong> (40 MB+ Telegram <code>result.json</code> &amp; WhatsApp <code>.txt</code>) via automatic browser chunking — 100% offline, zero API key needed!
          </p>
        </div>
      </div>

      {/* Previous Group Import Checkpoints */}
      {checkpoints.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span className="flex items-center gap-1.5"><History size={13} /> Previous Group Imports (Incremental Sync)</span>
            {customSinceIso && (
              <button
                type="button"
                onClick={() => setCustomSinceIso(null)}
                className="text-rose-600 hover:underline normal-case cursor-pointer"
              >
                Clear date cutoff
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {checkpoints.slice(0, 6).map((cp) => {
              const dt = cp.lastPostedAt ? new Date(cp.lastPostedAt) : null;
              const dtLabel = dt && !Number.isNaN(dt.getTime()) ? dt.toLocaleDateString('en-IN') : 'N/A';
              const isSelectedCutoff = customSinceIso && cp.lastPostedAt === customSinceIso;
              return (
                <button
                  key={cp.sourceGroup}
                  type="button"
                  onClick={() => {
                    setSourceGroup(cp.sourceGroup);
                    if (cp.source === 'telegram' || cp.source === 'whatsapp' || cp.source === 'facebook') {
                      setSource(cp.source);
                    }
                    if (cp.lastPostedAt) setCustomSinceIso(cp.lastPostedAt);
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-left text-[11px] transition-colors cursor-pointer ${
                    isSelectedCutoff
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="font-bold truncate max-w-[200px]">{cp.sourceGroup}</div>
                  <div className={isSelectedCutoff ? 'text-emerald-100' : 'text-slate-500'}>
                    {cp.count.toLocaleString()} saved • Only new since {dtLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Source, Group Name & Date Range */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Source Platform</label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as any)}
            className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold outline-none"
          >
            <option value="whatsapp">WhatsApp Group</option>
            <option value="telegram">Telegram Group</option>
            <option value="facebook">Facebook Group</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Group Name (optional label)</label>
          <input
            value={sourceGroup}
            onChange={(e) => setSourceGroup(e.target.value)}
            placeholder="e.g. All India ALP Mutual Transfer Group"
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
            <Calendar size={11} /> Date Filter
          </label>
          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value as DateRangeOption);
              setCustomSinceIso(null);
            }}
            className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold outline-none"
          >
            <option value="since2020">Since 2020 (2020+ Recommended)</option>
            <option value="all">All Messages (No Date Limit)</option>
            <option value="365d">Last 1 Year</option>
            <option value="180d">Last 6 Months</option>
            <option value="90d">Last 3 Months</option>
          </select>
        </div>
      </div>

      {/* File Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-colors ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
            : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 bg-slate-50/50 dark:bg-slate-800/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.json,text/plain,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) readFileContent(f);
            e.target.value = '';
          }}
        />
        <FileUp className="mx-auto text-indigo-500 mb-2" size={26} />
        <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
          {loadedFileMeta
            ? `Loaded: ${loadedFileMeta.name} (${sizeLabel})`
            : 'Upload WhatsApp (.txt) or Telegram (result.json) export'}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          Click or drag &amp; drop up to <strong>250 MB</strong> — large files are chunked automatically without freezing
        </div>
      </div>

      {/* Large File Banner OR Paste Textarea */}
      {loadedFileMeta?.storedInRef ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl text-xs text-indigo-900 dark:text-indigo-200">
          <span>
            <strong>Large file ready in memory:</strong> {loadedFileMeta.name} ({sizeLabel}). Text preview is hidden to keep your browser super fast. Default filter captures all genuine transfer posts <strong>since Jan 2020</strong> while skipping duplicates automatically.
          </span>
          <button
            type="button"
            onClick={clearLoadedContent}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 rounded-lg font-bold text-indigo-700 dark:text-indigo-300 shrink-0"
          >
            Clear File
          </button>
        </div>
      ) : (
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={`OR paste raw WhatsApp / Telegram / Facebook posts here, e.g.:\n\n12/05/2026, 10:15 am - Ramesh: ALP GP 1900 OBC\nCurrent: WCR Kota\nWanted: NWR Jaipur / Ajmer\nMob: 9876543210`}
          className="w-full h-36 px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl outline-none font-mono text-xs focus:ring-2 focus:ring-indigo-400"
        />
      )}

      {/* Progress Bar */}
      {progress && (
        <div className="space-y-1.5 p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl">
          <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
            <span>{progressLabel || 'Processing...'}</span>
            <span>{Math.round((progress.current / Math.max(1, progress.total)) * 100)}%</span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-200"
              style={{ width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-3 bg-rose-50 text-rose-700 rounded-xl border border-rose-200 text-xs font-semibold">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-start gap-2 p-3 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200 text-xs font-semibold">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> <span>{success}</span>
        </div>
      )}
      {aiNote && (
        <div className="flex items-center gap-2 p-2.5 bg-indigo-50 text-indigo-700 rounded-xl border border-indigo-100 text-xs font-medium">
          <Sparkles size={14} /> {aiNote}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} />
          Smart Gemini AI Filter — catches Hinglish/unstructured transfer posts &amp; removes non-transfer noise (works on Telegram JSON &amp; WhatsApp TXT)
        </label>
        <div className="flex gap-2">
          {(rawText || loadedFileMeta) && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={clearLoadedContent}
              className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 disabled:opacity-50"
            >
              Clear
            </button>
          )}
          <button
            onClick={handleProcess}
            disabled={isProcessing}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm disabled:opacity-50"
          >
            <FileJson size={16} /> {isProcessing ? 'Scanning...' : 'Extract Transfer Posts'}
          </button>
        </div>
      </div>

      {/* Parse Summary */}
      {parseStats && (
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center border-t border-slate-100 dark:border-slate-800 pt-4">
          <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl">
            <div className="text-lg font-black text-slate-800 dark:text-white">{Number(parseStats.totalScanned).toLocaleString()}</div>
            <div className="text-[10px] font-bold text-slate-500 uppercase">Scanned</div>
          </div>
          <div className="bg-emerald-50 dark:bg-emerald-950/40 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800">
            <div className="text-lg font-black text-emerald-700 dark:text-emerald-400">{Number(parseStats.newFound ?? parseStats.validFound).toLocaleString()}</div>
            <div className="text-[10px] font-bold text-emerald-600 uppercase">New to Add</div>
          </div>
          <div className="bg-indigo-50 dark:bg-indigo-950/40 p-3 rounded-xl border border-indigo-200 dark:border-indigo-800">
            <div className="text-lg font-black text-indigo-700 dark:text-indigo-400">{Number(parseStats.aiRescuedCount || 0).toLocaleString()}</div>
            <div className="text-[10px] font-bold text-indigo-600 uppercase">AI Rescued</div>
          </div>
          <div className="bg-slate-100 dark:bg-slate-800/80 p-3 rounded-xl">
            <div className="text-lg font-black text-slate-600 dark:text-slate-300">{Number(parseStats.alreadyInDb || 0).toLocaleString()}</div>
            <div className="text-[10px] font-bold text-slate-500 uppercase">Already in DB</div>
          </div>
          <div className="bg-amber-50 dark:bg-amber-950/40 p-3 rounded-xl">
            <div className="text-lg font-black text-amber-700 dark:text-amber-400">{Number(parseStats.noiseSkipped).toLocaleString()}</div>
            <div className="text-[10px] font-bold text-amber-600 uppercase">
              Noise{parseStats.datedBeforeCutoff ? ` (+${Number(parseStats.datedBeforeCutoff).toLocaleString()} pre-cutoff)` : ''}
            </div>
          </div>
          <div className="bg-blue-50 dark:bg-blue-950/40 p-3 rounded-xl">
            <div className="text-lg font-black text-blue-700 dark:text-blue-400">{Number(parseStats.duplicatesRemoved).toLocaleString()}</div>
            <div className="text-[10px] font-bold text-blue-600 uppercase">Dupes in File</div>
          </div>
        </div>
      )}

      {/* Paginated Editable Preview Table */}
      {parsedRows && parsedRows.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50 dark:bg-indigo-950/40 p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-900">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => toggleAll(selectedCount < readyCount)}
                className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-200 cursor-pointer"
              >
                {selectedCount >= readyCount && readyCount > 0 ? <CheckSquare size={15} /> : <Square size={15} />}
                {selectedCount.toLocaleString()} New Selected
              </button>
              <div className="flex gap-1">
                {([
                  ['new', `New Only (${newCount})`],
                  ['all', `All (${parsedRows.length})`],
                  ['existing', `Already in DB (${existingCount})`],
                  ['high', `≥75% (${highConfCount})`],
                ] as const).map(([fKey, label]) => (
                  <button
                    key={fKey}
                    onClick={() => {
                      setPreviewFilter(fKey);
                      setPreviewPage(1);
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                      previewFilter === fKey
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={refreshExisting}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRefreshExisting(checked);
                    if (checked) {
                      setParsedRows((prev) => (prev ? prev.map((r) => ({ ...r, selected: true })) : null));
                    } else {
                      setParsedRows((prev) =>
                        prev ? prev.map((r) => ({ ...r, selected: !r.isExisting })) : null
                      );
                    }
                  }}
                />
                Re-import &amp; fix existing posts (update wrong post/zone/station/wanted in DB)
              </label>
            </div>
            <button
              onClick={handleBulkImport}
              disabled={isProcessing || selectedCount === 0}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs disabled:opacity-50 cursor-pointer"
            >
              <UploadCloud size={15} /> {refreshExisting ? `Import & Update (${selectedCount.toLocaleString()})` : `Import New (${selectedCount.toLocaleString()})`}
            </button>
          </div>

          <div className="overflow-x-auto max-h-96 border border-slate-200 dark:border-slate-700 rounded-2xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 sticky top-0 z-10 text-[10px] uppercase font-black text-slate-500">
                <tr>
                  <th className="p-2.5 w-8" />
                  <th className="p-2.5">Sender &amp; Mobile</th>
                  <th className="p-2.5">Current Zone</th>
                  <th className="p-2.5">Division &amp; Station</th>
                  <th className="p-2.5">Wanted (Div / Zone / Stn)</th>
                  <th className="p-2.5">Post / Dept / GP / Cat</th>
                  <th className="p-2.5">Score</th>
                  <th className="p-2.5 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pageRows.map((row) => {
                  const isKnownZone =
                    row.zone === 'None' ||
                    row.zone === 'Unspecified' ||
                    RAILWAY_ZONES.some((z) => z.name === row.zone);
                  const isKnownDept = (RAILWAY_DEPARTMENTS as readonly string[]).includes(row.department);
                  return (
                  <tr key={row.contentHash} className={!row.selected ? 'opacity-50 bg-slate-50/50 dark:bg-slate-900' : ''}>
                    <td className="p-2.5 align-top">
                      <input
                        type="checkbox"
                        checked={Boolean(row.selected)}
                        onChange={(e) => updateRowByHash(row.contentHash, { selected: e.target.checked })}
                      />
                    </td>
                    <td className="p-2.5 align-top min-w-[140px]">
                      <input
                        value={row.senderName}
                        onChange={(e) => updateRowByHash(row.contentHash, { senderName: e.target.value })}
                        className="w-full bg-transparent font-bold text-slate-800 dark:text-white border-b border-transparent focus:border-indigo-400 outline-none"
                      />
                      <input
                        value={row.contactMobile || ''}
                        placeholder="No mobile"
                        onChange={(e) =>
                          updateRowByHash(row.contentHash, { contactMobile: e.target.value.replace(/\D/g, '').slice(0, 10) })
                        }
                        className="w-full bg-transparent text-[11px] text-slate-500 font-mono border-b border-transparent focus:border-indigo-400 outline-none mt-0.5"
                      />
                    </td>
                    <td className="p-2.5 align-top min-w-[160px]">
                      <select
                        value={row.zone === 'Unspecified' ? 'None' : row.zone}
                        onChange={(e) => updateRowByHash(row.contentHash, { zone: e.target.value })}
                        className={`w-full px-2 py-1 rounded-lg border text-[11px] font-semibold bg-white dark:bg-slate-800 ${
                          !row.zone || row.zone === 'None' || row.zone === 'Unspecified'
                            ? 'border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <option value="None">None</option>
                        {!isKnownZone && row.zone && (
                          <option value={row.zone}>{row.zone} (Custom)</option>
                        )}
                        {RAILWAY_ZONES.map((z) => (
                          <option key={z.code} value={z.name}>
                            {z.name} ({z.code})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2.5 align-top min-w-[130px] space-y-1">
                      <input
                        value={row.division}
                        placeholder="Division"
                        onChange={(e) => updateRowByHash(row.contentHash, { division: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold"
                      />
                      <input
                        value={row.station}
                        placeholder="Station / HQ"
                        onChange={(e) => updateRowByHash(row.contentHash, { station: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300"
                      />
                    </td>
                    <td className="p-2.5 align-top min-w-[170px] space-y-1">
                      {(row.wantedDivisions || []).length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {row.wantedDivisions.slice(0, 6).map((wd) => (
                            <span key={wd} className="bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold text-[10px]">
                              {wd}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1">
                        {(row.wantedZones || []).length > 0 ? (
                          row.wantedZones.map((wz) => (
                            <span key={wz} className="bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 px-1.5 py-0.5 rounded font-bold text-[10px]">
                              {RAILWAY_ZONES.find((z) => z.name === wz)?.code || wz}
                            </span>
                          ))
                        ) : (row.wantedDivisions || []).length === 0 ? (
                          <span className="text-amber-600 text-[10px] font-semibold">None found</span>
                        ) : null}
                      </div>
                      {(row.wantedStations || []).length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {row.wantedStations.slice(0, 4).map((ws) => (
                            <span key={ws} className="bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 px-1.5 py-0.5 rounded font-mono text-[9.5px]">
                              {ws}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5 align-top min-w-[190px] space-y-1">
                      <input
                        value={row.post}
                        placeholder="Post / Designation"
                        onChange={(e) => updateRowByHash(row.contentHash, { post: e.target.value })}
                        className="w-full px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800 text-[10.5px] font-bold text-slate-800 dark:text-white"
                      />
                      <select
                        value={row.department}
                        onChange={(e) => updateRowByHash(row.contentHash, { department: e.target.value })}
                        className="w-full px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px]"
                      >
                        {!isKnownDept && row.department && (
                          <option value={row.department}>{row.department}</option>
                        )}
                        {RAILWAY_DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-1">
                        <select
                          value={row.gradePay}
                          onChange={(e) => updateRowByHash(row.contentHash, { gradePay: e.target.value })}
                          className="flex-1 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px]"
                        >
                          {PAY_LEVELS.map((p) => (
                            <option key={p.gradePay} value={p.gradePay}>
                              GP {p.gradePay}
                            </option>
                          ))}
                        </select>
                        <select
                          value={row.category}
                          onChange={(e) => updateRowByHash(row.contentHash, { category: e.target.value })}
                          className="w-16 px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px]"
                        >
                          {SOCIAL_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="p-2.5 align-top">
                      <span
                        className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                          row.confidence >= 80
                            ? 'bg-emerald-100 text-emerald-700'
                            : row.confidence >= 55
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {row.confidence}%
                      </span>
                      {row.postedAt && (
                        <div className="text-[10px] font-mono text-slate-500 mt-1 whitespace-nowrap">
                          {new Date(row.postedAt).toLocaleDateString('en-IN')}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5 align-top">
                      <button
                        onClick={() => removeRowByHash(row.contentHash)}
                        className="text-slate-400 hover:text-rose-500 p-1"
                        title="Remove row"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPreviewPages > 1 && (
            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                disabled={safePreviewPage <= 1}
                onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <span className="text-xs font-bold text-slate-500">
                Page {safePreviewPage} of {totalPreviewPages} ({filteredPreviewRows.length.toLocaleString()} rows)
              </span>
              <button
                disabled={safePreviewPage >= totalPreviewPages}
                onClick={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold disabled:opacity-40"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {parsedRows && parsedRows.length === 0 && (
        <div className="p-6 text-center bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800 font-semibold">
          No mutual transfer posts could be identified in this text/date range. Try setting Date Filter to &quot;All Messages&quot; or verify messages mention zones/divisions/stations or posts (like ALP, SM, Trackman, GP 1900).
        </div>
      )}
    </div>
  );
}
