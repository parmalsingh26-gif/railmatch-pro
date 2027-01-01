import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  FileSpreadsheet,
  FileText,
  Upload,
  Sparkles,
  Plus,
  Trash2,
  Download,
  Clock,
  Train,
  BookOpen,
  Save,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Loader2,
  Search,
  Lock,
  Printer,
  FolderArchive,
  X,
  Info,
  CalendarDays,
  Mic,
  MicOff,
  Bookmark,
  Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { apiFetch, getAuthToken } from '../lib/api';
import { cn } from '../lib/cn';
import type { TaSubTab, WorkspaceId } from '../config/workspaces';
import { TAMonthlyCalendar } from './ta/TAMonthlyCalendar';
import {
  TAOfficialSheetPreview,
  TAPreCalculateReviewCard,
} from './ta/TABillPreviewPanel';

type StudioTab = TaSubTab;
type BillFormat = 'GA31' | 'WR';

interface SavedRoutePreset {
  id: string;
  label: string;
  from: string;
  to: string;
  trainNo?: string;
  depTime?: string;
  arrTime?: string;
  returnTrainNo?: string;
  returnDepTime?: string;
  returnArrTime?: string;
  purpose?: string;
}

const ROUTE_PRESETS_KEY = 'irmutual-ta-route-presets-v1';

interface TAFormProfile {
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
  billFormatPreference: BillFormat;
  manualDetails: string;
}

interface TARow {
  date: string;
  trainNo: string;
  departureTime: string;
  arrivalTime: string;
  from: string;
  to: string;
  absenceHours: number;
  baseRate?: number;
  taPercentage: string;
  amount: number;
  objectOfJourney: string;
}

interface ContRow {
  date: string;
  particulars: string;
  category?: 'local_conveyance' | 'fixed_office' | 'lodging' | 'other';
  receiptNo?: string;
  km?: string | number;
  rate?: string | number;
  amount: number;
}

interface HistoryItem {
  _id: string;
  employeeName: string;
  designation: string;
  department: string;
  pfNo: string;
  monthYear: string;
  billFormat: BillFormat;
  billStatus?: 'Draft' | 'Submitted' | 'Accounts Passed' | 'Credited';
  voucherNo?: string;
  submittedDate?: string;
  remarks?: string;
  generatedDate: string;
  taAmount: number;
  contingencyAmount: number;
  totalAmount: number;
  journeyCount: number;
  contingencyCount: number;
  hasSnapshot: boolean;
  taDatesSummary?: Array<{
    date: string;
    taPercentage: string;
    amount: number;
    from: string;
    to: string;
    trainNo: string;
    absenceHours: number;
  }>;
}

const DRAFT_KEY = 'irmutual-ta-draft-v1';
const RECENT_TRAINS_KEY = 'irmutual-ta-recent-trains';
const MAX_DOCS = 10;

const PAY_LEVEL_OPTIONS = [
  { value: 'Level 1', label: 'Level 1 (GP 1800)', rate: 625 },
  { value: 'Level 2', label: 'Level 2 (GP 1900)', rate: 625 },
  { value: 'Level 3', label: 'Level 3 (GP 2000)', rate: 625 },
  { value: 'Level 4', label: 'Level 4 (GP 2400)', rate: 625 },
  { value: 'Level 5', label: 'Level 5 (GP 2800)', rate: 625 },
  { value: 'Level 6', label: 'Level 6 (GP 4200)', rate: 1000 },
  { value: 'Level 7', label: 'Level 7 (GP 4600)', rate: 1000 },
  { value: 'Level 8', label: 'Level 8 (GP 4800)', rate: 1000 },
  { value: 'Level 9', label: 'Level 9 (GP 5400)', rate: 1125 },
  { value: 'Level 10', label: 'Level 10', rate: 1125 },
  { value: 'Level 11', label: 'Level 11', rate: 1125 },
  { value: 'Level 12', label: 'Level 12', rate: 1250 },
  { value: 'Level 13', label: 'Level 13', rate: 1250 },
  { value: 'Level 14', label: 'Level 14+', rate: 1500 },
];

function getRateForLevel(level: string): number {
  const m = String(level || '').match(/\d+/);
  const lvl = m ? parseInt(m[0], 10) : 0;
  if (lvl >= 14) return 1500;
  if (lvl >= 12) return 1250;
  if (lvl >= 9) return 1125;
  if (lvl >= 6) return 1000;
  return 625;
}

