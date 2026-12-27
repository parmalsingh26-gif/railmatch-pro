import React, { useState, useEffect } from 'react';
import {
  X,
  ClipboardPaste,
  FileEdit,
  Sparkles,
  CheckCircle2,
  Loader2,
  Download,
  BellPlus,
  ArrowRight,
  GitBranch,
  Share2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';
import { t, type AppLang } from '../lib/i18n';
import { downloadOrShareTransferPoster } from '../lib/posterGenerator';
import {
  RAILWAY_ZONES,
  RAILWAY_DEPARTMENTS,
  PAY_LEVELS,
  SOCIAL_CATEGORIES,
  getDivisionsForZone,
} from '../data/railwayMasterData';
import { cn } from '../lib/cn';

interface QuickPostModalProps {
  open: boolean;
  onClose: () => void;
  onRunSearch?: (query: string) => void;
  onSaveAlert?: (query: string) => void;
  onRequireAuth?: (mode: 'login' | 'register', reason?: string) => void;
  lang?: AppLang;
}

export default function QuickPostModal({
  open,
  onClose,
  onRunSearch,
  onSaveAlert,
  onRequireAuth,
  lang = 'en',
}: QuickPostModalProps) {
  const { user, transferRequest, setTransferRequest } = useUser();
  const [tab, setTab] = useState<'paste' | 'form'>('paste');
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [previewCounts, setPreviewCounts] = useState<{ exactTotal: number; nearbyTotal: number; chainCount: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<any>(null);

  const [form, setForm] = useState({
    name: '',
    hrmsId: '',
    contactMobile: '',
    zone: 'Western Railway',
    division: 'Bhavnagar',
    station: '',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['North Western Railway'],
    wantedDivisions: 'Jaipur',
  });

  useEffect(() => {
    if (open) {
      setSuccessData(null);
      setPreviewCounts(null);
      if (user) {
        setForm((prev) => ({
          ...prev,
          name: user.name || prev.name,
          hrmsId: user.hrmsId || prev.hrmsId,
          contactMobile: user.mobile && !user.mobile.includes('*') ? user.mobile : prev.contactMobile,
          zone: transferRequest?.zone || prev.zone,
          division: transferRequest?.division || prev.division,
          station: transferRequest?.station || prev.station,
          department: transferRequest?.department || prev.department,
          post: transferRequest?.post || prev.post,
          gradePay: transferRequest?.gradePay || prev.gradePay,
          category: transferRequest?.category || prev.category,
          wantedZones: transferRequest?.wantedZones?.length ? transferRequest.wantedZones : prev.wantedZones,
          wantedDivisions: (transferRequest?.wantedDivisions || []).join(', ') || prev.wantedDivisions,
        }));
      }
    }
  }, [open, user, transferRequest]);

  if (!open) return null;

  const divisions = getDivisionsForZone(form.zone);

  const handleAutoParse = async () => {
    if (rawText.trim().length < 12) {
      toast.error(lang === 'hi' ? 'कृपया पूरा ट्रांसफर मैसेज पेस्ट करें।' : 'Please paste your full mutual transfer message.');
      return;
    }
    setParsing(true);
    try {
      const { ok, data } = await apiFetch('/api/community/parse-bio', {
        method: 'POST',
        body: JSON.stringify({ text: rawText }),
      });
      if (ok && data?.extracted) {
        const e = data.extracted;
        setForm((prev) => ({
          ...prev,
          name: e.name || prev.name,
          hrmsId: e.hrmsId || prev.hrmsId,
          contactMobile: e.contactMobile || prev.contactMobile,
          zone: e.zone || prev.zone,
          division: e.division || getDivisionsForZone(e.zone || prev.zone)[0] || prev.division,
          station: e.station || prev.station,
          department: e.department || prev.department,
          post: e.post || prev.post,
          gradePay: e.gradePay || prev.gradePay,
          category: e.category || prev.category,
          wantedZones: e.wantedZones?.length ? e.wantedZones : prev.wantedZones,
          wantedDivisions: e.wantedDivisions?.length ? e.wantedDivisions.join(', ') : '',
        }));
        if (data.preview) setPreviewCounts(data.preview);
        setTab('form');
        toast.success(
          lang === 'hi'
            ? 'डिटेल्स भर दी गईं! बस चेक करके पब्लिश करें।'
            : 'Details auto-filled! Review and click Publish.'
        );
      } else {
        toast.info(data?.message || 'Could not auto-detect — please fill the form directly.');
        setTab('form');
      }
    } catch {
      toast.error('Network error while parsing message.');
    } finally {
      setParsing(false);
    }
  };

  const toggleWantedZone = (z: string) => {
    setForm((prev) => ({
      ...prev,
      wantedZones: prev.wantedZones.includes(z)
        ? prev.wantedZones.filter((x) => x !== z)
        : [...prev.wantedZones, z].slice(0, 4),
    }));
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error(lang === 'hi' ? 'कृपया अपना नाम दर्ज करें।' : 'Please enter your name.');
      return;
    }
    if (form.wantedZones.length === 0) {
      toast.error(lang === 'hi' ? 'कम से कम 1 पसंदीदा ज़ोन चुनें।' : 'Select at least 1 wanted zone.');
      return;
    }

    setSubmitting(true);
    try {
      const { ok, data } = await apiFetch('/api/community/quick-post', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          wantedDivisions: form.wantedDivisions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      if (!ok) {
        toast.error(data?.message || 'Could not publish listing.');
        return;
      }
      if (user && data?.listing) {
        setTransferRequest({
          ...(transferRequest || {}),
          ...data.listing,
          isActive: true,
          transferStatus: 'active',
        });
      }
      setSuccessData(data);
      toast.success(lang === 'hi' ? 'आपकी लिस्टिंग लाइव हो गई!' : 'Your listing is now live!');
    } catch {
      toast.error('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePoster = async (mode: 'download' | 'share') => {
    if (!successData?.listing) return;
    try {
      const res = await downloadOrShareTransferPoster(successData.listing, mode);
      toast.success(res === 'shared' ? 'Poster shared!' : 'Poster PNG downloaded — share it anywhere!');
    } catch {
      toast.error('Could not generate poster PNG.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[92vh] bg-[#FBF8F3] dark:bg-[#0F1717] rounded-3xl shadow-2xl border border-[#0A2E2E]/15 dark:border-white/10 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#0A2E2E] px-5 py-4 flex items-center justify-between text-[#FBF8F3] shrink-0">
          <div>
            <h2 className="font-extrabold text-base sm:text-lg flex items-center gap-2">
              <Sparkles size={18} className="text-emerald-300" />
              {t(lang, 'quickPostTitle')}
            </h2>
            <p className="text-[11px] text-[#CBE0DC] mt-0.5">{t(lang, 'quickPostSub')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {successData ? (
            <div className="space-y-5">
              <div className="text-center py-2">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center mb-3">
                  <CheckCircle2 size={32} />
                </div>
                <h3 className="text-xl font-extrabold text-[#0A2E2E] dark:text-white">
                  {lang === 'hi' ? 'बधाई हो! आपका ट्रांसफर लाइव है 🎉' : 'Your Transfer Request is Live! 🎉'}
                </h3>
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-1">
                  {successData.listing?.division || successData.listing?.zone} →{' '}
                  {(successData.listing?.wantedDivisions?.length
                    ? successData.listing.wantedDivisions
                    : successData.listing?.wantedZones || []
                  ).join(', ')}
                </p>
              </div>

              {/* Instant Live Match Summary */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3">
                  <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    {successData.instantMatches?.exactTotal || 0}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-800/80 dark:text-emerald-200/80">
                    Exact Matches
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3">
                  <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-300">
                    {successData.instantMatches?.nearbyTotal || 0}
                  </div>
                  <div className="text-[11px] font-semibold text-amber-800/80 dark:text-amber-200/80">
                    Nearby Options
                  </div>
                </div>
                <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 p-3">
                  <div className="text-2xl font-extrabold text-[#0A2E2E] dark:text-teal-300">
                    {successData.instantMatches?.chainRoutes?.length || 0}
                  </div>
                  <div className="text-[11px] font-semibold text-[#0D6B5E] dark:text-teal-200/80">
                    3-Way Chains
                  </div>
                </div>
              </div>

              {/* Top Instant Matches Preview */}
              {(successData.instantMatches?.exactItems?.length > 0 ||
                successData.instantMatches?.chainRoutes?.length > 0) && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#5C625F]">
                    Instant Matches Found Right Now
                  </div>
                  {successData.instantMatches.exactItems.slice(0, 3).map((m: any) => (
                    <div
                      key={m.id}
                      className="rounded-xl bg-white dark:bg-[#142020] border border-[#0A2E2E]/10 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#0A2E2E] dark:text-white truncate">{m.name}</div>
                        <div className="text-xs text-[#0D6B5E] flex items-center gap-1">
                          <span>{m.division || m.zone}</span>
                          <ArrowRight size={11} />
                          <span className="text-[#C85A26]">
                            {(m.wantedDivisions?.length ? m.wantedDivisions : m.wantedZones).slice(0, 2).join(', ')}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 shrink-0">
                        {m.post} • ₹{m.gradePay}
                      </span>
                    </div>
                  ))}
                  {successData.instantMatches.chainRoutes.slice(0, 1).map((c: any) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900"
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <GitBranch size={13} /> 3-Way Chain Route ({c.matchScore}%)
                      </div>
                      <div className="mt-0.5 opacity-90">{c.summary}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Viral Actions */}
              <div className="grid sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handlePoster('download')}
                  className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white font-bold text-xs cursor-pointer"
                >
                  <Download size={15} /> {t(lang, 'downloadPoster')}
                </button>
                <button
                  type="button"
                  onClick={() => handlePoster('share')}
                  className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#C85A26] hover:opacity-90 text-white font-bold text-xs cursor-pointer"
                >
                  <Share2 size={15} /> {t(lang, 'sharePoster')}
                </button>
              </div>

              <div className="flex flex-wrap gap-2 justify-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSaveAlert?.(successData.matchQuery || '');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-white/10 border border-[#0A2E2E]/15 text-xs font-bold text-[#0A2E2E] dark:text-white cursor-pointer"
                >
                  <BellPlus size={14} /> {t(lang, 'setAlert')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRunSearch?.(successData.matchQuery || '');
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0D6B5E] text-white text-xs font-bold cursor-pointer"
                >
                  View All Matches <ArrowRight size={13} />
                </button>
              </div>

              {!user && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3.5 text-center text-xs text-amber-900 dark:text-amber-200">
                  Want a <strong>Verified Badge</strong> &amp; direct live chat?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequireAuth?.('register', 'Create your free HRMS account for Verified status & live chat.');
                    }}
                    className="font-bold underline cursor-pointer"
                  >
                    Register Free with HRMS ID →
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EFEAE0] dark:bg-white/5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setTab('paste')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer',
                    tab === 'paste'
                      ? 'bg-white dark:bg-[#0A2E2E] text-[#0A2E2E] dark:text-white shadow-xs'
                      : 'text-[#5C625F] dark:text-[#98A29E]'
                  )}
                >
                  <ClipboardPaste size={14} /> {t(lang, 'smartPasteTab')}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('form')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer',
                    tab === 'form'
                      ? 'bg-white dark:bg-[#0A2E2E] text-[#0A2E2E] dark:text-white shadow-xs'
                      : 'text-[#5C625F] dark:text-[#98A29E]'
                  )}
                >
                  <FileEdit size={14} /> {t(lang, 'guidedFormTab')}
                </button>
              </div>

              {tab === 'paste' ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                    {lang === 'hi'
                      ? 'अपना कोई भी म्यूचुअल ट्रांसफर बायो-डाटा मैसेज नीचे पेस्ट करें — सिस्टम खुद नाम, ज़ोन, मंडल, पद, ग्रेड पे और मोबाइल नंबर भर देगा!'
                      : 'Paste your existing mutual transfer bio-data message below. We automatically extract name, zone, division, post, grade pay, category, wanted route & contact!'}
                  </p>
                  <textarea
                    rows={6}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder={`Example:\nName: Rajesh Kumar\nPost: ALP (GP 1900)\nCategory: UR\nPresent: Bhavnagar Division, WR\nWant: Jaipur / Ajmer (NWR)\nMob: 9876543210`}
                    className="w-full p-3.5 rounded-2xl bg-white dark:bg-white/5 border border-[#0A2E2E]/15 dark:border-white/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                  />
                  <button
                    type="button"
                    onClick={handleAutoParse}
                    disabled={parsing || rawText.trim().length < 12}
                    className="w-full py-3 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                  >
                    {parsing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                    {t(lang, 'autoFillBtn')}
                  </button>
                </div>
              ) : (
                <form onSubmit={handlePublish} className="space-y-3.5">
                  {previewCounts && (
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
                      Live preview: <strong>{previewCounts.exactTotal}</strong> exact •{' '}
                      <strong>{previewCounts.nearbyTotal}</strong> nearby •{' '}
                      <strong>{previewCounts.chainCount}</strong> 3-way chains ready for this route!
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-[#5C625F] uppercase">Full Name *</label>
                      <input
                        required
                        value={form.name}
                        onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                        placeholder="e.g. Rajesh Kumar"
                        className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-[#0A2E2E]/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5C625F] uppercase">Mobile (10 digits)</label>
                      <input
                        value={form.contactMobile}
                        onChange={(e) => setForm((p) => ({ ...p, contactMobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                        placeholder="9876543210"
                        className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-[#0A2E2E]/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-[#5C625F] uppercase">Current Zone *</label>
                      <select
                        value={form.zone}
                        onChange={(e) => {
                          const z = e.target.value;
                          const divs = getDivisionsForZone(z);
                          setForm((p) => ({ ...p, zone: z, division: divs[0] || '' }));
                        }}
                        className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#142020] border border-[#0A2E2E]/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                      >
                        {RAILWAY_ZONES.map((z) => (
                          <option key={z.name} value={z.name}>
                            {z.name} ({z.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5C625F] uppercase">Current Division</label>
                      <select
                        value={form.division}
                        onChange={(e) => setForm((p) => ({ ...p, division: e.target.value }))}
                        className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#142020] border border-[#0A2E2E]/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                      >
                        {divisions.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-[#5C625F] uppercase">Department</label>
                      <select
                        value={form.department}
                        onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                        className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#142020] border border-[#0A2E2E]/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                      >
                        {RAILWAY_DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5C625F] uppercase">Post / Designation</label>
                      <input
                        value={form.post}
                        onChange={(e) => setForm((p) => ({ ...p, post: e.target.value }))}
                        placeholder="ALP / Trackman / SM"
                        className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-[#0A2E2E]/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5C625F] uppercase">Grade Pay &amp; Cat</label>
                      <div className="flex gap-1.5 mt-1">
                        <select
                          value={form.gradePay}
                          onChange={(e) => setForm((p) => ({ ...p, gradePay: e.target.value }))}
                          className="w-1/2 px-2 py-2.5 rounded-xl bg-white dark:bg-[#142020] border border-[#0A2E2E]/15 text-xs outline-none"
                        >
                          {PAY_LEVELS.map((pl) => (
                            <option key={pl.gradePay} value={pl.gradePay}>
                              ₹{pl.gradePay}
                            </option>
                          ))}
                        </select>
                        <select
                          value={form.category}
                          onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                          className="w-1/2 px-2 py-2.5 rounded-xl bg-white dark:bg-[#142020] border border-[#0A2E2E]/15 text-xs outline-none"
                        >
                          {SOCIAL_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#5C625F] uppercase">
                      Wanted Divisions (comma separated)
                    </label>
                    <input
                      value={form.wantedDivisions}
                      onChange={(e) => setForm((p) => ({ ...p, wantedDivisions: e.target.value }))}
                      placeholder="e.g. Jaipur, Ajmer, Kota"
                      className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-[#0A2E2E]/15 text-sm outline-none focus:ring-2 focus:ring-[#0D6B5E]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#5C625F] uppercase block mb-1.5">
                      Wanted Zones * (select up to 4)
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-xl bg-white dark:bg-white/5 border border-[#0A2E2E]/10">
                      {RAILWAY_ZONES.map((z) => {
                        const active = form.wantedZones.includes(z.name);
                        return (
                          <button
                            key={z.name}
                            type="button"
                            onClick={() => toggleWantedZone(z.name)}
                            className={cn(
                              'px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer',
                              active
                                ? 'bg-[#0D6B5E] text-white'
                                : 'bg-[#F3EFE7] dark:bg-white/10 text-[#0A2E2E] dark:text-slate-200 hover:bg-[#E6DFD2]'
                            )}
                          >
                            {z.code}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#C85A26] hover:opacity-95 text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                  >
                    {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    {t(lang, 'submitPost')}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
