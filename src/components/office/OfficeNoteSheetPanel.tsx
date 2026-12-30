import React, { useState } from 'react';
import {
  FileText,
  Sparkles,
  Printer,
  Copy,
  ArrowRight,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '../../lib/api';
import { cn } from '../../lib/cn';

interface OfficeNoteSheetPanelProps {
  defaultHeader: string;
  defaultSenderName: string;
  defaultDesignation: string;
  defaultFileNo: string;
  onOpenInEditor: (payload: {
    docType: string;
    letterNo: string;
    subject: string;
    reference: string;
    roughPoints: string;
    bodyHtml: string;
    language: string;
  }) => void;
}

const APPROVAL_AUTHORITIES = ['Ch. OS', 'APO / DPO', 'Sr. DPO', 'Sr. DME', 'Sr. DEN (Co)', 'Sr. DEE', 'ADRM', 'DRM'];

export const OfficeNoteSheetPanel: React.FC<OfficeNoteSheetPanelProps> = ({
  defaultHeader,
  defaultSenderName,
  defaultDesignation,
  defaultFileNo,
  onOpenInEditor,
}) => {
  const [fileNo, setFileNo] = useState(defaultFileNo || '');
  const [officeHeader, setOfficeHeader] = useState(defaultHeader || 'INDIAN RAILWAYS\nESTABLISHMENT BRANCH');
  const [subject, setSubject] = useState('');
  const [reference, setReference] = useState('');
  const [background, setBackground] = useState('');
  const [rulePosition, setRulePosition] = useState('');
  const [financialImplication, setFinancialImplication] = useState('');
  const [authority, setAuthority] = useState('Sr. DPO');
  const [language, setLanguage] = useState<'English' | 'Hindi' | 'Bilingual (Hindi + English)'>('English');
  const [paperTint, setPaperTint] = useState<'green' | 'cream'>('green');
  const [loading, setLoading] = useState(false);
  const [draftedHtml, setDraftedHtml] = useState('');

  const handleGenerate = async () => {
    if (!subject.trim() && !background.trim()) {
      toast.error('Please enter at least Subject and Background facts.');
      return;
    }
    const roughPoints = [
      background.trim() ? `Background / Facts: ${background.trim()}` : '',
      rulePosition.trim() ? `Rule / Circular Position: ${rulePosition.trim()}` : '',
      financialImplication.trim() ? `Financial / Operational Implication: ${financialImplication.trim()}` : '',
      `Approval Sought From: ${authority}`,
    ]
      .filter(Boolean)
      .join('\n');

    setLoading(true);
    try {
      const { ok, data } = await apiFetch('/api/office-letters/generate', {
        method: 'POST',
        body: JSON.stringify({
          folder: 'GEN',
          docType: 'Note-Sheet (DFA)',
          senderName: defaultSenderName,
          designation: defaultDesignation,
          manualLetterNo: fileNo.trim(),
          subject: subject.trim(),
          reference: reference.trim(),
          roughPoints,
          language,
          tone: 'Professional',
        }),
      });
      if (!ok || !data?.result) {
        throw new Error(data?.message || 'Could not draft Note-Sheet right now.');
      }
      setDraftedHtml(data.result);
      toast.success(data.usedFallback ? 'Structured Note-Sheet ready (offline draft mode).' : 'Official Note-Sheet (DFA) drafted!');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to draft Note-Sheet.');
    } finally {
      setLoading(false);
    }
  };

  const getPlainText = () => {
    const tmp = document.createElement('div');
    tmp.innerHTML = draftedHtml;
    return [
      officeHeader.trim(),
      fileNo ? `File No.: ${fileNo}` : '',
      subject ? `Sub: ${subject}` : '',
      reference ? `Ref: ${reference}` : '',
      '',
      tmp.innerText || tmp.textContent || '',
      '',
      `Submitted for kind approval of ${authority}.`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getPlainText());
      toast.success('Note-Sheet text copied!');
    } catch {
      toast.error('Clipboard copy blocked.');
    }
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) {
      toast.error('Allow pop-ups to print the official Note-Sheet.');
      return;
    }
    const bg = paperTint === 'green' ? '#E7F3E7' : '#FCFBF4';
    win.document.write(`<!doctype html><html><head><title>Office Note-Sheet</title><style>
      body { font-family: "Times New Roman", serif; margin: 0; background: #fff; color: #111; }
      .sheet { background: ${bg}; min-height: 277mm; padding: 14mm; box-sizing: border-box; }
      .head { text-align: center; font-weight: bold; border-bottom: 1.5px solid #234; padding-bottom: 6px; margin-bottom: 10px; white-space: pre-line; }
      .meta { display: flex; justify-content: space-between; font-size: 12pt; margin-bottom: 10px; }
      table { width: 100%; border-collapse: collapse; min-height: 190mm; }
      td.margin { width: 32%; border-right: 1px solid #444; vertical-align: top; padding: 8px 10px; font-size: 10pt; color: #333; }
      td.body { width: 68%; vertical-align: top; padding: 8px 14px; font-size: 12pt; line-height: 1.45; }
      .ladder { display: flex; justify-content: space-between; margin-top: 26px; font-size: 10.5pt; font-weight: bold; text-align: center; }
      @media print { .sheet { min-height: auto; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style></head><body><div class="sheet">
      <div class="head">${officeHeader.replace(/</g, '&lt;')}</div>
      <div class="meta"><span><b>File No.:</b> ${(fileNo || '_______________').replace(/</g, '&lt;')}</span><span><b>Date:</b> ${new Date().toLocaleDateString('en-IN')}</span></div>
      <table><tr>
        <td class="margin"><b>Officer Remarks /<br/>Initials &amp; Date</b></td>
        <td class="body">${draftedHtml || '<p>No note drafted yet.</p>'}
          <div class="ladder">
            <div>Dealing Clerk<br/><br/>__________</div>
            <div>Ch. OS<br/><br/>__________</div>
            <div>Branch Officer<br/><br/>__________</div>
            <div>${authority.replace(/</g, '&lt;')}<br/><br/>__________</div>
          </div>
        </td>
      </tr></table>
    </div></body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Form */}
      <div className="xl:col-span-5 glass-porcelain rounded-3xl p-5 space-y-3.5 border border-[#0A2E2E]/10 dark:border-white/10">
        <div className="flex items-center justify-between border-b border-[#0A2E2E]/10 pb-2.5">
          <div>
            <h2 className="text-sm font-extrabold text-[#1E3A5F] dark:text-sky-200 flex items-center gap-1.5">
              <FileText size={16} /> Railway Note-Sheet (टिप्पणी शीट) &amp; DFA
            </h2>
            <p className="text-[11px] text-[#5C625F] dark:text-[#98A29E]">
              Official left-margin noting sheet with numbered paras &amp; approval ladder
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">File No.</label>
            <input
              value={fileNo}
              onChange={(e) => setFileNo(e.target.value)}
              placeholder="e.g. WR/BVP/E/2026/NS-14"
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">Approval Authority</label>
            <select
              value={authority}
              onChange={(e) => setAuthority(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
            >
              {APPROVAL_AUTHORITIES.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">Office / Branch Header</label>
          <textarea
            rows={2}
            value={officeHeader}
            onChange={(e) => setOfficeHeader(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">Subject</label>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Approval for forwarding mutual transfer NOC / procurement of tools"
            className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">Reference (Optional)</label>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. Letter No. WR/HQ/2026/112 dated 12.11.2026"
            className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">Background / Case Facts</label>
          <textarea
            rows={3}
            value={background}
            onChange={(e) => setBackground(e.target.value)}
            placeholder="Brief factual summary of the proposal or application received..."
            className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">Rule / Circular Position</label>
            <textarea
              rows={2}
              value={rulePosition}
              onChange={(e) => setRulePosition(e.target.value)}
              placeholder="e.g. IREM Vol-I Para 226 / RBE 103/2017"
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10.5px] font-bold uppercase text-[#5C625F]">Financial / Staff Impact</label>
            <textarea
              rows={2}
              value={financialImplication}
              onChange={(e) => setFinancialImplication(e.target.value)}
              placeholder="e.g. Nil / Estimated ₹45,000 under head..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            {(['English', 'Hindi', 'Bilingual (Hindi + English)'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLanguage(l)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer',
                  language === l
                    ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                    : 'bg-white dark:bg-white/5 text-[#5C625F] border-[#0A2E2E]/12'
                )}
              >
                {l === 'Bilingual (Hindi + English)' ? 'Bilingual' : l}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 text-[10.5px] font-bold">
            <button
              type="button"
              onClick={() => setPaperTint('green')}
              className={cn('px-2 py-1 rounded-lg border cursor-pointer', paperTint === 'green' ? 'bg-[#E7F3E7] border-emerald-500 text-emerald-900' : 'bg-white border-slate-200 text-slate-500')}
            >
              Green Sheet
            </button>
            <button
              type="button"
              onClick={() => setPaperTint('cream')}
              className={cn('px-2 py-1 rounded-lg border cursor-pointer', paperTint === 'cream' ? 'bg-[#FCFBF4] border-amber-500 text-amber-900' : 'bg-white border-slate-200 text-slate-500')}
            >
              Cream Sheet
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGenerate}
          className="w-full py-2.5 rounded-xl bg-[#1E3A5F] hover:bg-[#17304f] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          AI Draft Note-Sheet (DFA)
        </button>
      </div>

      {/* Right Authentic Preview */}
      <div className="xl:col-span-7 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 glass-chip rounded-2xl px-3.5 py-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A5F] dark:text-sky-200">
            <CheckCircle2 size={14} className="text-emerald-600" />
            Live Railway Note-Sheet Preview
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!draftedHtml}
              onClick={handleCopy}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-[#0A2E2E]/12 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Copy size={12} /> Copy
            </button>
            <button
              type="button"
              disabled={!draftedHtml}
              onClick={handlePrint}
              className="px-2.5 py-1.5 rounded-xl bg-[#1E3A5F] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Printer size={12} /> Print Note-Sheet
            </button>
            <button
              type="button"
              disabled={!draftedHtml}
              onClick={() => {
                onOpenInEditor({
                  docType: 'Note-Sheet (DFA)',
                  letterNo: fileNo,
                  subject,
                  reference,
                  roughPoints: `${background}\n${rulePosition}\n${financialImplication}`.trim(),
                  bodyHtml: draftedHtml,
                  language,
                });
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[#C85A26] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              Open in A4 Editor <ArrowRight size={12} />
            </button>
          </div>
        </div>

        <div
          className={cn(
            'rounded-2xl shadow-xl border border-[#0A2E2E]/15 p-5 sm:p-7 text-[#17201E] font-serif min-h-[540px] flex flex-col justify-between transition-colors',
            paperTint === 'green' ? 'bg-[#E7F3E7]' : 'bg-[#FCFBF4]'
          )}
        >
          <div>
            <div className="text-center font-bold text-sm uppercase whitespace-pre-line border-b-2 border-[#1E3A5F]/40 pb-2 mb-3">
              {officeHeader || 'INDIAN RAILWAYS'}
            </div>
            <div className="flex items-center justify-between text-xs mb-3">
              <span><b>File No.:</b> {fileNo || '__________________'}</span>
              <span><b>Date:</b> {new Date().toLocaleDateString('en-IN')}</span>
            </div>

            <div className="grid grid-cols-12 border-t border-[#1E3A5F]/30 min-h-[340px]">
              <div className="col-span-4 border-r border-[#1E3A5F]/35 pr-3 pt-3 text-[11px] text-[#3E4F4A]">
                <div className="font-bold uppercase tracking-wide text-[10px] mb-2">Officer Remarks / Initials</div>
                <div className="border-b border-dashed border-[#1E3A5F]/25 py-6 text-[10px] italic">Space for noting &amp; orders</div>
              </div>
              <div className="col-span-8 pl-4 pt-3 text-[13px] leading-relaxed">
                {draftedHtml ? (
                  <div dangerouslySetInnerHTML={{ __html: draftedHtml }} />
                ) : (
                  <div className="py-16 text-center text-[#5A6D67] text-xs font-sans">
                    Fill subject &amp; background on the left and click <b>AI Draft Note-Sheet (DFA)</b> to generate a printable Railway green/cream noting sheet.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-8 border-t border-[#1E3A5F]/20 text-center text-[10.5px] font-bold">
            <div>Dealing Clerk<br /><span className="font-normal text-[9.5px] text-slate-500">________</span></div>
            <div>Ch. OS<br /><span className="font-normal text-[9.5px] text-slate-500">________</span></div>
            <div>Branch Officer<br /><span className="font-normal text-[9.5px] text-slate-500">________</span></div>
            <div>{authority}<br /><span className="font-normal text-[9.5px] text-slate-500">________</span></div>
          </div>
        </div>
      </div>
    </div>
  );
};
