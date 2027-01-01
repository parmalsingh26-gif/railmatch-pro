import React, { useMemo, useRef } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Printer,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { cn } from '../../lib/cn';

interface ProfileLike {
  employeeName: string;
  basicPay: string;
  payLevel: string;
  designation: string;
  department: string;
  appointmentDate: string;
  pfNo: string;
  ticketNo: string;
  passNo: string;
  headquarter: string;
  monthYear: string;
  billUnit: string;
  billFormatPreference: 'GA31' | 'WR';
  manualDetails: string;
}

interface TARowLike {
  date: string;
  trainNo: string;
  departureTime: string;
  arrivalTime: string;
  from: string;
  to: string;
  absenceHours: number;
  taPercentage: string;
  amount: number;
  objectOfJourney: string;
}

interface ContRowLike {
  date: string;
  particulars: string;
  category?: string;
  receiptNo?: string;
  km?: string | number;
  rate?: string | number;
  amount: number;
}

export interface TAPreCalculateReviewCardProps {
  profile: ProfileLike;
  docs: File[];
  baseRate: number;
  generating: boolean;
  onEditStep: (step: number) => void;
  onLoadSample: () => void;
  onCalculate: () => void;
  onBuildManual: () => void;
}

export const TAPreCalculateReviewCard: React.FC<TAPreCalculateReviewCardProps> = ({
  profile,
  docs,
  baseRate,
  generating,
  onEditStep,
  onLoadSample,
  onCalculate,
  onBuildManual,
}) => {
  const diaryStats = useMemo(() => {
    const raw = String(profile.manualDetails || '').trim();
    if (!raw) return { hasText: false, lineCount: 0, dateCount: 0, charCount: 0, snippet: '' };
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const dateMatches = raw.match(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\b/g) || [];
    const uniqueDates = new Set(dateMatches.map((d) => d.replace(/-/g, '/')));
    return {
      hasText: true,
      lineCount: lines.length,
      dateCount: uniqueDates.size,
      charCount: raw.length,
      snippet: raw,
    };
  }, [profile.manualDetails]);

  const missingBasics = !profile.employeeName.trim() || !profile.headquarter.trim();

  return (
    <div className="space-y-4">
      {/* 3-Column Input Summary Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Profile & Format */}
        <div className="rounded-2xl bg-white dark:bg-[#0f1616] border border-[#0A2E2E]/12 dark:border-white/10 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#0A2E2E]/8 dark:border-white/10">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A2E2E] dark:text-teal-200">
              <UserCheck size={14} className="text-[#0D6B5E]" /> 1. Profile &amp; Format
            </span>
            <button
              type="button"
              onClick={() => onEditStep(1)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C85A26] hover:underline cursor-pointer"
            >
              <Edit3 size={11} /> Edit
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-x-2 gap-y-2 text-[11.5px]">
            <div className="col-span-2">
              <dt className="text-[10px] uppercase font-bold text-[#5C625F]">Employee Name</dt>
              <dd className={cn('font-bold truncate', !profile.employeeName.trim() ? 'text-amber-600' : 'text-[#0A2E2E] dark:text-white')}>
                {profile.employeeName.trim() || 'Not filled (optional)'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase font-bold text-[#5C625F]">HQ Station</dt>
              <dd className={cn('font-bold font-mono truncate', !profile.headquarter.trim() ? 'text-amber-600' : 'text-[#0A2E2E] dark:text-white')}>
                {profile.headquarter.trim() || 'Auto-detect'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase font-bold text-[#5C625F]">Bill Month</dt>
              <dd className="font-bold font-mono text-[#0A2E2E] dark:text-white">{profile.monthYear || '—'}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase font-bold text-[#5C625F]">Pay Level</dt>
              <dd className="font-bold text-[#0D6B5E] dark:text-teal-300">
                {profile.payLevel} (₹{baseRate}/d)
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase font-bold text-[#5C625F]">Format</dt>
              <dd className="font-bold font-mono text-[#0A2E2E] dark:text-white">
                {profile.billFormatPreference === 'WR' ? 'Western Rly' : 'G.A. 31'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] uppercase font-bold text-[#5C625F]">PF / Designation</dt>
              <dd className="text-[#33403E] dark:text-slate-300 truncate">
                {[profile.designation, profile.department, profile.pfNo ? `PF ${profile.pfNo}` : '']
                  .filter(Boolean)
                  .join(' • ') || 'Not specified'}
              </dd>
            </div>
          </dl>
          {missingBasics && (
            <div className="mt-auto flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[10.5px] text-amber-800 dark:text-amber-300">
              <AlertCircle size={12} className="shrink-0 mt-0.5" />
              <span>Adding Name &amp; HQ improves official header &amp; round-trip splitting.</span>
            </div>
          )}
        </div>

        {/* Card 2: Journey & Contingency Diary Preview */}
        <div className="rounded-2xl bg-white dark:bg-[#0f1616] border border-[#0A2E2E]/12 dark:border-white/10 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#0A2E2E]/8 dark:border-white/10">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A2E2E] dark:text-teal-200">
              <FileSpreadsheet size={14} className="text-[#C85A26]" /> 2. Journey Diary
            </span>
            <button
              type="button"
              onClick={() => onEditStep(2)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C85A26] hover:underline cursor-pointer"
            >
              <Edit3 size={11} /> Edit
            </button>
          </div>

          {diaryStats.hasText ? (
            <>
              <div className="flex flex-wrap gap-1.5 text-[10.5px] font-mono font-bold">
                <span className="px-2 py-0.5 rounded-full bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-200">
                  {diaryStats.lineCount} line{diaryStats.lineCount === 1 ? '' : 's'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FAEBE2] dark:bg-amber-950/60 text-[#9A3F16] dark:text-amber-300">
                  {diaryStats.dateCount} unique date{diaryStats.dateCount === 1 ? '' : 's'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                  {diaryStats.charCount} chars
                </span>
              </div>
              <div className="flex-1 max-h-36 overflow-y-auto rounded-xl bg-[#F7F2EA]/70 dark:bg-black/25 border border-[#0A2E2E]/8 p-2.5 text-[11px] leading-relaxed text-[#2C3634] dark:text-slate-300 whitespace-pre-line font-sans">
                {diaryStats.snippet}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-5 space-y-2.5">
              <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                No journey text entered yet. Add your tour diary or attach ticket PDFs/images.
              </p>
              <button
                type="button"
                onClick={onLoadSample}
                className="px-3 py-1.5 rounded-xl bg-[#E4F2ED] text-[#0A2E2E] text-[11px] font-bold cursor-pointer hover:bg-[#d3eae2]"
              >
                Load Sample Journey
              </button>
            </div>
          )}
        </div>

        {/* Card 3: Tickets & Receipts */}
        <div className="rounded-2xl bg-white dark:bg-[#0f1616] border border-[#0A2E2E]/12 dark:border-white/10 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#0A2E2E]/8 dark:border-white/10">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A2E2E] dark:text-teal-200">
              <Paperclip size={14} className="text-[#0D6B5E]" /> 3. Attachments
            </span>
            <button
              type="button"
              onClick={() => onEditStep(3)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C85A26] hover:underline cursor-pointer"
            >
              <Edit3 size={11} /> Add / Edit
            </button>
          </div>

          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-bold text-[#0A2E2E] dark:text-white">
              {docs.length} / 10 file(s) attached
            </span>
            {docs.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-bold">
                ZIP Vault Ready
              </span>
            )}
          </div>

          {docs.length > 0 ? (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {docs.map((f, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/5 text-[11px] font-medium truncate"
                >
                  <FileText size={12} className="text-[#0D6B5E] shrink-0" />
                  <span className="truncate">{f.name}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-center py-5">
              <p className="text-[11.5px] text-[#5C625F] dark:text-[#98A29E]">
                Optional — upload tickets, office orders, or auto/taxi receipts to read automatically &amp; bundle inside ZIP export.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Ready-to-Calculate Banner */}
      <div className="obsidian-vault rounded-2xl p-5 text-[#FBF8F3] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-bold uppercase tracking-wider text-emerald-300">
            <CheckCircle2 size={13} /> 7th CPC · RBE 35/2024 · DA ≥50% · ₹{baseRate}/day
          </div>
          <h3 className="font-display text-lg font-semibold">
            {diaryStats.hasText || docs.length > 0
              ? 'Everything looks ready — calculate your TA & Contingency bill!'
              : 'Add journey details in Step 2 or build rows manually below.'}
          </h3>
          <p className="text-xs text-teal-100/80">
            Automatically splits TA &amp; Contingency, checks 8 KM / Leave / Free Stay rules, flags duplicates, and prepares official G.A. 31 / WR Excel &amp; PDF.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={onCalculate}
            disabled={generating || (!diaryStats.hasText && docs.length === 0)}
            className="btn-shimmer inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shadow-lg"
          >
            {generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {generating ? 'Calculating…' : 'Calculate TA & Contingency'}
          </button>
          <button
            type="button"
            onClick={onBuildManual}
            className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold border border-white/15 cursor-pointer"
          >
            <Plus size={14} /> Build Manually
          </button>
        </div>
      </div>
    </div>
  );
};

export interface TAOfficialSheetPreviewProps {
  profile: ProfileLike;
  taRows: TARowLike[];
  contRows: ContRowLike[];
  taTotal: number;
  contTotal: number;
  grossTotal: number;
  totalDeductions: number;
  netPayable: number;
  recoveryAmount: number;
  taWords: string;
  contWords: string;
  netWords: string;
}

export const TAOfficialSheetPreview: React.FC<TAOfficialSheetPreviewProps> = ({
  profile,
  taRows,
  contRows,
  taTotal,
  contTotal,
  grossTotal,
  totalDeductions,
  netPayable,
  recoveryAmount,
  taWords,
  contWords,
  netWords,
}) => {
  const isWR = profile.billFormatPreference === 'WR';
  const sheetRef = useRef<HTMLDivElement>(null);

  const handlePrintSheet = () => {
    const node = sheetRef.current;
    if (!node) return;
    const clone = node.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.no-print').forEach((el) => el.remove());

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return;
    }

    const title = `TA_Bill_${profile.billFormatPreference}_${profile.employeeName || 'Preview'}`;
    doc.open();
    doc.write(`<!doctype html><html><head><title>${title}</title><style>
      @page { size: A4 landscape; margin: 10mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { font-family: Arial, Helvetica, sans-serif; color: #141414; margin: 0; padding: 0; font-size: 10.5px; line-height: 1.35; }
      table { border-collapse: collapse; width: 100%; margin-top: 4px; }
      th, td { border: 1px solid #94a3b8; padding: 4px 6px; vertical-align: top; }
      th { background: #0A2E2E; color: #fff; font-weight: 700; }
      .bg-\\[\\#9A3F16\\] th, tr.bg-\\[\\#9A3F16\\] th { background: #9A3F16; color: #fff; }
      .bg-\\[\\#E4F2ED\\] { background: #E4F2ED; }
      .bg-\\[\\#FAEBE2\\] { background: #FAEBE2; }
      .bg-\\[\\#F9F7F3\\] { background: #F9F7F3; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; }
      .bg-slate-50 { background: #f8fafc; }
      .text-center { text-align: center; }
      .text-right { text-align: right; }
      .text-left { text-align: left; }
      .font-bold { font-weight: 700; }
      .font-extrabold { font-weight: 800; }
      .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
      .italic { font-style: italic; }
      .uppercase { text-transform: uppercase; }
      .grid { display: grid; gap: 6px 14px; }
      .grid-cols-2 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .flex { display: flex; }
      .justify-between { justify-content: space-between; }
      .items-center { align-items: center; }
      .space-y-5 > * + * { margin-top: 12px; }
      .space-y-2 > * + * { margin-top: 5px; }
      .border-b-2 { border-bottom: 2px solid #0A2E2E; padding-bottom: 6px; }
      .border-t-2 { border-top: 2px solid #0A2E2E; }
      .border-b { border-bottom: 1px solid #cbd5e1; }
      .border-t { border-top: 1px solid #94a3b8; }
      .pt-8 { padding-top: 32px; }
      .pt-1 { padding-top: 4px; }
      .py-2\\.5 { padding-top: 8px; padding-bottom: 8px; }
      .text-rose-700 { color: #be123c; }
      .text-\\[\\#0A2E2E\\] { color: #0A2E2E; }
      .text-\\[\\#9A3F16\\] { color: #9A3F16; }
      .text-\\[\\#5C625F\\] { color: #5C625F; }
      .text-\\[\\#33403E\\] { color: #33403E; }
      .text-base, .sm\\:text-lg { font-size: 15px; }
      .text-sm { font-size: 12.5px; }
      .text-xs { font-size: 11px; }
      .text-\\[11px\\], .text-\\[10\\.5px\\], .text-\\[10px\\] { font-size: 9.5px; }
      .no-print { display: none !important; }
    </style></head><body>${clone.innerHTML}</body></html>`);
    doc.close();

    const win = iframe.contentWindow;
    const cleanup = () => {
      try {
        iframe.remove();
      } catch {}
    };
    if (win) {
      win.onafterprint = cleanup;
      setTimeout(() => {
        win.focus();
        win.print();
        setTimeout(cleanup, 2000);
      }, 200);
    } else {
      cleanup();
    }
  };

  const slabs = useMemo(() => {
    let n100 = 0;
    let n70 = 0;
    let n30 = 0;
    let other = 0;
    for (const r of taRows) {
      const m = String(r.taPercentage || '').match(/(\d+(?:\.\d+)?)/);
      const val = m ? parseFloat(m[1]) : 0;
      if (val >= 100) n100++;
      else if (val >= 70) n70++;
      else if (val >= 30) n30++;
      else if (val > 0) other++;
    }
    return { n100, n70, n30, other };
  }, [taRows]);

  return (
    <div ref={sheetRef} className="rounded-2xl bg-white text-[#141414] border border-[#0A2E2E]/20 shadow-lg p-5 sm:p-7 space-y-5 font-serif overflow-x-auto">
      {/* Screen-only Print Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-[#0A2E2E]/15 font-sans">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0D6B5E]">
          <CheckCircle2 size={13} /> Print-Ready Official Preview ({isWR ? 'Western Railway' : 'G.A. 31'})
        </span>
        <button
          type="button"
          onClick={handlePrintSheet}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-[11px] font-bold cursor-pointer transition-colors"
        >
          <Printer size={13} /> Print Official Sheet
        </button>
      </div>
      {/* Official Header */}
      <div className="text-center border-b-2 border-[#0A2E2E] pb-3 space-y-1">
        {isWR ? (
          <>
            <div className="flex justify-between text-[10px] font-sans font-bold text-[#33403E]">
              <span>प. रे. / W.R.</span>
              <span>जी 37 एफ/आर 4 • G 37 F/R4</span>
            </div>
            <div className="text-base sm:text-lg font-bold tracking-wide text-[#0A2E2E]">
              यात्रा-भत्ता विवरण • TRAVELLING ALLOWANCE JOURNAL
            </div>
            <div className="text-[11px] font-sans text-[#4A5653]">
              Western Railway Format • {profile.billUnit ? `Bill Unit: ${profile.billUnit}` : 'S.R. G/G.1677'}
            </div>
          </>
        ) : (
          <>
            <div className="text-[10px] font-sans font-bold uppercase tracking-widest text-[#33403E]">
              INDIAN RAILWAYS • FORM G.A. 31
            </div>
            <div className="text-base sm:text-lg font-bold tracking-wide text-[#0A2E2E]">
              TRAVELLING ALLOWANCE JOURNAL (G.A. 31)
            </div>
          </>
        )}
      </div>

      {/* Particulars Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 text-[11px] font-sans bg-[#F9F7F3] border border-slate-200 rounded-lg p-3">
        <div><b>Name:</b> {profile.employeeName || '—'}</div>
        <div><b>Designation:</b> {profile.designation || '—'}</div>
        <div><b>Department:</b> {profile.department || '—'}</div>
        <div><b>PF / PRAN:</b> {profile.pfNo || '—'}</div>
        <div><b>HQ:</b> {profile.headquarter || '—'}</div>
        <div><b>Month/Year:</b> {profile.monthYear || '—'}</div>
        <div><b>Pay Level:</b> {profile.payLevel || '—'}</div>
        <div><b>Basic Pay:</b> {profile.basicPay ? `₹${profile.basicPay}` : '—'}</div>
      </div>

      {/* TA Journal Table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 font-sans">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#0A2E2E]">
            Part A — TA Journal ({taRows.length} rows)
          </span>
          <span className="text-[10.5px] font-mono text-[#5C625F]">
            100%+: {slabs.n100} · 70%: {slabs.n70} · 30%: {slabs.n30}{slabs.other ? ` · Reduced: ${slabs.other}` : ''}
          </span>
        </div>

        <table className="w-full text-[11px] border-collapse font-sans">
          <thead>
            <tr className="bg-[#0A2E2E] text-white">
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-left">Date</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-left">Train</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-center">Dep</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-center">Arr</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-left">From</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-left">To</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-right">Hrs</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-center">TA %</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-right">Amt (₹)</th>
              <th className="border border-[#0A2E2E] px-2 py-1.5 text-left">Object of Journey</th>
            </tr>
          </thead>
          <tbody>
            {taRows.map((r, i) => (
              <tr key={i} className={i % 2 === 1 ? 'bg-slate-50' : ''}>
                <td className="border border-slate-300 px-2 py-1 whitespace-nowrap font-mono">{r.date}</td>
                <td className="border border-slate-300 px-2 py-1 whitespace-nowrap font-mono">{r.trainNo || '-'}</td>
                <td className="border border-slate-300 px-2 py-1 text-center font-mono">{r.departureTime}</td>
                <td className="border border-slate-300 px-2 py-1 text-center font-mono">{r.arrivalTime}</td>
                <td className="border border-slate-300 px-2 py-1">{r.from}</td>
                <td className="border border-slate-300 px-2 py-1">{r.to}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">{Number(r.absenceHours || 0).toFixed(2)}</td>
                <td className="border border-slate-300 px-2 py-1 text-center font-mono font-semibold">{r.taPercentage}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono font-bold">{Number(r.amount || 0).toFixed(2)}</td>
                <td className="border border-slate-300 px-2 py-1">{r.objectOfJourney}</td>
              </tr>
            ))}
            <tr className="bg-[#E4F2ED] font-bold">
              <td colSpan={8} className="border border-slate-300 px-2 py-1.5 text-right uppercase">
                TA Grand Total
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                ₹{taTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-[10.5px] italic">{taWords}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Contingency Table */}
      {contRows.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#9A3F16] font-sans">
            Part B — Contingency / Local Conveyance ({contRows.length} rows)
          </div>
          <table className="w-full text-[11px] border-collapse font-sans">
            <thead>
              <tr className="bg-[#9A3F16] text-white">
                <th className="border border-[#9A3F16] px-2 py-1.5 text-left">Date</th>
                <th className="border border-[#9A3F16] px-2 py-1.5 text-left">Particulars</th>
                <th className="border border-[#9A3F16] px-2 py-1.5 text-left">Receipt #</th>
                <th className="border border-[#9A3F16] px-2 py-1.5 text-right">KM</th>
                <th className="border border-[#9A3F16] px-2 py-1.5 text-right">Rate</th>
                <th className="border border-[#9A3F16] px-2 py-1.5 text-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              {contRows.map((r, i) => (
                <tr key={i} className={i % 2 === 1 ? 'bg-orange-50/40' : ''}>
                  <td className="border border-slate-300 px-2 py-1 whitespace-nowrap font-mono">{r.date}</td>
                  <td className="border border-slate-300 px-2 py-1">{r.particulars}</td>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{r.receiptNo || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{r.km ?? ''}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{r.rate ?? ''}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono font-bold">{Number(r.amount || 0).toFixed(2)}</td>
                </tr>
              ))}
              <tr className="bg-[#FAEBE2] font-bold">
                <td colSpan={5} className="border border-slate-300 px-2 py-1.5 text-right uppercase">
                  Contingency Grand Total
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                  ₹{contTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="text-[10.5px] font-sans italic text-[#5C625F]">In words: {contWords}</div>
        </div>
      )}

      {/* Totals & Deductions Strip */}
      <div className="border-t-2 border-b border-slate-300 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-sans">
        <div>
          <b>Gross Claim:</b> ₹{grossTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          {totalDeductions > 0 && (
            <span className="ml-3 text-[#5C625F]">
              <b>Less Advance/Paid:</b> ₹{totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          )}
        </div>
        <div className={cn('text-sm font-extrabold font-mono', recoveryAmount > 0 ? 'text-rose-700' : 'text-[#0A2E2E]')}>
          {recoveryAmount > 0
            ? `RECOVERY DUE: ₹${recoveryAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            : `NET PAYABLE: ₹${netPayable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
        </div>
      </div>
      {recoveryAmount === 0 && (
        <div className="text-[11px] font-sans italic text-[#33403E] -mt-3">
          Net Amount in Words: <b>{netWords}</b>
        </div>
      )}

      {/* Official Certificate & Signatures */}
      <p className="text-[10.5px] leading-relaxed text-[#33403E] font-sans">
        I hereby certify that I was absent on duty from my Headquarter station during the period charged for in this bill on Railway business, that the expenses claimed were actually incurred, and that the cheapest mode of conveyance was utilized.
      </p>
      <div className="grid grid-cols-3 gap-4 pt-8 text-center text-[11px] font-sans font-bold text-[#0A2E2E]">
        <div className="border-t border-slate-400 pt-1">Countersigned / Head of Office</div>
        <div className="border-t border-slate-400 pt-1">Controlling Officer</div>
        <div className="border-t border-slate-400 pt-1">Signature of Employee</div>
      </div>
    </div>
  );
};