function inrWordsSimple(num: number): string {
  const rounded = Math.round((Math.abs(Number(num) || 0) + Number.EPSILON) * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Zero Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x === 0 ? '' : x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`);
  const three = (x: number) => {
    const h = Math.floor(x / 100);
    const r = x % 100;
    return `${h ? `${ones[h]} Hundred` : ''}${h && r ? ' ' : ''}${two(r)}`;
  };
  const intWords = (val: number) => {
    let rem = val;
    const out: string[] = [];
    const cr = Math.floor(rem / 10000000); rem %= 10000000; if (cr) out.push(`${two(cr)} Crore`);
    const lk = Math.floor(rem / 100000); rem %= 100000; if (lk) out.push(`${two(lk)} Lakh`);
    const th = Math.floor(rem / 1000); rem %= 1000; if (th) out.push(`${two(th)} Thousand`);
    if (rem) out.push(three(rem));
    return out.join(' ').trim();
  };
  if (paise === 0) return `${intWords(rupees)} Only`;
  if (rupees === 0) return `${two(paise)} Paise Only`;
  return `${intWords(rupees)} Rupees and ${two(paise)} Paise Only`;
}

function currentMonthYear(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const SAMPLE_JOURNEY = `TA Journey:
Left HQ Surat on 12/05/2026 at 08:00 by Train 12933 Karnavati Exp to Ahmedabad, arrived 11:30. Purpose: Official Workshop Inspection at ADI.
13/05/2026 full day halt / night stay at Ahmedabad.
14/05/2026 departed Ahmedabad at 16:00 by Train 12934 to Surat, arrived HQ at 19:30.

Contingency (Local Conveyance):
12/05/2026 - Auto from Ahmedabad station to DRM Office, 8 km, Rs 120
14/05/2026 - Auto from DRM Office to Ahmedabad station, 8 km, Rs 120`;

export default function TACalculatorStudio({
  onBackToMutual,
  onRequireAuth,
  activeSubTab,
  onSubTabChange,
  newBillNonce = 0,
  lang = 'en',
}: {
  onBackToMutual: () => void;
  onRequireAuth: (mode: 'login' | 'register', reason?: string) => void;
  activeSubTab?: TaSubTab;
  onSubTabChange?: (tab: TaSubTab) => void;
  newBillNonce?: number;
  onSwitchWorkspace?: (ws: WorkspaceId) => void;
  lang?: 'en' | 'hi';
}) {
  const { user } = useUser();
  const [internalTab, setInternalTab] = useState<StudioTab>('generator');
  const studioTab: StudioTab = activeSubTab ?? internalTab;
  const setStudioTab = (next: StudioTab) => {
    setInternalTab(next);
    if (onSubTabChange) onSubTabChange(next);
  };
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState<TAFormProfile>({
    employeeName: '',
    basicPay: '',
    payLevel: 'Level 2',
    designation: '',
    department: '',
    appointmentDate: '',
    pfNo: '',
    ticketNo: '',
    passNo: '',
    headquarter: '',
    monthYear: currentMonthYear(),
    billUnit: '',
    billFormatPreference: 'GA31',
    manualDetails: '',
  });
  const [docs, setDocs] = useState<File[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [taRows, setTaRows] = useState<TARow[]>([]);
  const [contRows, setContRows] = useState<ContRow[]>([]);
  const [taAdvance, setTaAdvance] = useState<number>(0);
  const [previousPayments, setPreviousPayments] = useState<number>(0);
  const [serverSummary, setServerSummary] = useState<any>(null);
  const [warningsConfirmed, setWarningsConfirmed] = useState(false);
  const [hasPreview, setHasPreview] = useState(false);
  const [step4View, setStep4View] = useState<'edit' | 'sheet'>('edit');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // History state
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [histQuery, setHistQuery] = useState('');
  const [voucherDrafts, setVoucherDrafts] = useState<Record<string, string>>({});

  // Saved Route Presets
  const [savedRoutes, setSavedRoutes] = useState<SavedRoutePreset[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(ROUTE_PRESETS_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetDate, setPresetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPreset, setNewPreset] = useState<Omit<SavedRoutePreset, 'id'>>({
    label: '',
    from: '',
    to: '',
    trainNo: '',
    depTime: '06:00',
    arrTime: '10:30',
    returnTrainNo: '',
    returnDepTime: '16:00',
    returnArrTime: '20:30',
    purpose: 'Official Duty',
  });

  // Voice Dictation (Web Speech API)
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const recognitionRef = useRef<any>(null);

  // React to top-bar "+ New TA Bill" button
  useEffect(() => {
    if (!newBillNonce) return;
    setTaRows([]);
    setContRows([]);
    setDocs([]);
    setTaAdvance(0);
    setPreviousPayments(0);
    setServerSummary(null);
    setWarningsConfirmed(false);
    setHasPreview(false);
    setStep4View('edit');
    setProfile((p) => ({ ...p, manualDetails: '' }));
    localStorage.removeItem(DRAFT_KEY);
    setStep(1);
    setStudioTab('generator');
    toast.success('Ready for a new TA & Contingency bill.');
  }, [newBillNonce]);

  // Train status state
  const [trainNo, setTrainNo] = useState('');
  const [trainDate, setTrainDate] = useState('');
  const [trainLoading, setTrainLoading] = useState(false);
  const [trainResult, setTrainResult] = useState<any>(null);
  const [recentTrains, setRecentTrains] = useState<Array<{ trainNo: string; date: string; name?: string }>>(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_TRAINS_KEY) || '[]');
    } catch {
      return [];
    }
  });

  // Restore draft manual text
  useEffect(() => {
    const saved = localStorage.getItem(DRAFT_KEY);
    if (saved) {
      setProfile((p) => (p.manualDetails ? p : { ...p, manualDetails: saved }));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, profile.manualDetails || '');
  }, [profile.manualDetails]);

  // Auto-fill from IRMutual profile when logged in
  useEffect(() => {
    if (!user) return;
    apiFetch('/api/ta/profile').then(({ ok, data }) => {
      if (ok && data) {
        setProfile((prev) => ({
          ...prev,
          employeeName: data.employeeName || prev.employeeName,
          designation: data.designation || prev.designation,
          department: data.department || prev.department,
          appointmentDate: data.appointmentDate || prev.appointmentDate,
          basicPay: data.basicPay || prev.basicPay,
          payLevel: data.payLevel || prev.payLevel,
          pfNo: data.pfNo || prev.pfNo,
          ticketNo: data.ticketNo || prev.ticketNo,
          passNo: data.passNo || prev.passNo,
          headquarter: data.headquarter || prev.headquarter,
          billUnit: data.billUnit || prev.billUnit,
          billFormatPreference: data.billFormatPreference === 'WR' ? 'WR' : 'GA31',
          monthYear: prev.monthYear || data.monthYear || currentMonthYear(),
        }));
        if (Array.isArray(data.savedRoutes) && data.savedRoutes.length > 0) {
          setSavedRoutes(data.savedRoutes);
          try {
            localStorage.setItem(ROUTE_PRESETS_KEY, JSON.stringify(data.savedRoutes));
          } catch {}
        }
      }
    });
  }, [user]);

  const loadHistory = async () => {
    if (!user) return;
    setLoadingHistory(true);
    try {
      const { ok, data } = await apiFetch('/api/ta/history');
      if (ok && Array.isArray(data?.items)) setHistory(data.items);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if ((studioTab === 'history' || studioTab === 'calendar') && user) loadHistory();
  }, [studioTab, user]);

  const baseRate = useMemo(() => getRateForLevel(profile.payLevel), [profile.payLevel]);
  const localTaTotal = useMemo(() => taRows.reduce((s, r) => s + (Number(r.amount) || 0), 0), [taRows]);
  const localContTotal = useMemo(() => contRows.reduce((s, r) => s + (Number(r.amount) || 0), 0), [contRows]);

  // Debounced sync with single authoritative backend calculation & validation engine
  useEffect(() => {
    if (!hasPreview && taRows.length === 0 && contRows.length === 0) return;
    const timer = setTimeout(() => {
      apiFetch('/api/ta/validate', {
        method: 'POST',
        body: JSON.stringify({
          profile,
          taRows,
          contingencyRows: contRows,
          taAdvance,
          previousPayments,
        }),
      }).then(({ ok, data }) => {
        if (ok && data) {
          setServerSummary(data);
        }
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [hasPreview, profile.payLevel, profile.monthYear, taRows, contRows, taAdvance, previousPayments]);

  const taTotal = serverSummary ? Number(serverSummary.taTotal) : localTaTotal;
  const contTotal = serverSummary ? Number(serverSummary.contingencyTotal) : localContTotal;
  const grossTotal = serverSummary ? Number(serverSummary.grossEligibleTotal) : taTotal + contTotal;
  const totalDeductions = serverSummary ? Number(serverSummary.totalDeductions) : Math.max(0, taAdvance) + Math.max(0, previousPayments);
  const netPayable = serverSummary ? Number(serverSummary.netPayable) : Math.max(0, grossTotal - totalDeductions);
  const recoveryAmount = serverSummary ? Number(serverSummary.recoveryAmount) : Math.max(0, totalDeductions - grossTotal);
  const taWords = serverSummary?.taAmountInWords || inrWordsSimple(taTotal);
  const contWords = serverSummary?.contingencyAmountInWords || inrWordsSimple(contTotal);
  const netWords = serverSummary?.netPayableInWords || inrWordsSimple(netPayable);
  const validationErrors: any[] = serverSummary?.validation?.errors || [];
  const validationWarnings: any[] = serverSummary?.validation?.warnings || [];

  const setField = (k: keyof TAFormProfile, v: string) =>
    setProfile((p) => ({ ...p, [k]: v }));

  const handleSaveDefaults = async () => {
    if (!user) {
      onRequireAuth('login', 'Sign in to save your PF No, Pay Level, HQ & bill format defaults.');
      return;
    }
    setSavingProfile(true);
    try {
      const { ok, data } = await apiFetch('/api/ta/profile', {
        method: 'PUT',
        body: JSON.stringify({ ...profile, savedRoutes }),
      });
      if (ok) toast.success('TA profile defaults saved for future bills!');
      else toast.error(data?.message || 'Could not save defaults.');
    } finally {
      setSavingProfile(false);
    }
  };

  const persistRoutes = async (next: SavedRoutePreset[]) => {
    setSavedRoutes(next);
    try {
      localStorage.setItem(ROUTE_PRESETS_KEY, JSON.stringify(next));
    } catch {}
    if (user) {
      await apiFetch('/api/ta/profile', {
        method: 'PUT',
        body: JSON.stringify({ ...profile, savedRoutes: next }),
      }).catch(() => {});
    }
  };

  const handleAddPreset = async () => {
    if (!newPreset.from.trim() || !newPreset.to.trim()) {
      toast.error('Please enter both From and To stations.');
      return;
    }
    const item: SavedRoutePreset = {
      id: `rt-${Date.now()}`,
      label: newPreset.label.trim() || `${newPreset.from.trim()} ↔ ${newPreset.to.trim()}`,
      from: newPreset.from.trim(),
      to: newPreset.to.trim(),
      trainNo: newPreset.trainNo?.trim() || '',
      depTime: newPreset.depTime || '06:00',
      arrTime: newPreset.arrTime || '10:30',
      returnTrainNo: newPreset.returnTrainNo?.trim() || '',
      returnDepTime: newPreset.returnDepTime || '16:00',
      returnArrTime: newPreset.returnArrTime || '20:30',
      purpose: newPreset.purpose?.trim() || 'Official Duty',
    };
    const next = [item, ...savedRoutes].slice(0, 20);
    await persistRoutes(next);
    setNewPreset({
      label: '',
      from: '',
      to: '',
      trainNo: '',
      depTime: '06:00',
      arrTime: '10:30',
      returnTrainNo: '',
      returnDepTime: '16:00',
      returnArrTime: '20:30',
      purpose: 'Official Duty',
    });
    setShowPresetForm(false);
    toast.success(`Saved route preset: ${item.label}`);
  };

  const handleInsertPreset = (preset: SavedRoutePreset) => {
    const dt = presetDate ? presetDate.split('-').reverse().join('/') : new Date().toLocaleDateString('en-GB');
    const lines = [
      `On ${dt}: Left ${preset.from} at ${preset.depTime || '06:00'}${preset.trainNo ? ` by Train ${preset.trainNo}` : ''} to ${preset.to}, arrived ${preset.arrTime || '10:30'}. Purpose: ${preset.purpose || 'Official Duty'}.`,
      `Return on ${dt}: Departed ${preset.to} at ${preset.returnDepTime || '16:00'}${preset.returnTrainNo ? ` by Train ${preset.returnTrainNo}` : ''} to ${preset.from}, arrived ${preset.returnArrTime || '20:30'}.`,
    ].join('\n');
    setField('manualDetails', profile.manualDetails.trim() ? `${profile.manualDetails.trim()}\n\n${lines}` : lines);
    toast.success(`Inserted ${preset.label} for ${dt}!`);
  };

  const toggleVoiceDictation = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast.error('Voice dictation is not supported in this browser. Please use Chrome/Edge.');
      return;
    }
    const recog = new SR();
    recog.lang = voiceLang;
    recog.continuous = true;
    recog.interimResults = false;
    recog.onresult = (event: any) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) chunk += `${event.results[i][0].transcript} `;
      }
      if (chunk.trim()) {
        setProfile((p) => ({
          ...p,
          manualDetails: p.manualDetails.trim() ? `${p.manualDetails.trim()} ${chunk.trim()}` : chunk.trim(),
        }));
      }
    };
    recog.onerror = () => setListening(false);
    recog.onend = () => setListening(false);
    recognitionRef.current = recog;
    recog.start();
    setListening(true);
    toast.success(`Listening (${voiceLang === 'hi-IN' ? 'Hindi' : 'English'})… speak your journey details.`);
  };

  const handleUpdateBillStatus = async (
    billId: string,
    patch: { billStatus?: HistoryItem['billStatus']; voucherNo?: string }
  ) => {
    setHistory((prev) => prev.map((b) => (b._id === billId ? { ...b, ...patch } : b)));
    const { ok, data } = await apiFetch(`/api/ta/history/${billId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (ok) toast.success('Bill lifecycle status updated.');
    else toast.error(data?.message || 'Could not update status.');
  };

  const handleExtractAI = async () => {
    if (!profile.manualDetails.trim() && docs.length === 0) {
      toast.error('Please enter journey details or attach ticket/order files first.');
      return;
    }
    setGenerating(true);
    try {
      const fd = new FormData();
      Object.entries(profile).forEach(([k, v]) => {
        if (k === 'billFormatPreference') fd.append('billFormat', String(v || 'GA31'));
        else fd.append(k, String(v || ''));
      });
      docs.forEach((f) => fd.append('documents', f));

      const headers: Record<string, string> = {};
      const token = getAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/ta/preview', { method: 'POST', headers, body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || 'Extraction failed.');

      setTaRows(Array.isArray(data?.travelData?.ta_bill) ? data.travelData.ta_bill : []);
      setContRows(Array.isArray(data?.travelData?.contingency_bill) ? data.travelData.contingency_bill : []);
      if (data?.summary) setServerSummary(data.summary);
      setWarningsConfirmed(false);
      setHasPreview(true);
      setStep(4);
      toast.success('TA & Contingency rows calculated! Review, edit & download.');
    } catch (err: any) {
      toast.error(err?.message || 'Could not process journey details.');
    } finally {
      setGenerating(false);
    }
  };

  const handleBuildManually = () => {
    if (taRows.length === 0) {
      setTaRows([
        {
          date: new Date().toLocaleDateString('en-GB'),
          trainNo: '',
          departureTime: '08:00',
          arrivalTime: '14:00',
          from: profile.headquarter || '',
          to: '',
          absenceHours: 12,
          baseRate,
          taPercentage: '70%',
          amount: Math.round(baseRate * 0.7),
          objectOfJourney: 'Official Duty',
        },
      ]);
    }
    if (contRows.length === 0) {
      setContRows([{ date: new Date().toLocaleDateString('en-GB'), particulars: 'Auto from station to office', km: 5, rate: 15, amount: 75 }]);
    }
    setHasPreview(true);
    setStep(4);
  };

  const handleDownload = async (format: 'xlsx' | 'pdf' | 'zip') => {
    setDownloading(format);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = getAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      // When exporting ZIP, attach up to 5 uploaded receipt files (<=1.5 MB each) inside Receipts/
      let receiptAttachments: Array<{ name: string; dataBase64: string }> | undefined;
      if (format === 'zip' && docs.length > 0) {
        const toB64 = (file: File) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('read failed'));
            reader.readAsDataURL(file);
          });
        const picked = docs.filter((f) => f.size <= 1.5 * 1024 * 1024).slice(0, 5);
        if (picked.length > 0) {
          receiptAttachments = await Promise.all(
            picked.map(async (f) => ({ name: f.name, dataBase64: await toB64(f) }))
          );
        }
      }

      const res = await fetch('/api/ta/render', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          profile,
          travelData: { ta_bill: taRows, contingency_bill: contRows },
          taAdvance,
          previousPayments,
          confirmWarnings: validationWarnings.length === 0 ? true : warningsConfirmed,
          format,
          billFormat: profile.billFormatPreference,
          receiptAttachments,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        if (res.status === 409) {
          toast.error('Please tick the warning confirmation box after reviewing period/duplicate alerts.');
          return;
        }
        throw new Error(err?.message || 'Download failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safe = (profile.employeeName || 'Generated').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 36);
      a.download = `TA_Bill_${profile.billFormatPreference}_${safe}.${format}`;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      a.remove();
      toast.success(
        format === 'zip'
          ? 'Downloaded ZIP (Excel + PDF)!'
          : `Downloaded ${format.toUpperCase()} (${profile.billFormatPreference === 'WR' ? 'Western Railway' : 'G.A. 31'})!`
      );
      if (user) loadHistory();
    } catch (err: any) {
      toast.error(err?.message || 'Could not download file.');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadCSV = () => {
    const esc = (v: any) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const toCsv = (h: string[], rows: any[][]) => [h, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    const csv = `TA BILL (${profile.billFormatPreference})\n${toCsv(
      ['Date', 'Train No', 'Dep', 'Arr', 'From', 'To', 'Hrs', 'TA %', 'Amount (Rs)', 'Object of Journey'],
      taRows.map((r) => [r.date, r.trainNo, r.departureTime, r.arrivalTime, r.from, r.to, r.absenceHours, r.taPercentage, r.amount, r.objectOfJourney])
    )}\n\nCONTINGENCY BILL\n${toCsv(
      ['Date', 'Particulars', 'KM', 'Rate', 'Amount (Rs)'],
      contRows.map((r) => [r.date, r.particulars, r.km ?? '', r.rate ?? '', r.amount])
    )}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TA_Bill_${(profile.employeeName || 'Generated').replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV downloaded!');
  };

  const handleCopyClaimSummary = async () => {
    const fmt = (n: number) =>
      `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const lines = [
      `IRMutual TA & Contingency Summary (${profile.billFormatPreference === 'WR' ? 'Western Railway' : 'G.A. 31'})`,
      `Employee: ${profile.employeeName || '—'} | HQ: ${profile.headquarter || '—'}`,
      `Pay Level: ${profile.payLevel} (₹${baseRate}/day) | Month: ${profile.monthYear || '—'}`,
      `TA Claim (${taRows.length} rows): ${fmt(taTotal)}`,
      `Contingency (${contRows.length} rows): ${fmt(contTotal)}`,
      `Gross Total: ${fmt(grossTotal)}`,
      ...(totalDeductions > 0 ? [`Less Advance/Paid: ${fmt(totalDeductions)}`] : []),
      recoveryAmount > 0
        ? `Recovery Due: ${fmt(recoveryAmount)}`
        : `Net Payable: ${fmt(netPayable)} (${netWords})`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Claim summary copied for WhatsApp / Clerk!');
    } catch {
      toast.error('Clipboard permission denied. Please copy manually.');
    }
  };

  const handleHistoryDownload = async (bill: HistoryItem, format: 'xlsx' | 'pdf' | 'zip') => {
    const headers: Record<string, string> = {};
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const res = await fetch(`/api/ta/history/${bill._id}/file?format=${format}`, { headers });
      if (!res.ok) throw new Error('Could not rebuild saved bill.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TA_Bill_${bill.billFormat}_${(bill.employeeName || 'Saved').replace(/\s+/g, '_')}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${format.toUpperCase()}!`);
    } catch (e: any) {
      toast.error(e?.message || 'Download failed.');
    }
  };

  const handleDeleteHistory = async (id: string) => {
    const { ok } = await apiFetch(`/api/ta/history/${id}`, { method: 'DELETE' });
    if (ok) {
      setHistory((prev) => prev.filter((b) => b._id !== id));
      toast.success('Deleted from history.');
    }
  };

  const handleCheckTrain = async (overrideNo?: string, overrideDate?: string) => {
    const tn = (overrideNo ?? trainNo).trim();
    const dt = overrideDate ?? (trainDate ? trainDate.split('-').reverse().join('-') : '');
    if (!tn || !dt) {
      toast.error('Enter both Train Number and Journey Date.');
      return;
    }
    setTrainLoading(true);
    setTrainResult(null);
    try {
      const { ok, data } = await apiFetch(`/api/ta/train-status?trainNo=${encodeURIComponent(tn)}&date=${encodeURIComponent(dt)}`);
      if (!ok) throw new Error(data?.message || 'Could not fetch train timetable.');
      setTrainResult(data.data);
      const next = [{ trainNo: tn, date: dt, name: data.data?.trainName }, ...recentTrains.filter((r) => !(r.trainNo === tn && r.date === dt))].slice(0, 5);
      setRecentTrains(next);
      localStorage.setItem(RECENT_TRAINS_KEY, JSON.stringify(next));
    } catch (e: any) {
      toast.error(e?.message || 'Timetable lookup failed.');
    } finally {
      setTrainLoading(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = histQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter((b) => `${b.employeeName} ${b.monthYear} ${b.pfNo} ${b.billFormat}`.toLowerCase().includes(q));
  }, [history, histQuery]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Dedicated Workspace Banner */}
      <div className="obsidian-vault rounded-3xl p-5 sm:p-7 text-[#FBF8F3] shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onBackToMutual}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-200 hover:text-white cursor-pointer"
            >
              <ArrowLeft size={13} /> {lang === 'hi' ? 'म्यूचुअल ट्रांसफर पर वापस जाएँ' : 'Back to Mutual Transfer'}
            </button>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-11 h-11 rounded-2xl bg-white/12 border border-white/15 flex items-center justify-center shrink-0">
                <FileSpreadsheet size={22} className="text-emerald-300" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
                  TA &amp; Contingency Bill Studio
                </h1>
                <p className="text-xs sm:text-sm text-teal-100/80">
                  Official 7th CPC Travelling Allowance (G.A. 31 &amp; Western Railway) — Excel, PDF &amp; ZIP Automator
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-3 py-1.5 rounded-full bg-white/10 border border-white/15 font-mono text-[11px] font-bold text-emerald-200">
              {profile.billFormatPreference === 'WR' ? 'WR FORMAT' : 'G.A. 31 FORMAT'}
            </span>
            <span className="px-3 py-1.5 rounded-full bg-[#C85A26]/90 font-mono text-[11px] font-bold text-white">
              DA ≥50% • ₹{baseRate}/day
            </span>
          </div>
        </div>

        {/* Workspace Internal Tab Switcher (hidden on xl where top bar controls tabs) */}
        <div className={cn('mt-5 flex flex-wrap gap-2', onSubTabChange && 'xl:hidden')}>
          {([
            ['generator', 'Generate TA & Contingency', FileSpreadsheet],
            ['calendar', 'Monthly Calendar', CalendarDays],
            ['history', `Saved History${history.length ? ` (${history.length})` : ''}`, Clock],
            ['train-status', 'Train Timetable Check', Train],
            ['rules', '7th CPC TA Rates & Rules', BookOpen],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStudioTab(id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
                studioTab === id
                  ? 'bg-[#FBF8F3] text-[#0A2E2E] shadow-sm'
                  : 'bg-white/10 text-teal-50 hover:bg-white/20'
              )}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* ================= TAB 1: GENERATOR ================= */}
      {studioTab === 'generator' && (
        <div className="space-y-5">
          {/* 4-Step Progress Bar */}
          <div className="glass-layer-1 rounded-2xl p-4">
            <div className="grid grid-cols-4 gap-2">
              {[
                [1, 'Profile & Format'],
                [2, 'Journey & Auto'],
                [3, 'Attachments'],
                [4, 'Edit & Download'],
              ].map(([num, lbl]) => (
                <button
                  key={num as number}
                  type="button"
                  onClick={() => setStep(num as number)}
                  className={cn(
                    'flex items-center justify-center sm:justify-start gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                    step === num
                      ? 'bg-[#0A2E2E] text-white dark:bg-teal-600'
                      : step > (num as number)
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-[#F3EFE7]/70 dark:bg-white/5 text-[#5C625F]'
                  )}
                >
                  <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-[10px] font-extrabold shrink-0">
                    {step > (num as number) ? <CheckCircle2 size={12} /> : num}
                  </span>
                  <span className="hidden sm:inline truncate">{lbl}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="glass-layer-1 rounded-3xl p-5 sm:p-7 space-y-6">
            {/* Step 1 */}
            {step === 1 && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white">
                      Step 1: Employee Profile &amp; Official Bill Format
                    </h2>
                    <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5">
                      Auto-filled from your IRMutual account. Save defaults once to skip re-typing every month.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveDefaults}
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D6B5E] hover:bg-[#0A574D] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {savingProfile ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                    Save Profile Defaults
                  </button>
                </div>

                {/* Format Switch */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {([
                    ['GA31', 'Standard Indian Railways (G.A. 31)', 'Bilingual Hindi/English TA Journal + Contingency Sheet (G 37 F/R4)'],
                    ['WR', 'Western Railway (WR Format)', 'Dedicated WR TA Journal with Bill Unit header + 100%/70%/30% summary'],
                  ] as const).map(([fmt, title, desc]) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setField('billFormatPreference', fmt)}
                      className={cn(
                        'p-4 rounded-2xl border text-left transition-all cursor-pointer',
                        profile.billFormatPreference === fmt
                          ? 'bg-[#E4F2ED] dark:bg-teal-950/50 border-[#0D6B5E] ring-1 ring-[#0D6B5E]'
                          : 'bg-white/70 dark:bg-white/[0.03] border-[#0A2E2E]/12 dark:border-white/10 hover:border-[#0D6B5E]/50'
                      )}
                    >
                      <div className="font-bold text-sm text-[#0A2E2E] dark:text-white flex items-center justify-between">
                        {title}
                        {profile.billFormatPreference === fmt && <CheckCircle2 size={16} className="text-[#0D6B5E]" />}
                      </div>
                      <div className="text-[11px] text-[#5C625F] dark:text-[#98A29E] mt-1">{desc}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    ['employeeName', 'Employee Name *', 'text', 'e.g. Ramesh Kumar'],
                    ['basicPay', 'Basic Pay (₹) *', 'number', 'e.g. 35400'],
                    ['designation', 'Designation *', 'text', 'e.g. ALP / Trackman'],
                    ['department', 'Department *', 'text', 'e.g. Mechanical'],
                    ['appointmentDate', 'Date of Appointment', 'date', ''],
                    ['pfNo', 'PF / PRAN No. *', 'text', 'e.g. 24429801234'],
                    ['ticketNo', 'T.No. (Ticket No.)', 'text', 'e.g. 2909'],
                    ['passNo', 'Pass / UPN No.', 'text', 'e.g. UPN 35559998'],
                    ['headquarter', 'Headquarter (HQ) *', 'text', 'e.g. Surat / Kota'],
                    ['monthYear', 'Month & Year *', 'month', ''],
                  ].map(([k, lbl, type, ph]) => (
                    <div key={k} className="space-y-1">
                      <label className="text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] uppercase tracking-wide">{lbl}</label>
                      <input
                        type={type}
                        value={profile[k as keyof TAFormProfile]}
                        onChange={(e) => setField(k as keyof TAFormProfile, e.target.value)}
                        placeholder={ph}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#0A2E2E]/15 dark:border-white/15 bg-white dark:bg-black/25 text-sm outline-none focus:border-[#0D6B5E]"
                      />
                    </div>
                  ))}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] uppercase tracking-wide">
                      Pay Level * <span className="text-[#0D6B5E] ml-1">(₹{baseRate}/day)</span>
                    </label>
                    <select
                      value={profile.payLevel}
                      onChange={(e) => setField('payLevel', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#0A2E2E]/15 dark:border-white/15 bg-white dark:bg-black/25 text-sm font-semibold outline-none focus:border-[#0D6B5E]"
                    >
                      {PAY_LEVEL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} — ₹{opt.rate}/day
                        </option>
                      ))}
                    </select>
                  </div>
                  {profile.billFormatPreference === 'WR' && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] uppercase tracking-wide">
                        Bill Unit (WR)
                      </label>
                      <input
                        value={profile.billUnit}
                        onChange={(e) => setField('billUnit', e.target.value)}
                        placeholder="e.g. 822102"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#0A2E2E]/15 dark:border-white/15 bg-white dark:bg-black/25 text-sm font-mono outline-none focus:border-[#0D6B5E]"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 2 */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white">
                      Step 2: Journey &amp; Contingency Details
                    </h2>
                    <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5">
                      Write train journeys, night stays, AND local auto/bus/taxi expenses together — they are automatically split into TA &amp; Contingency tables.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex items-center rounded-xl border border-[#0A2E2E]/15 bg-white dark:bg-black/25 overflow-hidden">
                      <button
                        type="button"
                        onClick={toggleVoiceDictation}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors',
                          listening
                            ? 'bg-rose-600 text-white animate-pulse'
                            : 'text-[#0A2E2E] dark:text-teal-200 hover:bg-[#E4F2ED]'
                        )}
                      >
                        {listening ? <MicOff size={13} /> : <Mic size={13} />}
                        <span>{listening ? 'Stop' : 'Speak'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoiceLang((l) => (l === 'en-IN' ? 'hi-IN' : 'en-IN'))}
                        className="px-2 py-1.5 text-[10px] font-mono font-bold border-l border-[#0A2E2E]/12 text-[#5C625F] cursor-pointer"
                        title="Toggle voice language"
                      >
                        {voiceLang === 'hi-IN' ? 'HI' : 'EN'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPresetForm((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-[#FAEBE2] text-[#9A3F16] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <Bookmark size={12} /> Route Presets
                    </button>
                    <button
                      type="button"
                      onClick={() => setField('manualDetails', SAMPLE_JOURNEY)}
                      className="px-3 py-1.5 rounded-xl bg-[#E4F2ED] text-[#0A2E2E] text-xs font-bold cursor-pointer hover:bg-[#d3eae2]"
                    >
                      Load Sample
                    </button>
                    {profile.manualDetails && (
                      <button
                        type="button"
                        onClick={() => {
                          setField('manualDetails', '');
                          localStorage.removeItem(DRAFT_KEY);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Saved Route Presets Panel */}
                {(savedRoutes.length > 0 || showPresetForm) && (
                  <div className="p-3.5 rounded-2xl bg-[#F7F3EC] dark:bg-white/[0.04] border border-[#0A2E2E]/10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#9A3F16] dark:text-amber-300 flex items-center gap-1.5">
                        <Bookmark size={12} /> 1-Click Saved Route Presets
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          value={presetDate}
                          onChange={(e) => setPresetDate(e.target.value)}
                          className="px-2 py-1 rounded-lg border border-[#0A2E2E]/15 bg-white dark:bg-black/25 text-[11px] font-mono outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPresetForm((v) => !v)}
                          className="text-[11px] font-bold text-[#0A2E2E] dark:text-teal-200 underline cursor-pointer"
                        >
                          {showPresetForm ? 'Hide Form' : '+ Add Preset'}
                        </button>
                      </div>
                    </div>

                    {savedRoutes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {savedRoutes.map((rt) => (
                          <div key={rt.id} className="inline-flex items-center rounded-full bg-white dark:bg-white/10 border border-[#C85A26]/25 overflow-hidden text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() => handleInsertPreset(rt)}
                              className="px-2.5 py-1 text-[#0A2E2E] dark:text-white hover:bg-[#FAEBE2] cursor-pointer"
                              title={`Insert ${rt.from} ↔ ${rt.to} for ${presetDate}`}
                            >
                              + {rt.label}
                            </button>
                            <button
                              type="button"
                              onClick={() => persistRoutes(savedRoutes.filter((x) => x.id !== rt.id))}
                              className="pr-2 pl-1 py-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              aria-label="Remove preset"
                            >
                              <X size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {showPresetForm && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#0A2E2E]/10">
                        <input value={newPreset.label} onChange={(e) => setNewPreset((p) => ({ ...p, label: e.target.value }))} placeholder="Label (e.g. BVP-ADI)" className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none" />
                        <input value={newPreset.from} onChange={(e) => setNewPreset((p) => ({ ...p, from: e.target.value }))} placeholder="From Station *" className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none" />
                        <input value={newPreset.to} onChange={(e) => setNewPreset((p) => ({ ...p, to: e.target.value }))} placeholder="To Station *" className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none" />
                        <input value={newPreset.trainNo} onChange={(e) => setNewPreset((p) => ({ ...p, trainNo: e.target.value }))} placeholder="Out Train No." className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none" />
                        <input type="time" value={newPreset.depTime} onChange={(e) => setNewPreset((p) => ({ ...p, depTime: e.target.value }))} className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none" />
                        <input type="time" value={newPreset.arrTime} onChange={(e) => setNewPreset((p) => ({ ...p, arrTime: e.target.value }))} className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none" />
                        <input value={newPreset.purpose} onChange={(e) => setNewPreset((p) => ({ ...p, purpose: e.target.value }))} placeholder="Purpose" className="px-2.5 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-xs outline-none" />
                        <button type="button" onClick={handleAddPreset} className="px-3 py-1.5 rounded-lg bg-[#C85A26] text-white text-xs font-bold cursor-pointer">
                          Save Preset
                        </button>
                      </div>
                    )}
                  </div>
                )}
                <textarea
                  rows={11}
                  value={profile.manualDetails}
                  onChange={(e) => setField('manualDetails', e.target.value)}
                  placeholder={SAMPLE_JOURNEY}
                  className="w-full px-4 py-3.5 rounded-2xl border border-[#0A2E2E]/15 dark:border-white/15 bg-white dark:bg-black/25 text-sm leading-relaxed outline-none focus:border-[#0D6B5E]"
                />
                <div className="text-[11px] text-[#0D6B5E] dark:text-teal-300 font-semibold flex items-center gap-1.5">
                  <Save size={12} /> Draft auto-saved locally in your browser.
                </div>
              </div>
            )}

            {/* Step 3 */}
            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white">
                    Step 3: Attach Tickets, Duty Orders &amp; Receipts (Optional)
                  </h2>
                  <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5">
                    Upload up to {MAX_DOCS} images or PDFs (train tickets, office orders, auto/taxi bills).
                  </p>
                </div>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-[#0D6B5E]/35 rounded-2xl p-10 text-center cursor-pointer bg-[#F7F2EA]/70 dark:bg-white/[0.03] hover:border-[#0D6B5E] transition-colors"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files || []);
                      setDocs((prev) => [...prev, ...picked].slice(0, MAX_DOCS));
                      e.target.value = '';
                    }}
                  />
                  <Upload className="mx-auto text-[#0D6B5E] mb-2" size={30} />
                  <div className="font-bold text-sm text-[#0A2E2E] dark:text-white">
                    {docs.length > 0 ? `${docs.length} / ${MAX_DOCS} file(s) attached` : 'Click to upload tickets or office orders'}
                  </div>
                  <div className="text-xs text-[#5C625F] mt-1">JPG, PNG, WEBP, PDF supported • Max 10 MB per file</div>
                </div>
                {docs.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {docs.map((f, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-white/5 border border-[#0A2E2E]/10 text-xs">
                        <span className="truncate font-medium flex items-center gap-1.5">
                          <FileText size={13} className="text-[#0D6B5E] shrink-0" /> {f.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDocs((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Step 4 */}
            {step === 4 && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white">
                      Step 4: Generate, Edit &amp; Download Official Bill
                    </h2>
                    <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5">
                      Format: <strong>{profile.billFormatPreference === 'WR' ? 'Western Railway' : 'Standard G.A. 31'}</strong> • Level {profile.payLevel} (₹{baseRate}/day)
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExtractAI}
                      disabled={generating}
                      className="btn-shimmer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                      {generating ? 'Calculating…' : 'Calculate TA & Contingency'}
                    </button>
                    <button
                      type="button"
                      onClick={handleBuildManually}
                      className="glass-chip inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-[#0A2E2E] dark:text-white cursor-pointer"
                    >
                      <Plus size={14} /> Build Manually
                    </button>
                  </div>
                </div>

                {!hasPreview ? (
                  <TAPreCalculateReviewCard
                    profile={profile}
                    docs={docs}
                    baseRate={baseRate}
                    generating={generating}
                    onEditStep={(s) => setStep(s)}
                    onLoadSample={() => {
                      setField('manualDetails', SAMPLE_JOURNEY);
                      toast.success('Sample journey loaded! Click Calculate TA & Contingency.');
                    }}
                    onCalculate={handleExtractAI}
                    onBuildManual={handleBuildManually}
                  />
                ) : (
                  <div className="space-y-5">
                    {/* Export Buttons Bar + Edit/Sheet Preview Toggle */}
                    <div className="flex flex-wrap items-center gap-2 p-3.5 rounded-2xl bg-[#F7F2EA] dark:bg-white/[0.04] border border-[#0A2E2E]/10">
                      <div className="inline-flex rounded-xl bg-white dark:bg-black/30 p-0.5 border border-[#0A2E2E]/12 mr-auto">
                        <button
                          type="button"
                          onClick={() => setStep4View('edit')}
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors',
                            step4View === 'edit'
                              ? 'bg-[#0A2E2E] text-white'
                              : 'text-[#5C625F] hover:text-[#0A2E2E] dark:text-slate-300'
                          )}
                        >
                          Edit Rows
                        </button>
                        <button
                          type="button"
                          onClick={() => setStep4View('sheet')}
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors',
                            step4View === 'sheet'
                              ? 'bg-[#0A2E2E] text-white'
                              : 'text-[#5C625F] hover:text-[#0A2E2E] dark:text-slate-300'
                          )}
                        >
                          Official Sheet Preview
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(downloading)}
                        onClick={() => handleDownload('xlsx')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {downloading === 'xlsx' ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />} Excel (.xlsx)
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(downloading)}
                        onClick={() => handleDownload('pdf')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {downloading === 'pdf' ? <Loader2 size={13} className="animate-spin" /> : <Printer size={13} />} PDF
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(downloading)}
                        onClick={() => handleDownload('zip')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {downloading === 'zip' ? <Loader2 size={13} className="animate-spin" /> : <FolderArchive size={13} />} ZIP (Both)
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCSV}
                        className="glass-chip inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[#0A2E2E] dark:text-white cursor-pointer"
                      >
                        <Download size={13} /> CSV
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyClaimSummary}
                        className="glass-chip inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[#0D6B5E] dark:text-teal-300 cursor-pointer"
                        title="Copy summary for WhatsApp or Dealing Clerk"
                      >
                        <Copy size={13} /> Copy Summary
                      </button>
                    </div>

                    {step4View === 'sheet' && (
                      <TAOfficialSheetPreview
                        profile={profile}
                        taRows={taRows}
                        contRows={contRows}
                        taTotal={taTotal}
                        contTotal={contTotal}
                        grossTotal={grossTotal}
                        totalDeductions={totalDeductions}
                        netPayable={netPayable}
                        recoveryAmount={recoveryAmount}
                        taWords={taWords}
                        contWords={contWords}
                        netWords={netWords}
                      />
                    )}

                    {step4View === 'edit' && (
                    <>
                    {/* Editable TA Bill Table */}
                    <div className="rounded-2xl border border-[#0A2E2E]/12 dark:border-white/10 overflow-hidden bg-white dark:bg-[#0f1616]">
                      <div className="px-4 py-2.5 bg-[#0A2E2E] text-white flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wider">TA Bill Rows ({taRows.length})</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const { ok, data } = await apiFetch('/api/ta/recalculate', {
                                method: 'POST',
                                body: JSON.stringify({ profile, taRows, contingencyRows: contRows, taAdvance, previousPayments }),
                              });
                              if (ok && Array.isArray(data?.taRows)) {
                                setTaRows(data.taRows);
                                if (data.summary) setServerSummary(data.summary);
                                toast.success('TA hours, % & amounts recalculated from actual HQ absence!');
                              } else {
                                toast.error(data?.message || 'Could not recalculate TA rows.');
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-600/80 hover:bg-emerald-600 px-2.5 py-1 rounded-lg cursor-pointer"
                            title="Recompute HQ absence hours & TA% deterministically from timestamps"
                          >
                            <Sparkles size={11} /> Recalculate TA%
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTaRows((p) => [
                                ...p,
                                { date: '', trainNo: '', departureTime: '-', arrivalTime: '-', from: '', to: '', absenceHours: 0, baseRate, taPercentage: '100%', amount: baseRate, objectOfJourney: '' },
                              ])
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-bold bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg cursor-pointer"
                          >
                            <Plus size={12} /> Add Row
                          </button>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-[#F7F2EA] dark:bg-white/5 text-[10px] uppercase font-bold text-[#5C625F]">
                            <tr>
                              <th className="p-2 text-left">Date</th>
                              <th className="p-2 text-left">Train</th>
                              <th className="p-2 text-center">Dep</th>
                              <th className="p-2 text-center">Arr</th>
                              <th className="p-2 text-left">From</th>
                              <th className="p-2 text-left">To</th>
                              <th className="p-2 text-right">Hrs</th>
                              <th className="p-2 text-center">TA %</th>
                              <th className="p-2 text-right">Amt (₹)</th>
                              <th className="p-2 text-left min-w-[160px]">Object of Journey</th>
                              <th className="p-2 w-8" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {taRows.map((row, idx) => (
                              <tr key={idx}>
                                <td className="p-1"><input value={row.date} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, date: e.target.value } : x)))} className="w-20 px-1.5 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent outline-none" /></td>
                                <td className="p-1"><input value={row.trainNo} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, trainNo: e.target.value } : x)))} className="w-16 px-1.5 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent outline-none" /></td>
                                <td className="p-1"><input value={row.departureTime} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, departureTime: e.target.value } : x)))} className="w-12 px-1 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent text-center outline-none" /></td>
                                <td className="p-1"><input value={row.arrivalTime} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, arrivalTime: e.target.value } : x)))} className="w-12 px-1 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent text-center outline-none" /></td>
                                <td className="p-1"><input value={row.from} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, from: e.target.value } : x)))} className="w-24 px-1.5 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent outline-none" /></td>
                                <td className="p-1"><input value={row.to} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, to: e.target.value } : x)))} className="w-24 px-1.5 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent outline-none" /></td>
                                <td className="p-1"><input type="number" value={row.absenceHours} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, absenceHours: parseFloat(e.target.value) || 0 } : x)))} className="w-12 px-1 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent text-right outline-none" /></td>
                                <td className="p-1"><input value={row.taPercentage} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, taPercentage: e.target.value } : x)))} className="w-12 px-1 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent text-center outline-none" /></td>
                                <td className="p-1"><input type="number" value={row.amount} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, amount: parseFloat(e.target.value) || 0 } : x)))} className="w-16 px-1 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent text-right font-bold outline-none" /></td>
                                <td className="p-1"><input value={row.objectOfJourney} onChange={(e) => setTaRows((p) => p.map((x, i) => (i === idx ? { ...x, objectOfJourney: e.target.value } : x)))} className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 bg-transparent outline-none" /></td>
                                <td className="p-1"><button type="button" onClick={() => setTaRows((p) => p.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"><Trash2 size={13} /></button></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Editable Contingency Table */}
                    <div className="rounded-2xl border border-[#C85A26]/25 overflow-hidden bg-white dark:bg-[#0f1616]">
                      <div className="px-4 py-2.5 bg-[#C85A26] text-white flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider">Contingency (Conveyance) Rows ({contRows.length})</span>
                        <button
                          type="button"
                          onClick={() => setContRows((p) => [...p, { date: '', particulars: '', km: '', rate: 15, amount: 0 }])}
                          className="inline-flex items-center gap-1 text-[11px] font-bold bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg cursor-pointer"
                        >
                          <Plus size={12} /> Add Row
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-[#FAEBE2]/60 dark:bg-white/5 text-[10px] uppercase font-bold text-[#9A3F16] dark:text-amber-300">
                            <tr>
                              <th className="p-2 text-left">Date</th>
                              <th className="p-2 text-left min-w-[200px]">Particulars</th>
                              <th className="p-2 text-left">Category</th>
                              <th className="p-2 text-left">Receipt #</th>
                              <th className="p-2 text-right">KM</th>
                              <th className="p-2 text-right">Rate</th>
                              <th className="p-2 text-right">Amount (₹)</th>
                              <th className="p-2 w-8" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-orange-100 dark:divide-white/5">
                            {contRows.map((row, idx) => (
                              <tr key={idx}>
                                <td className="p-1"><input value={row.date} onChange={(e) => setContRows((p) => p.map((x, i) => (i === idx ? { ...x, date: e.target.value } : x)))} className="w-24 px-1.5 py-1 rounded border border-transparent hover:border-orange-300 bg-transparent outline-none" /></td>
                                <td className="p-1"><input value={row.particulars} onChange={(e) => setContRows((p) => p.map((x, i) => (i === idx ? { ...x, particulars: e.target.value } : x)))} className="w-full px-1.5 py-1 rounded border border-transparent hover:border-orange-300 bg-transparent outline-none" /></td>
                                <td className="p-1">
                                  <select value={row.category || ''} onChange={(e) => setContRows((p) => p.map((x, i) => (i === idx ? { ...x, category: (e.target.value || undefined) as any } : x)))} className="text-[11px] bg-transparent border border-transparent hover:border-orange-300 rounded px-1 py-1 outline-none" title="Expense category (fixed office items do not require KM/Rate)">
                                    <option value="">Auto-detect</option>
                                    <option value="local_conveyance">Conveyance</option>
                                    <option value="fixed_office">Office (Fixed)</option>
                                    <option value="lodging">Lodging</option>
                                    <option value="other">Other</option>
                                  </select>
                                </td>
                                <td className="p-1"><input value={row.receiptNo ?? ''} placeholder="Opt." onChange={(e) => setContRows((p) => p.map((x, i) => (i === idx ? { ...x, receiptNo: e.target.value } : x)))} className="w-20 px-1.5 py-1 rounded border border-transparent hover:border-orange-300 bg-transparent outline-none" /></td>
                                <td className="p-1"><input value={row.km ?? ''} onChange={(e) => setContRows((p) => p.map((x, i) => (i === idx ? { ...x, km: e.target.value } : x)))} className="w-12 px-1 py-1 rounded border border-transparent hover:border-orange-300 bg-transparent text-right outline-none" /></td>
                                <td className="p-1"><input value={row.rate ?? ''} onChange={(e) => setContRows((p) => p.map((x, i) => (i === idx ? { ...x, rate: e.target.value } : x)))} className="w-12 px-1 py-1 rounded border border-transparent hover:border-orange-300 bg-transparent text-right outline-none" /></td>
                                <td className="p-1"><input type="number" value={row.amount} onChange={(e) => setContRows((p) => p.map((x, i) => (i === idx ? { ...x, amount: parseFloat(e.target.value) || 0 } : x)))} className="w-20 px-1 py-1 rounded border border-transparent hover:border-orange-300 bg-transparent text-right font-bold outline-none" /></td>
                                <td className="p-1"><button type="button" onClick={() => setContRows((p) => p.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"><Trash2 size={13} /></button></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    </>
                    )}

                    {/* Rule Metadata & Validation Panel */}
                    <div className="rounded-2xl border border-[#0A2E2E]/12 dark:border-white/10 bg-[#FBF8F3] dark:bg-white/[0.03] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-[#0A2E2E] dark:text-teal-200 flex items-center gap-1.5">
                          <Info size={14} /> Rule Basis:{' '}
                          <span className="font-mono font-bold">
                            {serverSummary?.ruleMetadata?.status === 'RULE_VERIFICATION_REQUIRED'
                              ? 'RULE VERIFICATION REQUIRED'
                              : serverSummary?.ruleMetadata?.ruleId || 'RBE-35-2024-DA50'}
                          </span>
                        </span>
                        {serverSummary?.ruleMetadata?.effectiveFrom && (
                          <span className="text-[11px] text-[#5C625F] dark:text-[#98A29E]">
                            Effective {serverSummary.ruleMetadata.effectiveFrom} • Base ₹{serverSummary.ruleMetadata.baseRate ?? baseRate}/day
                          </span>
                        )}
                      </div>

                      {validationErrors.length > 0 && (
                        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 space-y-1">
                          <div className="text-xs font-extrabold text-rose-800 dark:text-rose-200">
                            Errors to fix before export ({validationErrors.length}):
                          </div>
                          {validationErrors.map((e, i) => (
                            <div key={i} className="text-[11px] text-rose-700 dark:text-rose-300">• {e.message}</div>
                          ))}
                        </div>
                      )}

                      {validationWarnings.length > 0 && (
                        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 space-y-2">
                          <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                            Review Warnings ({validationWarnings.length}):
                          </div>
                          <ul className="space-y-1">
                            {validationWarnings.map((w, i) => (
                              <li key={i} className="text-[11px] text-amber-800 dark:text-amber-300">• {w.message}</li>
                            ))}
                          </ul>
                          {serverSummary?.validation?.duplicateReceipts?.length > 0 && (
                            <div className="text-[11px] font-bold text-amber-900 dark:text-amber-100">
                              Unique Contingency (excluding suspected duplicates): ₹{Number(serverSummary.contingencyUniqueTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} vs Raw Total: ₹{contTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </div>
                          )}
                          <label className="flex items-center gap-2 text-[11px] font-bold text-amber-900 dark:text-amber-100 cursor-pointer pt-1">
                            <input
                              type="checkbox"
                              checked={warningsConfirmed}
                              onChange={(e) => setWarningsConfirmed(e.target.checked)}
                              className="accent-amber-600 w-3.5 h-3.5"
                            />
                            I have reviewed these period/duplicate warnings and confirm export.
                          </label>
                        </div>
                      )}

                      {/* TA Advance & Previous Payments */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C625F] mb-1">
                            TA Advance Already Received (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={taAdvance || ''}
                            placeholder="0"
                            onChange={(e) => setTaAdvance(Math.max(0, parseFloat(e.target.value) || 0))}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/15 text-xs font-mono outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C625F] mb-1">
                            Previous Payments / Adjustments (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={previousPayments || ''}
                            placeholder="0"
                            onChange={(e) => setPreviousPayments(Math.max(0, parseFloat(e.target.value) || 0))}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/15 text-xs font-mono outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Obsidian Vault Grand Total Summary */}
                    <div className="obsidian-vault rounded-2xl p-5 text-[#FBF8F3] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-teal-200">TA Total</div>
                        <div className="text-xl font-extrabold font-mono text-emerald-300 mt-1">
                          ₹{taTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-teal-200/80 italic mt-0.5">{taWords}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-teal-200">Contingency Total</div>
                        <div className="text-xl font-extrabold font-mono text-amber-300 mt-1">
                          ₹{contTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-teal-200/80 italic mt-0.5">{contWords}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-teal-200">Gross / Deductions</div>
                        <div className="text-xl font-extrabold font-mono text-white mt-1">
                          ₹{grossTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-teal-200/80 mt-0.5">
                          Less Advance/Paid: ₹{totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider text-teal-200">
                          {recoveryAmount > 0 ? 'Recovery Due' : 'Net Payable'}
                        </div>
                        <div className={cn('text-xl font-extrabold font-mono mt-1', recoveryAmount > 0 ? 'text-rose-300' : 'text-emerald-200')}>
                          ₹{(recoveryAmount > 0 ? recoveryAmount : netPayable).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-teal-200/80 italic mt-0.5">
                          {recoveryAmount > 0 ? 'Excess paid — review recovery' : netWords}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Wizard Nav */}
            <div className="pt-4 border-t border-[#0A2E2E]/10 dark:border-white/10 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="glass-chip px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={14} /> Back
              </button>
              {step < 4 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(4, s + 1))}
                  className="px-5 py-2.5 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {step === 3 ? 'Review & Calculate' : 'Next Step'} <ChevronRight size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: HISTORY ================= */}
      {studioTab === 'history' && (
        <div className="glass-layer-1 rounded-3xl p-5 sm:p-7 space-y-4">
          {!user ? (
            <div className="py-12 text-center space-y-3">
              <Lock size={34} className="mx-auto text-[#0D6B5E]" />
              <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white">
                Sign In to Access Saved TA Bill History
              </h2>
              <p className="text-xs text-[#5C625F] max-w-md mx-auto">
                Every Excel, PDF &amp; ZIP you generate while logged in is saved securely so you can re-download old monthly bills anytime.
              </p>
              <button
                type="button"
                onClick={() => onRequireAuth('login', 'Sign in to view and re-download your saved TA & Contingency bills.')}
                className="px-5 py-2.5 rounded-xl bg-[#0A2E2E] text-white text-xs font-bold cursor-pointer"
              >
                Sign In / Register Free
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white">
                  Saved TA &amp; Contingency Bills
                </h2>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-2.5 text-[#5C625F]" />
                  <input
                    value={histQuery}
                    onChange={(e) => setHistQuery(e.target.value)}
                    placeholder="Filter by month, PF, name..."
                    className="pl-8 pr-3 py-2 rounded-xl border border-[#0A2E2E]/15 dark:border-white/15 bg-white dark:bg-black/25 text-xs outline-none"
                  />
                </div>
              </div>
              {loadingHistory ? (
                <div className="py-10 text-center text-xs text-[#5C625F]"><Loader2 size={20} className="animate-spin mx-auto mb-2" />Loading history…</div>
              ) : filteredHistory.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#5C625F]">No saved TA bills yet. Generate your first Excel/PDF bill to see it here!</div>
              ) : (
                <div className="space-y-2.5">
                  {filteredHistory.map((b) => (
                    <div key={b._id} className="p-4 rounded-2xl bg-white dark:bg-white/[0.04] border border-[#0A2E2E]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-[#0A2E2E] dark:text-white">{b.employeeName || 'TA Bill'}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#E4F2ED] text-[#0A2E2E]">
                            {b.billFormat}
                          </span>
                          <span className="text-xs font-mono text-[#5C625F]">{b.monthYear}</span>
                        </div>
                        <div className="text-[11px] text-[#5C625F] mt-0.5">
                          TA ₹{(b.taAmount || 0).toLocaleString('en-IN')} + Cont ₹{(b.contingencyAmount || 0).toLocaleString('en-IN')} = <strong className="text-[#0A2E2E] dark:text-white">₹{(b.totalAmount || 0).toLocaleString('en-IN')}</strong> • {b.journeyCount} journey(s), {b.contingencyCount} local trip(s)
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          value={b.billStatus || 'Draft'}
                          onChange={(e) =>
                            handleUpdateBillStatus(b._id, {
                              billStatus: e.target.value as HistoryItem['billStatus'],
                            })
                          }
                          className="px-2 py-1.5 rounded-lg border border-[#0A2E2E]/15 bg-[#F7F3EC] dark:bg-black/30 text-[10.5px] font-bold outline-none"
                        >
                          <option value="Draft">Draft</option>
                          <option value="Submitted">Submitted</option>
                          <option value="Accounts Passed">Accounts Passed</option>
                          <option value="Credited">Credited</option>
                        </select>
                        <input
                          value={voucherDrafts[b._id] ?? b.voucherNo ?? ''}
                          onChange={(e) => setVoucherDrafts((prev) => ({ ...prev, [b._id]: e.target.value }))}
                          onBlur={() => {
                            const val = (voucherDrafts[b._id] ?? '').trim();
                            if (val !== (b.voucherNo || '')) {
                              handleUpdateBillStatus(b._id, { voucherNo: val });
                            }
                          }}
                          placeholder="CO7 / Voucher #"
                          className="w-28 px-2 py-1.5 rounded-lg border border-[#0A2E2E]/12 bg-white dark:bg-black/25 text-[10.5px] font-mono outline-none"
                        />
                        {b.hasSnapshot && (
                          <>
                            <button type="button" onClick={() => handleHistoryDownload(b, 'xlsx')} className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold cursor-pointer">Excel</button>
                            <button type="button" onClick={() => handleHistoryDownload(b, 'pdf')} className="px-2.5 py-1.5 rounded-lg bg-[#0A2E2E] text-white text-[11px] font-bold cursor-pointer">PDF</button>
                            <button type="button" onClick={() => handleHistoryDownload(b, 'zip')} className="px-2.5 py-1.5 rounded-lg bg-[#C85A26] text-white text-[11px] font-bold cursor-pointer">ZIP</button>
                          </>
                        )}
                        <button type="button" onClick={() => handleDeleteHistory(b._id)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer" title="Delete"><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ================= TAB: MONTHLY CALENDAR ================= */}
      {studioTab === 'calendar' && (
        <TAMonthlyCalendar
          monthYear={profile.monthYear}
          draftRows={taRows}
          history={history}
          baseRate={baseRate}
          onJumpToBuilder={() => {
            setStudioTab('generator');
            setStep(2);
          }}
        />
      )}

      {/* ================= TAB 3: TRAIN STATUS ================= */}
      {studioTab === 'train-status' && (
        <div className="glass-layer-1 rounded-3xl p-5 sm:p-7 space-y-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white flex items-center gap-2">
              <Train size={20} className="text-[#0D6B5E]" /> Train Timetable Check
            </h2>
            <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5">
              Check scheduled arrival/departure timings before entering TA hours.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input value={trainNo} onChange={(e) => setTrainNo(e.target.value)} placeholder="Train Number (e.g. 12933)" className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#0A2E2E]/15 bg-white dark:bg-black/25 text-sm outline-none" />
            <input type="date" value={trainDate} onChange={(e) => setTrainDate(e.target.value)} className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#0A2E2E]/15 bg-white dark:bg-black/25 text-sm outline-none" />
            <button type="button" disabled={trainLoading} onClick={() => handleCheckTrain()} className="px-5 py-2.5 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
              {trainLoading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Check Timetable
            </button>
          </div>
          {recentTrains.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {recentTrains.map((r, i) => (
                <button key={i} type="button" onClick={() => { setTrainNo(r.trainNo); handleCheckTrain(r.trainNo, r.date); }} className="glass-chip px-3 py-1 rounded-full text-[11px] font-bold text-[#0A2E2E] dark:text-teal-200 cursor-pointer">
                  {r.trainNo} {r.name ? `• ${r.name}` : ''} ({r.date})
                </button>
              ))}
            </div>
          )}
          {trainResult && (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <div className="font-bold text-base text-[#0A2E2E] dark:text-white">{trainResult.trainName || `Train ${trainResult.trainNo}`}</div>
                  <div className="text-xs text-[#5C625F]">{trainResult.date}</div>
                </div>
              </div>
              {trainResult.disclaimer && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  <Info size={14} className="shrink-0" /> {trainResult.disclaimer}
                </div>
              )}
              {Array.isArray(trainResult.stations) && trainResult.stations.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-[#0A2E2E]/10 bg-white dark:bg-[#0f1616]">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F7F2EA] dark:bg-white/5 text-[10px] uppercase font-bold text-[#5C625F]">
                      <tr>
                        <th className="p-2.5 text-left">Station</th>
                        <th className="p-2.5 text-center">Sch. Arr</th>
                        <th className="p-2.5 text-center">Sch. Dep</th>
                        <th className="p-2.5 text-center">Day</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {trainResult.stations.map((s: any, i: number) => (
                        <tr key={i}>
                          <td className="p-2.5 font-medium">{s.stationName} {s.stationCode ? `(${s.stationCode})` : ''}</td>
                          <td className="p-2.5 text-center font-mono">{s.scheduledArrival || '--'}</td>
                          <td className="p-2.5 text-center font-mono">{s.scheduledDeparture || '--'}</td>
                          <td className="p-2.5 text-center font-mono">{s.dayCount ?? 1}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: RULES & RATES ================= */}
      {studioTab === 'rules' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="glass-layer-1 rounded-3xl p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#0A2E2E] dark:text-white">
              7th CPC TA Daily Base Rates (w.e.f. 01.01.2024, DA ≥50%)
            </h3>
            <div className="divide-y divide-[#0A2E2E]/10 text-xs">
              {[
                ['Pay Level 1 to 5 (GP ₹1800–2800)', '₹625 / day'],
                ['Pay Level 6 to 8 (GP ₹4200–4800)', '₹1,000 / day'],
                ['Pay Level 9 to 11 (GP ₹5400+)', '₹1,125 / day'],
                ['Pay Level 12 to 13', '₹1,250 / day'],
                ['Pay Level 14 and above', '₹1,500 / day'],
              ].map(([lvl, rate]) => (
                <div key={lvl} className="py-2.5 flex items-center justify-between">
                  <span className="font-medium text-[#1D2B2A] dark:text-slate-200">{lvl}</span>
                  <span className="font-mono font-extrabold text-[#0D6B5E] dark:text-teal-300">{rate}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-layer-1 rounded-3xl p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#0A2E2E] dark:text-white">
              Key Railway TA &amp; Contingency Rules
            </h3>
            <ul className="space-y-2 text-xs text-[#3B4442] dark:text-slate-300 leading-relaxed">
              <li>• <strong>Absence Slabs (IREC Vol-II Rule 1617 / RBE 103/2017):</strong> &lt; 6 hrs = 30% | 6–12 hrs = 70% | &gt; 12 hrs = 100% per calendar day (IST).</li>
              <li>• <strong>Actual Timestamps Preserved:</strong> Never replace arrival/departure with <code>23:59</code>. Crossing midnight splits duration into calendar-day segments without automatically granting 100% on both days.</li>
              <li>• <strong>Pure Halt Day:</strong> Full 24 hrs outstation with zero train movement consolidates as 200%, 300%, etc.</li>
              <li>• <strong>Rule Verification:</strong> Dates before 01.07.2017 or unmapped Pay Levels are flagged <em>RULE VERIFICATION REQUIRED</em>.</li>
              <li>• <strong>8 KM Limit:</strong> No TA admissible within 8 km radius of HQ.</li>
              <li>• <strong>Free Boarding &amp; Lodging:</strong> Both free → 25%; only one free → 50%.</li>
              <li>• <strong>Leave on Tour:</strong> CL / RH / Sick Leave → 0% TA.</li>
              <li>• <strong>Fixed Office Expenses:</strong> Printing, postage &amp; stationery do not require KM/Rate; zero KM is valid.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
