import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bold,
  BookOpen,
  CheckCircle2,
  Copy,
  Eraser,
  FilePenLine,
  FileSpreadsheet,
  FileText,
  Highlighter,
  History,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ScanLine,
  Search,
  Settings2,
  Sparkles,
  Star,
  Table as TableIcon,
  Trash2,
  Underline,
  Undo2,
  Upload,
  X,
  Scissors,
  Download,
  UserCheck,
  Wand2,
  FileDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { apiFetch, getAuthToken } from '../lib/api';
import { cn } from '../lib/cn';
import {
  PRINT_PAGE_LAYOUT,
  buildPlainLetterText,
  downloadLetterDocx,
  downloadSearchableLetterPDF,
  printVectorLetterA4,
} from '../lib/letterPdfExport';
import type { OfficeSubTab, WorkspaceId } from '../config/workspaces';
import { OfficeNoteSheetPanel } from './office/OfficeNoteSheetPanel';
import { DakRegisterPanel } from './office/DakRegisterPanel';
import {
  A4MarginRuler,
  WordEditorRibbon,
  WordStatusBar,
} from './office/WordEditorRibbon';

type StudioTab = OfficeSubTab;
type FolderType = 'GEN' | 'IW' | 'OW';

interface EndorsementPreset {
  id: string;
  label: string;
  copyToText: string;
}

const ENDORSEMENT_KEY = 'irmutual-office-endorsements-v1';
const BUILTIN_ENDORSEMENTS: EndorsementPreset[] = [
  {
    id: 'builtin-dpo',
    label: 'DRM(P) / Sr. DPO / Guard File',
    copyToText: '1. DRM(P) for kind information.\n2. Sr. DPO / Personnel Branch for record.\n3. Guard File / Office Copy.',
  },
  {
    id: 'builtin-mech',
    label: 'Sr. DME / Ch. OS / Accounts',
    copyToText: '1. Sr. DME / Branch Officer for information.\n2. Ch. OS & Accounts Section for necessary action.\n3. Office Copy.',
  },
  {
    id: 'builtin-hindi',
    label: 'राजभाषा प्रतिलिपि',
    copyToText: '1. वरिष्ठ मंडल कार्मिक अधिकारी को सूचनार्थ।\n2. मुख्य कार्यालय अधीक्षक को आवश्यक कार्रवाई हेतु।\n3. कार्यालय प्रति / गार्ड फ़ाइल।',
  },
];

interface OrgOption {
  val: string;
  label: string;
  en: string;
  hi: string;
}

interface TemplateItem {
  _id: string;
  title: string;
  category?: string;
  docType: string;
  subject: string;
  roughPoints: string;
  isDefault?: boolean;
}

interface SignatureItem {
  id: string;
  name: string;
  designation: string;
}

interface HistoryLetter {
  _id: string;
  folder: FolderType;
  docType: string;
  customDocType?: string;
  orgType: string;
  customHeader?: string;
  bilingualHeader?: boolean;
  language: string;
  tone: string;
  letterNo: string;
  letterDate: string;
  senderName: string;
  designation: string;
  receiverName: string;
  receiverAddress: string;
  subject: string;
  reference?: string;
  roughPoints?: string;
  finalContent: string;
  enclosures?: string;
  copyTo?: string;
  status: 'Draft' | 'Final';
  priority?: 'Normal' | 'Immediate' | 'Most Immediate' | 'Time-Bound' | 'Confidential';
  dueDate?: string;
  dispatchStatus?: 'Pending' | 'Dispatched' | 'Replied' | 'Closed';
  dispatchMode?: 'eOffice' | 'Email' | 'Post' | 'Speed Post' | 'By Hand';
  fileNo?: string;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ScanModalState {
  open: boolean;
  extractedText: string;
  detectedSender: string;
  detectedReceiver: string;
  detectedSubject: string;
  detectedLetterNo: string;
  detectedDate: string;
  summary: string;
  pages: number;
  customInstr: string;
  autoFillMeta: boolean;
}

interface EditorPrefs {
  fontFamily: string;
  pageMargin: 'Standard' | 'Narrow' | 'Wide';
  spellcheck: boolean;
  showMetaAlways: boolean;
  showSignatureAlways: boolean;
  showExtrasAlways: boolean;
  pdfQuality: number;
  pdfScale: number;
  watermarkOpacity: number;
  paperShadowStrong: boolean;
  pageBorder: boolean;
  smarterPaste: boolean;
  tabInsertsSpaces: boolean;
  bodyTextAlign: 'justify' | 'left' | 'center' | 'right';
  defaultLineSpacing: string;
  previewZoom: number;
}

const PREFS_KEY = 'irmutual-office-prefs-v1';
const LOCAL_SIGS_KEY = 'irmutual-office-sigs-v1';
const DRAFT_KEY = 'irmutual-office-draft-v1';

const DEFAULT_PREFS: EditorPrefs = {
  fontFamily: 'Times New Roman',
  pageMargin: 'Standard',
  spellcheck: true,
  showMetaAlways: true,
  showSignatureAlways: true,
  showExtrasAlways: false,
  pdfQuality: 0.9,
  pdfScale: 2.0,
  watermarkOpacity: 0.1,
  paperShadowStrong: true,
  pageBorder: false,
  smarterPaste: false,
  tabInsertsSpaces: false,
  bodyTextAlign: 'justify',
  defaultLineSpacing: '1.25',
  previewZoom: 95,
};

const DOC_TYPES = ['Letter', 'Memo', 'Note', 'Note-Sheet (DFA)', 'Proposal', 'Office Order', 'Circular', 'D.O. Letter'];
const LANGUAGES = [
  'English',
  'Hindi',
  'Bilingual (Hindi + English)',
  'Hinglish',
  'Bengali',
  'Gujarati',
  'Marathi',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Odia',
  'Punjabi',
  'Urdu',
  'Sanskrit',
];
const TONES = [
  { val: 'Professional', label: 'Official' },
  { val: 'Polite', label: 'Polite' },
  { val: 'Strict', label: 'Strict' },
  { val: 'Urgent', label: 'Urgent' },
];

const FALLBACK_ORGS: OrgOption[] = [
  { val: 'None', label: 'None (No Header)', en: '', hi: '' },
  { val: 'Manual', label: 'Manual (Custom Letterhead)', en: '', hi: '' },
  { val: 'Central Railway', label: 'Central Railway (CR)', en: 'CENTRAL RAILWAY', hi: 'मध्य रेलवे' },
  { val: 'Eastern Railway', label: 'Eastern Railway (ER)', en: 'EASTERN RAILWAY', hi: 'पूर्व रेलवे' },
  { val: 'East Central Railway', label: 'East Central Railway (ECR)', en: 'EAST CENTRAL RAILWAY', hi: 'पूर्व मध्य रेलवे' },
  { val: 'East Coast Railway', label: 'East Coast Railway (ECoR)', en: 'EAST COAST RAILWAY', hi: 'पूर्व तट रेलवे' },
  { val: 'Northern Railway', label: 'Northern Railway (NR)', en: 'NORTHERN RAILWAY', hi: 'उत्तर रेलवे' },
  { val: 'North Central Railway', label: 'North Central Railway (NCR)', en: 'NORTH CENTRAL RAILWAY', hi: 'उत्तर मध्य रेलवे' },
  { val: 'North Eastern Railway', label: 'North Eastern Railway (NER)', en: 'NORTH EASTERN RAILWAY', hi: 'पूर्वोत्तर रेलवे' },
  { val: 'Northeast Frontier Railway', label: 'Northeast Frontier Railway (NFR)', en: 'NORTHEAST FRONTIER RAILWAY', hi: 'पूर्वोत्तर सीमा रेलवे' },
  { val: 'North Western Railway', label: 'North Western Railway (NWR)', en: 'NORTH WESTERN RAILWAY', hi: 'उत्तर पश्चिम रेलवे' },
  { val: 'Southern Railway', label: 'Southern Railway (SR)', en: 'SOUTHERN RAILWAY', hi: 'दक्षिण रेलवे' },
  { val: 'South Central Railway', label: 'South Central Railway (SCR)', en: 'SOUTH CENTRAL RAILWAY', hi: 'दक्षिण मध्य रेलवे' },
  { val: 'South Eastern Railway', label: 'South Eastern Railway (SER)', en: 'SOUTH EASTERN RAILWAY', hi: 'दक्षिण पूर्व रेलवे' },
  { val: 'South East Central Railway', label: 'South East Central Railway (SECR)', en: 'SOUTH EAST CENTRAL RAILWAY', hi: 'दक्षिण पूर्व मध्य रेलवे' },
  { val: 'South Western Railway', label: 'South Western Railway (SWR)', en: 'SOUTH WESTERN RAILWAY', hi: 'दक्षिण पश्चिम रेलवे' },
  { val: 'South Coast Railway', label: 'South Coast Railway (SCoR)', en: 'SOUTH COAST RAILWAY', hi: 'दक्षिण तट रेलवे' },
  { val: 'Western Railway', label: 'Western Railway (WR)', en: 'WESTERN RAILWAY', hi: 'पश्चिम रेलवे' },
  { val: 'West Central Railway', label: 'West Central Railway (WCR)', en: 'WEST CENTRAL RAILWAY', hi: 'पश्चिम मध्य रेलवे' },
  { val: 'Metro Railway Kolkata', label: 'Metro Railway Kolkata (MRK)', en: 'METRO RAILWAY, KOLKATA', hi: 'मेट्रो रेलवे, कोलकाता' },
];

const SAFE_TAGS = new Set([
  'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'OL', 'UL', 'LI',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'SPAN', 'DIV',
]);

const SAFE_STYLE_KEYS = new Set([
  'text-align', 'text-indent', 'font-size', 'font-weight', 'font-style',
  'text-decoration', 'color', 'background-color', 'border', 'border-collapse',
  'padding', 'margin-top', 'margin-bottom', 'width',
]);

function sanitizeClientHtml(raw: string): string {
  if (typeof window === 'undefined' || !raw) return raw || '<p><br></p>';
  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, 'text/html');

  const walk = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        if (!SAFE_TAGS.has(el.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG'].includes(el.tagName)) {
            el.remove();
            continue;
          }
          // Unwrap unsafe tag but keep text children
          while (el.firstChild) el.parentNode?.insertBefore(el.firstChild, el);
          el.remove();
          continue;
        }
        // Clean attributes
        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
          const name = attr.name.toLowerCase();
          if (name === 'style') {
            const safeParts: string[] = [];
            attr.value.split(';').forEach((decl) => {
              const idx = decl.indexOf(':');
              if (idx === -1) return;
              const k = decl.slice(0, idx).trim().toLowerCase();
              const v = decl.slice(idx + 1).trim();
              if (SAFE_STYLE_KEYS.has(k) && !/url\(|javascript:|expression\(/i.test(v)) {
                safeParts.push(`${k}: ${v}`);
              }
            });
            if (safeParts.length) el.setAttribute('style', safeParts.join('; '));
            else el.removeAttribute('style');
          } else if (name === 'class' && el.classList.contains('psg-manual-page-break')) {
            el.setAttribute('class', 'psg-manual-page-break');
          } else if (name === 'data-page-break' && attr.value === '1') {
            // keep manual page break marker
          } else if (name === 'contenteditable' && attr.value === 'false') {
            // keep non-editable break marker
          } else if (name === 'border' && el.tagName === 'TABLE' && /^\d+$/.test(attr.value)) {
            // keep numeric table border
          } else {
            el.removeAttribute(attr.name);
          }
        }
        walk(el);
      }
    }
  };

  walk(doc.body);
  const out = doc.body.innerHTML.trim();
  return out || '<p><br></p>';
}

function mmToPx(mm: number): number {
  if (typeof document === 'undefined') return mm * 3.779527559;
  const probe = document.createElement('div');
  probe.style.cssText = `position:absolute;left:-9999px;top:0;height:${mm}mm;width:1px;visibility:hidden;pointer-events:none`;
  document.body.appendChild(probe);
  const px = probe.offsetHeight;
  probe.remove();
  return px > 0 ? px : mm * 3.779527559;
}

function loadPrefs(): EditorPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

interface OfficeLetterStudioProps {
  onBackToMutual: () => void;
  onOpenTAStudio?: () => void;
  onRequireAuth: (mode: 'login' | 'register', reason?: string) => void;
  activeSubTab?: OfficeSubTab;
  onSubTabChange?: (tab: OfficeSubTab) => void;
  newLetterNonce?: number;
  onSwitchWorkspace?: (ws: WorkspaceId) => void;
  lang?: 'en' | 'hi';
}

export default function OfficeLetterStudio({
  onBackToMutual,
  onOpenTAStudio,
  onRequireAuth,
  activeSubTab,
  onSubTabChange,
  newLetterNonce = 0,
  lang = 'en',
}: OfficeLetterStudioProps) {
  const { user } = useUser();
  const hi = lang === 'hi';

  const [internalTab, setInternalTab] = useState<StudioTab>('draft');
  const studioTab: StudioTab = activeSubTab ?? internalTab;
  const setStudioTab = (next: StudioTab) => {
    setInternalTab(next);
    if (onSubTabChange) onSubTabChange(next);
  };
  const [orgOptions, setOrgOptions] = useState<OrgOption[]>(FALLBACK_ORGS);
  const [systemTemplates, setSystemTemplates] = useState<TemplateItem[]>([]);
  const [myTemplates, setMyTemplates] = useState<TemplateItem[]>([]);
  const [signatures, setSignatures] = useState<SignatureItem[]>([]);
  const [historyList, setHistoryList] = useState<HistoryLetter[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Active form & letter state
  const [activeLetterId, setActiveLetterId] = useState<string | null>(null);
  const [folder, setFolder] = useState<FolderType>('GEN');
  const [docType, setDocType] = useState('Letter');
  const [customDocType, setCustomDocType] = useState('');
  const [orgType, setOrgType] = useState('Western Railway');
  const [customHeader, setCustomHeader] = useState('');
  const [bilingualHeader, setBilingualHeader] = useState(true);
  const [language, setLanguage] = useState('English');
  const [tone, setTone] = useState('Professional');
  const [letterNo, setLetterNo] = useState('');
  const [letterDate, setLetterDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [displayDate, setDisplayDate] = useState(() => new Date().toLocaleDateString('en-IN'));
  const [senderName, setSenderName] = useState('');
  const [designation, setDesignation] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverAddress, setReceiverAddress] = useState('');
  const [subject, setSubject] = useState('');
  const [reference, setReference] = useState('');
  const [roughPoints, setRoughPoints] = useState('');
  const [enclosures, setEnclosures] = useState('');
  const [copyTo, setCopyTo] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'Immediate' | 'Most Immediate' | 'Time-Bound' | 'Confidential'>('Normal');
  const [dueDate, setDueDate] = useState('');
  const [dispatchMode, setDispatchMode] = useState<'eOffice' | 'Email' | 'Post' | 'Speed Post' | 'By Hand'>('eOffice');
  const [autoNumbering, setAutoNumbering] = useState(false);
  const [endorsementPresets, setEndorsementPresets] = useState<EndorsementPreset[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ENDORSEMENT_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [bodyHtml, setBodyHtml] = useState(
    '<p>To,</p><p>The Sr. Divisional Personnel Officer,</p><p><b>Sub:</b> Request regarding official matter.</p><p style="text-indent: 40px;">Type directly on this A4 sheet, click a quick Railway template on the left, scan an existing letter, or enter rough points and click <b>Draft Official Letter</b>.</p>'
  );

  // Branding
  const [logoSrc, setLogoSrc] = useState('');
  const [watermarkSrc, setWatermarkSrc] = useState('');
  const [watermarkText, setWatermarkText] = useState('');

  // Office default profile (Settings tab)
  const [defaultOrgType, setDefaultOrgType] = useState('Western Railway');
  const [defaultCustomHeader, setDefaultCustomHeader] = useState('');
  const [defaultBilingual, setDefaultBilingual] = useState(true);
  const [defaultSenderName, setDefaultSenderName] = useState('');
  const [defaultDesignation, setDefaultDesignation] = useState('');
  const [defaultDepartment, setDefaultDepartment] = useState('');
  const [defaultLetterPrefix, setDefaultLetterPrefix] = useState('');

  // Editor preferences
  const [prefs, setPrefs] = useState<EditorPrefs>(loadPrefs);
  const [lineSpacing, setLineSpacing] = useState(prefs.defaultLineSpacing);

  // UI/Action states
  const [generating, setGenerating] = useState(false);
  const [refining, setRefining] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [focusEditorMode, setFocusEditorMode] = useState(false);
  const [screenBreakYs, setScreenBreakYs] = useState<number[]>([]);

  // Modals
  const [scanModal, setScanModal] = useState<ScanModalState>({
    open: false,
    extractedText: '',
    detectedSender: '',
    detectedReceiver: '',
    detectedSubject: '',
    detectedLetterNo: '',
    detectedDate: '',
    summary: '',
    pages: 1,
    customInstr: '',
    autoFillMeta: true,
  });
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [newTplTitle, setNewTplTitle] = useState('');
  const [newTplCategory, setNewTplCategory] = useState('Custom');
  const [newSigName, setNewSigName] = useState('');
  const [newSigDesig, setNewSigDesig] = useState('');

  // Template / History filters
  const [tplCategory, setTplCategory] = useState('All');
  const [histSearch, setHistSearch] = useState('');
  const [histFolder, setHistFolder] = useState<'ALL' | FolderType>('ALL');
  const [histFavOnly, setHistFavOnly] = useState(false);
  const [histSort, setHistSort] = useState<'newest' | 'oldest'>('newest');

  // Refs
  const paperRef = useRef<HTMLDivElement>(null);
  const letterBodyRef = useRef<HTMLDivElement>(null);
  const metaNoRef = useRef<HTMLSpanElement>(null);
  const metaDateRef = useRef<HTMLSpanElement>(null);
  const senderOutRef = useRef<HTMLElement>(null);
  const desigOutRef = useRef<HTMLElement>(null);
  const enclOutRef = useRef<HTMLDivElement>(null);
  const copyOutRef = useRef<HTMLDivElement>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const lastSyncedHtmlRef = useRef<string>('');

  // Save prefs automatically
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {}
  }, [prefs]);

  // Print page margins dynamic CSS
  useEffect(() => {
    const id = 'irmutual-office-print-margin';
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      document.head.appendChild(el);
    }
    const m = PRINT_PAGE_LAYOUT[prefs.pageMargin] || PRINT_PAGE_LAYOUT.Standard;
    el.textContent = `@media print { @page { size: A4; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; } }`;
  }, [prefs.pageMargin]);

  // Restore saved draft for continuity
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const d = JSON.parse(saved);
        if (d.subject) setSubject(d.subject);
        if (d.receiverName) setReceiverName(d.receiverName);
        if (d.receiverAddress) setReceiverAddress(d.receiverAddress);
        if (d.roughPoints) setRoughPoints(d.roughPoints);
        if (d.bodyHtml) setBodyHtml(sanitizeClientHtml(d.bodyHtml));
      }
    } catch {}
  }, []);

  // Load profile, org options, templates & signatures
  const loadProfileAndTemplates = useCallback(async () => {
    try {
      const [profRes, tplRes] = await Promise.all([
        apiFetch('/api/office-letters/profile'),
        apiFetch('/api/office-letters/templates'),
      ]);
      if (profRes.ok && profRes.data) {
        if (Array.isArray(profRes.data.orgOptions) && profRes.data.orgOptions.length) {
          setOrgOptions(profRes.data.orgOptions);
        }
        if (Array.isArray(profRes.data.defaultTemplates)) {
          setSystemTemplates(profRes.data.defaultTemplates);
        }
        const op = profRes.data.officeProfile || {};
        if (op.defaultOrgType) {
          setDefaultOrgType(op.defaultOrgType);
          setOrgType(op.defaultOrgType);
        }
        if (typeof op.customHeader === 'string') {
          setDefaultCustomHeader(op.customHeader);
          if (op.customHeader) setCustomHeader(op.customHeader);
        }
        if (typeof op.bilingualHeader === 'boolean') {
          setDefaultBilingual(op.bilingualHeader);
          setBilingualHeader(op.bilingualHeader);
        }
        if (op.defaultSenderName) {
          setDefaultSenderName(op.defaultSenderName);
          setSenderName((prev) => prev || op.defaultSenderName);
        }
        if (op.defaultDesignation) {
          setDefaultDesignation(op.defaultDesignation);
          setDesignation((prev) => prev || op.defaultDesignation);
        }
        if (op.defaultDepartment) setDefaultDepartment(op.defaultDepartment);
        if (op.defaultLetterPrefix) {
          setDefaultLetterPrefix(op.defaultLetterPrefix);
          setLetterNo((prev) => prev || op.defaultLetterPrefix);
        }
        if (user && Array.isArray(op.signatures)) {
          setSignatures(op.signatures);
        } else {
          try {
            const localSigs = JSON.parse(localStorage.getItem(LOCAL_SIGS_KEY) || '[]');
            if (Array.isArray(localSigs)) setSignatures(localSigs);
          } catch {}
        }
        if (user && Array.isArray(op.endorsementPresets) && op.endorsementPresets.length > 0) {
          setEndorsementPresets(op.endorsementPresets);
          try {
            localStorage.setItem(ENDORSEMENT_KEY, JSON.stringify(op.endorsementPresets));
          } catch {}
        }
      }
      if (tplRes.ok && tplRes.data) {
        if (Array.isArray(tplRes.data.system)) setSystemTemplates(tplRes.data.system);
        if (Array.isArray(tplRes.data.mine)) setMyTemplates(tplRes.data.mine);
      }
    } catch {}
  }, [user]);

  useEffect(() => {
    loadProfileAndTemplates();
  }, [loadProfileAndTemplates]);

  const loadHistory = useCallback(async () => {
    if (!user) {
      setHistoryList([]);
      return;
    }
    setHistoryLoading(true);
    try {
      const { ok, data } = await apiFetch('/api/office-letters/history');
      if (ok && Array.isArray(data?.letters)) {
        setHistoryList(data.letters);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (studioTab === 'history' && user) loadHistory();
  }, [studioTab, user, loadHistory]);

  // Sync HTML into contentEditable safely when replaced programmatically
  useEffect(() => {
    if (!letterBodyRef.current) return;
    if (bodyHtml === lastSyncedHtmlRef.current) return;
    lastSyncedHtmlRef.current = bodyHtml;
    letterBodyRef.current.innerHTML = sanitizeClientHtml(bodyHtml);
  }, [bodyHtml, studioTab]);

  // Sync editable header/footer spans when values change externally
  useEffect(() => {
    const isHindi = language === 'Hindi';
    const noLabel = isHindi ? 'पत्रांक' : 'No';
    const dtLabel = isHindi ? 'दिनांक' : 'Date';
    const enclLabel = isHindi ? 'संलग्नक' : 'Encl';
    const copyLabel = isHindi ? 'प्रतिलिपि' : 'Copy to';
    if (metaNoRef.current && document.activeElement !== metaNoRef.current) {
      metaNoRef.current.textContent = letterNo ? `${noLabel}: ${letterNo}` : `${noLabel}:`;
    }
    if (metaDateRef.current && document.activeElement !== metaDateRef.current) {
      metaDateRef.current.textContent = displayDate ? `${dtLabel}: ${displayDate}` : `${dtLabel}:`;
    }
    if (senderOutRef.current && document.activeElement !== senderOutRef.current) {
      senderOutRef.current.textContent = senderName.trim() ? senderName.trim().toUpperCase() : '';
    }
    if (desigOutRef.current && document.activeElement !== desigOutRef.current) {
      desigOutRef.current.textContent = designation.trim();
    }
    if (enclOutRef.current && document.activeElement !== enclOutRef.current) {
      enclOutRef.current.innerHTML = enclosures.trim()
        ? `<b>${enclLabel}:</b> ${enclosures.trim().replace(/</g, '&lt;')}`
        : prefs.showExtrasAlways
          ? `<b>${enclLabel}:</b> `
          : '';
    }
    if (copyOutRef.current && document.activeElement !== copyOutRef.current) {
      copyOutRef.current.innerHTML = copyTo.trim()
        ? `<b>${copyLabel}:</b> ${copyTo.trim().replace(/</g, '&lt;')}`
        : prefs.showExtrasAlways
          ? `<b>${copyLabel}:</b> `
          : '';
    }
  }, [letterNo, displayDate, senderName, designation, enclosures, copyTo, language, prefs.showExtrasAlways, studioTab]);

  // Compute virtual page break markers for multi-page letters
  useLayoutEffect(() => {
    const el = paperRef.current;
    if (!el || studioTab !== 'draft') return;
    const calc = () => {
      const pagePx = mmToPx(297);
      const h = el.offsetHeight;
      if (pagePx < 40 || h < pagePx + 10) {
        setScreenBreakYs([]);
        return;
      }
      const ys: number[] = [];
      for (let y = pagePx; y < h - 10; y += pagePx) ys.push(y);
      setScreenBreakYs(ys);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bodyHtml, studioTab, orgType, customHeader, bilingualHeader, lineSpacing, logoSrc]);

  // Autosave small draft snapshot in localStorage
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ subject, receiverName, receiverAddress, roughPoints, bodyHtml })
        );
      } catch {}
    }, 800);
    return () => clearTimeout(timer);
  }, [subject, receiverName, receiverAddress, roughPoints, bodyHtml]);

  const orgHeaderLines = useMemo(() => {
    if (orgType === 'None') return [];
    if (orgType === 'Manual') {
      return customHeader
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    const found = orgOptions.find((o) => o.val === orgType);
    if (!found) return [];
    if (bilingualHeader && found.hi && found.en) return [found.hi, found.en];
    return found.en ? [found.en] : [];
  }, [orgType, customHeader, bilingualHeader, orgOptions]);

  const getCurrentBodyHtml = () => {
    const raw = letterBodyRef.current?.innerHTML ?? bodyHtml;
    return sanitizeClientHtml(raw);
  };

  const applyFormat = (cmd: string, val?: string) => {
    if (cmd === 'hiliteColor' && !document.queryCommandSupported('hiliteColor')) cmd = 'backColor';
    document.execCommand(cmd, false, val);
    letterBodyRef.current?.focus();
    if (letterBodyRef.current) {
      const next = letterBodyRef.current.innerHTML;
      lastSyncedHtmlRef.current = next;
      setBodyHtml(next);
    }
  };

  const syncEditorState = () => {
    if (!letterBodyRef.current) return;
    const next = letterBodyRef.current.innerHTML;
    lastSyncedHtmlRef.current = next;
    setBodyHtml(next);
  };

  const applyFontSize = (pt: number) => {
    if (!pt) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = `${pt}pt`;
    try {
      range.surroundContents(span);
      syncEditorState();
    } catch {
      document.execCommand('insertHTML', false, `<span style="font-size:${pt}pt;">${sel.toString()}</span>`);
      syncEditorState();
    }
  };

  const applyBlockStyle = (style: 'normal' | 'heading' | 'subject' | 'indented') => {
    letterBodyRef.current?.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    let node: Node | null = sel.anchorNode;
    while (node && node !== letterBodyRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE && /^(P|DIV|LI|H1|H2|H3)$/i.test((node as HTMLElement).tagName)) {
        break;
      }
      node = node.parentNode;
    }
    const el = node && node !== letterBodyRef.current ? (node as HTMLElement) : null;
    if (!el) return;
    if (style === 'normal') {
      el.style.fontSize = '12pt';
      el.style.fontWeight = '400';
      el.style.textIndent = '0px';
      el.style.textAlign = prefs.bodyTextAlign;
    } else if (style === 'heading') {
      el.style.fontSize = '14pt';
      el.style.fontWeight = '700';
      el.style.textIndent = '0px';
      el.style.textAlign = 'center';
    } else if (style === 'subject') {
      el.style.fontSize = '12pt';
      el.style.fontWeight = '700';
      el.style.textIndent = '0px';
      el.style.textAlign = 'left';
    } else if (style === 'indented') {
      el.style.fontSize = '12pt';
      el.style.fontWeight = '400';
      el.style.textIndent = '40px';
      el.style.textAlign = 'justify';
    }
    syncEditorState();
  };

  const applyCaseTransform = (mode: 'upper' | 'lower' | 'title' | 'sentence') => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      toast.info('Select text inside the A4 sheet first to change case.');
      return;
    }
    const txt = sel.toString();
    let transformed = txt;
    if (mode === 'upper') transformed = txt.toUpperCase();
    else if (mode === 'lower') transformed = txt.toLowerCase();
    else if (mode === 'title') {
      transformed = txt.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    } else if (mode === 'sentence') {
      transformed = txt.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
    }
    document.execCommand('insertText', false, transformed);
    syncEditorState();
  };

  const applyFirstLineIndent = () => {
    letterBodyRef.current?.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    let node: Node | null = sel.anchorNode;
    while (node && node !== letterBodyRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE && /^(P|DIV)$/i.test((node as HTMLElement).tagName)) {
        const el = node as HTMLElement;
        el.style.textIndent = el.style.textIndent && el.style.textIndent !== '0px' ? '0px' : '40px';
        syncEditorState();
        return;
      }
      node = node.parentNode;
    }
  };

  const insertCustomTable = (r: number, c: number) => {
    letterBodyRef.current?.focus();
    let html = '<table style="width:100%;border-collapse:collapse;margin:8px 0;"><tbody>';
    for (let i = 0; i < r; i++) {
      html += '<tr>';
      for (let j = 0; j < c; j++) {
        html += `<td style="border:1px solid #222;padding:5px 7px;">${i === 0 ? `<b>Header ${j + 1}</b>` : '&nbsp;'}</td>`;
      }
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    document.execCommand('insertHTML', false, html);
    syncEditorState();
  };

  const insertInlineText = (text: string) => {
    letterBodyRef.current?.focus();
    document.execCommand('insertText', false, text);
    syncEditorState();
  };

  const countBodyMatches = (findStr: string): number => {
    const q = findStr.trim();
    if (!q || !letterBodyRef.current) return 0;
    const text = letterBodyRef.current.innerText || letterBodyRef.current.textContent || '';
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = text.match(new RegExp(escaped, 'gi'));
    return m ? m.length : 0;
  };

  const handleFindReplace = (findStr: string, replaceStr: string, replaceAll: boolean): number => {
    const q = findStr.trim();
    if (!q || !letterBodyRef.current) return 0;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, replaceAll ? 'gi' : 'i');
    let count = 0;
    const walker = document.createTreeWalker(letterBodyRef.current, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let n: Node | null;
    while ((n = walker.nextNode())) nodes.push(n as Text);
    for (const textNode of nodes) {
      const val = textNode.nodeValue || '';
      if (!re.test(val)) continue;
      if (replaceAll) {
        const matches = val.match(new RegExp(escaped, 'gi'));
        count += matches ? matches.length : 0;
        textNode.nodeValue = val.replace(new RegExp(escaped, 'gi'), replaceStr);
      } else {
        textNode.nodeValue = val.replace(re, replaceStr);
        count = 1;
        break;
      }
    }
    if (count > 0) {
      syncEditorState();
      toast.success(`Replaced ${count} occurrence${count === 1 ? '' : 's'}.`);
    } else {
      toast.info(`No matches found for "${q}".`);
    }
    return count;
  };

  const insertManualPageBreak = () => {
    letterBodyRef.current?.focus();
    document.execCommand(
      'insertHTML',
      false,
      '<div class="psg-manual-page-break" contenteditable="false" data-page-break="1">&#8203;</div><p><br></p>'
    );
    syncEditorState();
  };

  const insertTable = () => {
    const r = parseInt(window.prompt('Number of rows:', '3') || '0', 10);
    const c = parseInt(window.prompt('Number of columns:', '3') || '0', 10);
    if (!r || !c || r > 20 || c > 10) return;
    let html = '<table><tbody>';
    for (let i = 0; i < r; i++) {
      html += '<tr>';
      for (let j = 0; j < c; j++) {
        html += i === 0 ? '<th>Heading</th>' : '<td>Data</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    letterBodyRef.current?.focus();
    document.execCommand('insertHTML', false, html);
  };

  const toggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast.error('Voice dictation is not supported in this browser.');
      return;
    }
    const speechLangMap: Record<string, string> = {
      Hindi: 'hi-IN',
      'Bilingual (Hindi + English)': 'hi-IN',
      Hinglish: 'hi-IN',
      Bengali: 'bn-IN',
      Gujarati: 'gu-IN',
      Marathi: 'mr-IN',
      Tamil: 'ta-IN',
      Telugu: 'te-IN',
      Kannada: 'kn-IN',
      Malayalam: 'ml-IN',
      Odia: 'or-IN',
      Punjabi: 'pa-IN',
      Urdu: 'ur-IN',
      Sanskrit: 'hi-IN',
    };
    const rec = new SR();
    rec.lang = speechLangMap[language] || 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e: any) => {
      const spoken = e.results?.[0]?.[0]?.transcript || '';
      if (spoken) setRoughPoints((prev) => prev + (prev ? ' ' : '') + spoken);
    };
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    recognitionRef.current = rec;
    rec.start();
    setIsListening(true);
    toast.info(`Listening (${language})… speak your letter points.`);
  };

  const handleScanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      toast.error('Please upload a file smaller than 12 MB.');
      return;
    }

    setScanning(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const token = getAuthToken();
      const res = await fetch('/api/office-letters/scan', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.message || 'Could not scan document.');
        return;
      }
      setScanModal({
        open: true,
        extractedText: data.extractedText || '',
        detectedSender: data.detectedSender || '',
        detectedReceiver: data.detectedReceiver || '',
        detectedSubject: data.detectedSubject || '',
        detectedLetterNo: data.detectedLetterNo || '',
        detectedDate: data.detectedDate || '',
        summary: data.summary || '',
        pages: 1,
        customInstr: '',
        autoFillMeta: true,
      });
      toast.success('Document scanned! Choose an action.');
    } catch (err: any) {
      toast.error(err?.message || 'Scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const applyScanAction = (action: 'reply' | 'copy' | 'note' | 'custom') => {
    const src = scanModal.extractedText.trim();
    if (!src) {
      toast.error('No text detected in scanned document.');
      return;
    }
    const lenInst =
      scanModal.pages > 1
        ? `Write a comprehensive formal response filling approximately ${scanModal.pages} A4 pages.`
        : 'Keep the response crisp and standard length (approx 1 A4 page).';

    const langInst = language !== 'English' ? `Write 100% strictly in ${language} native script.` : '';
    let prompt = '';
    if (action === 'reply') {
      prompt = `Incoming official letter:\n---\n${src}\n---\nTASK: Draft a formal official Reply addressing every point respectfully. ${langInst} ${lenInst}`;
      if (scanModal.autoFillMeta) {
        if (scanModal.detectedSender && !receiverName) setReceiverName(scanModal.detectedSender);
        if (scanModal.detectedSubject && !subject) setSubject(`Reply: ${scanModal.detectedSubject}`);
        if (scanModal.detectedLetterNo && !reference) {
          setReference(
            `Letter No. ${scanModal.detectedLetterNo}${scanModal.detectedDate ? ` dated ${scanModal.detectedDate}` : ''}`
          );
        }
      }
      setDocType('Letter');
    } else if (action === 'copy') {
      prompt = `Source text:\n---\n${src}\n---\nTASK: Re-type this document cleanly same-to-same in proper official HTML formatting, fixing only obvious scan typos. ${langInst}`;
      if (scanModal.autoFillMeta) {
        if (scanModal.detectedSubject) setSubject(scanModal.detectedSubject);
        if (scanModal.detectedReceiver) setReceiverName(scanModal.detectedReceiver);
        if (scanModal.detectedLetterNo) setLetterNo(scanModal.detectedLetterNo);
      }
    } else if (action === 'note') {
      prompt = `Incoming letter:\n---\n${src}\n---\nTASK: Prepare a crisp official Office Note / Summary highlighting key facts, rules involved, and recommended action for the competent authority. ${langInst} ${lenInst}`;
      setDocType('Note');
      if (scanModal.autoFillMeta && scanModal.detectedSubject && !subject) {
        setSubject(`Office Note: ${scanModal.detectedSubject}`);
      }
    } else {
      prompt = `Source text:\n---\n${src}\n---\nTASK: ${scanModal.customInstr.trim() || 'Draft a formal response.'} ${langInst} ${lenInst}`;
    }

    setRoughPoints(prompt);
    setScanModal((m) => ({ ...m, open: false }));
    toast.success('Scan instructions loaded! Click "Draft Official Letter".');
  };

  const handleGenerate = async () => {
    if (!roughPoints.trim()) {
      toast.error(hi ? 'कृपया मुख्य बिंदु (Rough Points) लिखें।' : 'Please enter rough points or pick a template first.');
      return;
    }
    setGenerating(true);
    try {
      const { ok, data } = await apiFetch('/api/office-letters/generate', {
        method: 'POST',
        body: JSON.stringify({
          senderName,
          designation,
          receiverName,
          receiverAddress,
          subject,
          reference,
          roughPoints,
          userDate: letterDate,
          docType,
          customDocType,
          manualLetterNo: letterNo,
          language,
          tone,
          orgType,
          customHeader,
          bilingualHeader,
          folder,
          enclosures,
          copyTo,
          priority,
          dueDate,
          dispatchMode,
          fileNo: letterNo,
        }),
      });
      if (!ok || !data?.success) {
        toast.error(data?.message || 'Could not draft document.');
        return;
      }
      const clean = sanitizeClientHtml(data.result || '');
      lastSyncedHtmlRef.current = '';
      setBodyHtml(clean);
      if (data.letterNo) setLetterNo(data.letterNo);
      if (data.letterDate) setDisplayDate(data.letterDate);
      if (data.letterId) setActiveLetterId(data.letterId);
      if (data.usedFallback) {
        toast.info('Draft formatted using offline template engine. Review & polish on the A4 sheet.');
      } else {
        toast.success(
          data.saved
            ? 'Official draft ready & saved to your History!'
            : 'Official draft ready! Sign in to auto-save history.'
        );
      }
      paperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err: any) {
      toast.error(err?.message || 'Drafting failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRefine = async (action: string, targetLangOverride?: string) => {
    const html = getCurrentBodyHtml();
    if (!html || html === '<p><br></p>') {
      toast.error('Nothing to refine yet.');
      return;
    }
    const targetLang = targetLangOverride || language;
    setRefining(action);
    try {
      const { ok, data } = await apiFetch('/api/office-letters/refine', {
        method: 'POST',
        body: JSON.stringify({ html, action, language: targetLang }),
      });
      if (!ok || !data?.success) {
        toast.error(data?.message || 'Could not refine document.');
        return;
      }
      lastSyncedHtmlRef.current = '';
      setBodyHtml(sanitizeClientHtml(data.result));
      if (action === 'to-hindi') setLanguage('Hindi');
      else if (action === 'to-english') setLanguage('English');
      else if (action === 'translate' && targetLangOverride) setLanguage(targetLangOverride);
      toast.success(
        data.usedFallback
          ? 'Refining temporarily busy — draft kept unchanged.'
          : action === 'translate' || action === 'to-hindi' || action === 'to-english'
            ? `Converted to ${action === 'to-hindi' ? 'Hindi' : action === 'to-english' ? 'English' : targetLang}!`
            : 'Document updated!'
      );
    } finally {
      setRefining(null);
    }
  };

  const handleSaveToHistory = async (status: 'Draft' | 'Final' = 'Draft') => {
    if (!user) {
      onRequireAuth('login', 'Sign in to save your drafted letters to your permanent History.');
      return;
    }
    setSavingHistory(true);
    try {
      const currentHtml = getCurrentBodyHtml();
      const { ok, data } = await apiFetch('/api/office-letters/history', {
        method: 'POST',
        body: JSON.stringify({
          letterId: activeLetterId,
          folder,
          docType,
          customDocType,
          orgType,
          customHeader,
          bilingualHeader,
          language,
          tone,
          letterNo,
          letterDate: displayDate,
          senderName,
          designation,
          receiverName,
          receiverAddress,
          subject: subject.trim() || 'Untitled Official Letter',
          reference,
          roughPoints,
          finalContent: currentHtml,
          enclosures,
          copyTo,
          priority,
          dueDate,
          dispatchMode,
          fileNo: letterNo,
          status,
        }),
      });
      if (ok && data?.letter?._id) {
        setActiveLetterId(data.letter._id);
        toast.success(data.updated ? 'Saved changes to History!' : 'Saved new letter to History!');
      } else {
        toast.error(data?.message || 'Could not save letter.');
      }
    } finally {
      setSavingHistory(false);
    }
  };

  const handlePrintA4 = () => {
    printVectorLetterA4({
      orgHeaderLines,
      logoSrc,
      watermarkSrc,
      watermarkText,
      watermarkOpacity: prefs.watermarkOpacity,
      letterNo,
      letterDate: displayDate,
      bodyHtml: getCurrentBodyHtml(),
      senderName,
      designation,
      enclosures,
      copyTo,
      language,
      priority,
      fontFamily: prefs.fontFamily,
      lineSpacing,
      bodyTextAlign: prefs.bodyTextAlign,
      pageMargin: PRINT_PAGE_LAYOUT[prefs.pageMargin],
      includePageBorder: prefs.pageBorder,
      title: subject || docType || 'Official Letter',
    });
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      const safeName = (subject || docType || 'official-letter')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 48);
      await downloadSearchableLetterPDF({
        paperEl: paperRef.current,
        quality: prefs.pdfQuality,
        scale: prefs.pdfScale,
        pageMargin: PRINT_PAGE_LAYOUT[prefs.pageMargin],
        includePageBorder: prefs.pageBorder,
        fileName: `${safeName || 'official-letter'}.pdf`,
      });
      toast.success('Clean Searchable A4 PDF downloaded (exact Ctrl+F + Hindi supported)!');
    } catch (err: any) {
      toast.error('PDF export failed: ' + (err?.message || 'Unknown error'));
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      const safeName = (subject || docType || 'official-letter')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 48);
      await downloadLetterDocx({
        orgHeaderLines,
        letterNo,
        letterDate: displayDate,
        bodyHtml: getCurrentBodyHtml(),
        senderName,
        designation,
        enclosures,
        copyTo,
        language,
        logoSrc,
        priority,
        fontFamily: prefs.fontFamily,
        fileName: `${safeName || 'official-letter'}.docx`,
      });
      toast.success('Editable Word (.docx) downloaded!');
    } finally {
      setExportingDocx(false);
    }
  };

  const handleCopyPlain = async () => {
    const txt = buildPlainLetterText({
      orgHeaderLines,
      letterNo,
      letterDate: displayDate,
      bodyHtml: getCurrentBodyHtml(),
      senderName,
      designation,
      enclosures,
      copyTo,
    });
    await navigator.clipboard.writeText(txt);
    toast.success('Full letter text copied to clipboard!');
  };

  const handleWhatsAppShare = () => {
    const txt = buildPlainLetterText({
      orgHeaderLines,
      letterNo,
      letterDate: displayDate,
      bodyHtml: getCurrentBodyHtml(),
      senderName,
      designation,
      enclosures,
      copyTo,
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(txt.slice(0, 3500))}`, '_blank', 'noopener,noreferrer');
  };

  const handleEmailShare = () => {
    const txt = buildPlainLetterText({
      orgHeaderLines,
      letterNo,
      letterDate: displayDate,
      bodyHtml: getCurrentBodyHtml(),
      senderName,
      designation,
      enclosures,
      copyTo,
    });
    window.open(`mailto:?subject=${encodeURIComponent(subject || docType)}&body=${encodeURIComponent(txt.slice(0, 2000))}`);
  };

  const handleAutoNumber = async () => {
    setAutoNumbering(true);
    try {
      const { ok, data } = await apiFetch('/api/office-letters/next-number', {
        method: 'POST',
        body: JSON.stringify({
          folder,
          prefix: defaultLetterPrefix || undefined,
        }),
      });
      if (ok && data?.nextNumber) {
        setLetterNo(data.nextNumber);
        toast.success(`Generated File/Letter No.: ${data.nextNumber}`);
      }
    } finally {
      setAutoNumbering(false);
    }
  };

  const handleSaveEndorsementPreset = async () => {
    const txt = copyTo.trim();
    if (!txt) {
      toast.error('Enter Copy To text first, then save as preset.');
      return;
    }
    const label = txt.split('\n')[0].replace(/^\d+\.\s*/, '').slice(0, 32) || 'Custom Copy To';
    const next = [{ id: `end-${Date.now()}`, label, copyToText: txt }, ...endorsementPresets].slice(0, 15);
    setEndorsementPresets(next);
    try {
      localStorage.setItem(ENDORSEMENT_KEY, JSON.stringify(next));
    } catch {}
    if (user) {
      await apiFetch('/api/office-letters/profile', {
        method: 'PUT',
        body: JSON.stringify({
          defaultOrgType,
          customHeader: defaultCustomHeader,
          bilingualHeader: defaultBilingual,
          defaultSenderName,
          defaultDesignation,
          defaultDepartment,
          defaultLetterPrefix,
          endorsementPresets: next,
        }),
      }).catch(() => {});
    }
    toast.success(`Saved Copy To preset: ${label}`);
  };

  useEffect(() => {
    if (!newLetterNonce) return;
    handleReset();
    setPriority('Normal');
    setDueDate('');
    setStudioTab('draft');
  }, [newLetterNonce]);

  const handleReset = () => {
    setActiveLetterId(null);
    setSubject('');
    setReference('');
    setReceiverName('');
    setReceiverAddress('');
    setRoughPoints('');
    setEnclosures('');
    setCopyTo('');
    setPriority('Normal');
    setDueDate('');
    setDispatchMode('eOffice');
    setCustomDocType('');
    setLetterNo(defaultLetterPrefix);
    const today = new Date();
    setLetterDate(today.toISOString().slice(0, 10));
    setDisplayDate(today.toLocaleDateString('en-IN'));
    lastSyncedHtmlRef.current = '';
    setBodyHtml('<p><br></p>');
    toast.success('Cleared A4 page for a new letter.');
  };

  const applyTemplate = (tpl: TemplateItem) => {
    if (tpl.docType) setDocType(tpl.docType);
    if (tpl.subject) setSubject(tpl.subject);
    if (tpl.roughPoints) setRoughPoints(tpl.roughPoints);
    setStudioTab('draft');
    toast.success(`Template loaded: ${tpl.title}`);
  };

  const handleSaveTemplate = async () => {
    if (!user) {
      onRequireAuth('login', 'Sign in to save personal templates to your account.');
      return;
    }
    if (!newTplTitle.trim()) {
      toast.error('Please enter a template title.');
      return;
    }
    const { ok, data } = await apiFetch('/api/office-letters/templates', {
      method: 'POST',
      body: JSON.stringify({
        title: newTplTitle.trim(),
        category: newTplCategory,
        docType,
        subject,
        roughPoints,
      }),
    });
    if (ok && data?.template) {
      setMyTemplates((prev) => [data.template, ...prev]);
      setNewTplTitle('');
      setSaveTplOpen(false);
      toast.success('Personal template saved!');
    } else {
      toast.error(data?.message || 'Could not save template.');
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    const { ok } = await apiFetch(`/api/office-letters/templates/${id}`, { method: 'DELETE' });
    if (ok) {
      setMyTemplates((prev) => prev.filter((t) => t._id !== id));
      toast.success('Template removed.');
    }
  };

  const handleAddSignature = async () => {
    if (!newSigName.trim()) {
      toast.error('Officer name is required.');
      return;
    }
    if (user) {
      const { ok, data } = await apiFetch('/api/office-letters/signatures', {
        method: 'POST',
        body: JSON.stringify({ name: newSigName.trim(), designation: newSigDesig.trim() }),
      });
      if (ok && Array.isArray(data?.signatures)) {
        setSignatures(data.signatures);
        setNewSigName('');
        setNewSigDesig('');
        toast.success('Signature saved to your office bank!');
      } else {
        toast.error(data?.message || 'Could not save signature.');
      }
    } else {
      const next = [...signatures, { id: `loc-${Date.now()}`, name: newSigName.trim(), designation: newSigDesig.trim() }];
      setSignatures(next);
      try { localStorage.setItem(LOCAL_SIGS_KEY, JSON.stringify(next)); } catch {}
      setNewSigName('');
      setNewSigDesig('');
      toast.success('Signature saved locally in this browser.');
    }
  };

  const handleDeleteSignature = async (sigId: string) => {
    if (user) {
      const { ok, data } = await apiFetch(`/api/office-letters/signatures/${sigId}`, { method: 'DELETE' });
      if (ok && Array.isArray(data?.signatures)) {
        setSignatures(data.signatures);
        toast.success('Signature deleted.');
      }
    } else {
      const next = signatures.filter((s) => s.id !== sigId);
      setSignatures(next);
      try { localStorage.setItem(LOCAL_SIGS_KEY, JSON.stringify(next)); } catch {}
    }
  };

  const handleSaveOfficeProfile = async () => {
    if (!user) {
      onRequireAuth('login', 'Sign in to save your default office letterhead across devices.');
      return;
    }
    setSavingProfile(true);
    try {
      const { ok, data } = await apiFetch('/api/office-letters/profile', {
        method: 'PUT',
        body: JSON.stringify({
          defaultOrgType,
          customHeader: defaultCustomHeader,
          bilingualHeader: defaultBilingual,
          defaultSenderName,
          defaultDesignation,
          defaultDepartment,
          defaultLetterPrefix,
        }),
      });
      if (ok) {
        setOrgType(defaultOrgType);
        setCustomHeader(defaultCustomHeader);
        setBilingualHeader(defaultBilingual);
        if (defaultSenderName) setSenderName(defaultSenderName);
        if (defaultDesignation) setDesignation(defaultDesignation);
        if (defaultLetterPrefix && !letterNo) setLetterNo(defaultLetterPrefix);
        toast.success('Default office letterhead saved!');
      } else {
        toast.error(data?.message || 'Failed to save profile.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleOpenFromHistory = (l: HistoryLetter) => {
    setActiveLetterId(l._id);
    setFolder(l.folder || 'GEN');
    setDocType(l.docType || 'Letter');
    setCustomDocType(l.customDocType || '');
    setOrgType(l.orgType || 'None');
    setCustomHeader(l.customHeader || '');
    setBilingualHeader(typeof l.bilingualHeader === 'boolean' ? l.bilingualHeader : true);
    setLanguage(l.language || 'English');
    setTone(l.tone || 'Professional');
    setLetterNo(l.letterNo || '');
    setDisplayDate(l.letterDate || new Date().toLocaleDateString('en-IN'));
    setSenderName(l.senderName || '');
    setDesignation(l.designation || '');
    setReceiverName(l.receiverName || '');
    setReceiverAddress(l.receiverAddress || '');
    setSubject(l.subject || '');
    setReference(l.reference || '');
    setRoughPoints(l.roughPoints || '');
    setEnclosures(l.enclosures || '');
    setCopyTo(l.copyTo || '');
    lastSyncedHtmlRef.current = '';
    setBodyHtml(sanitizeClientHtml(l.finalContent || '<p><br></p>'));
    setStudioTab('draft');
    toast.success('Loaded into A4 Studio!');
  };

  const handleToggleFav = async (id: string) => {
    const { ok, data } = await apiFetch(`/api/office-letters/history/${id}/favorite`, { method: 'PATCH' });
    if (ok) {
      setHistoryList((prev) => prev.map((x) => (x._id === id ? { ...x, isFavorite: data.isFavorite } : x)));
    }
  };

  const handleDeleteHistory = async (id: string) => {
    const { ok } = await apiFetch(`/api/office-letters/history/${id}`, { method: 'DELETE' });
    if (ok) {
      setHistoryList((prev) => prev.filter((x) => x._id !== id));
      if (activeLetterId === id) setActiveLetterId(null);
      toast.success('Letter removed from history.');
    }
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      toast.error('Please select a logo image smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setLogoSrc(String(ev.target?.result || ''));
      toast.success('Header logo added to A4 sheet, Vector PDF & Word!');
    };
    reader.readAsDataURL(f);
  };

  const handleWmFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      toast.error('Please select a watermark image smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setWatermarkSrc(String(ev.target?.result || ''));
      setWatermarkText('');
      toast.success('Image watermark applied!');
    };
    reader.readAsDataURL(f);
  };

  const filteredHistory = useMemo(() => {
    let list = [...historyList];
    if (histFolder !== 'ALL') list = list.filter((l) => l.folder === histFolder);
    if (histFavOnly) list = list.filter((l) => l.isFavorite);
    if (histSearch.trim()) {
      const q = histSearch.toLowerCase();
      list = list.filter(
        (l) =>
          (l.subject || '').toLowerCase().includes(q) ||
          (l.receiverName || '').toLowerCase().includes(q) ||
          (l.letterNo || '').toLowerCase().includes(q)
      );
    }
    list.sort((a, b) =>
      histSort === 'newest'
        ? new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        : new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
    );
    return list;
  }, [historyList, histFolder, histFavOnly, histSearch, histSort]);

  const templateCategories = useMemo(() => {
    const set = new Set(['All']);
    systemTemplates.forEach((t) => t.category && set.add(t.category));
    if (myTemplates.length) set.add('My Templates');
    return Array.from(set);
  }, [systemTemplates, myTemplates]);

  const visibleTemplates = useMemo(() => {
    if (tplCategory === 'All') return [...myTemplates, ...systemTemplates];
    if (tplCategory === 'My Templates') return myTemplates;
    return systemTemplates.filter((t) => t.category === tplCategory);
  }, [tplCategory, systemTemplates, myTemplates]);

  const docStats = useMemo(() => {
    const tmp = typeof document !== 'undefined' ? document.createElement('div') : null;
    let plain = '';
    if (tmp) {
      tmp.innerHTML = bodyHtml || '';
      plain = (tmp.innerText || tmp.textContent || '').trim();
    } else {
      plain = String(bodyHtml || '').replace(/<[^>]+>/g, ' ').trim();
    }
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const chars = plain.length;
    const paragraphs = plain ? plain.split(/\n+/).filter((p) => p.trim()).length : 0;
    return { words, chars, paragraphs, pages: screenBreakYs.length + 1 };
  }, [bodyHtml, screenBreakYs.length]);

  const marginObj = PRINT_PAGE_LAYOUT[prefs.pageMargin] || PRINT_PAGE_LAYOUT.Standard;
  const zoomFactor = Math.max(0.65, Math.min(1.25, prefs.previewZoom / 100));
  const wmOp = Math.max(0.03, Math.min(0.35, prefs.watermarkOpacity));
  const hasMeta = Boolean(letterNo.trim() || displayDate.trim());
  const hasSig = Boolean(senderName.trim() || designation.trim());
  const hasExtras = Boolean(enclosures.trim() || copyTo.trim());

  const shortcutsRef = useRef({ handleSaveToHistory, handlePrintA4, studioTab });
  shortcutsRef.current = { handleSaveToHistory, handlePrintA4, studioTab };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shortcutsRef.current.studioTab !== 'draft') return;
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        shortcutsRef.current.handleSaveToHistory('Final');
      } else if (key === 'p') {
        e.preventDefault();
        shortcutsRef.current.handlePrintA4();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-6">
      {/* STUDIO HEADER (Warm Ivory × Obsidian Pine) */}
      <div className="obsidian-vault rounded-3xl p-5 sm:p-6 text-[#F4F1EA] no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onBackToMutual}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-teal-100 transition-colors cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>{hi ? 'म्यूचुअल ट्रांसफर पर वापस' : 'Back to Mutual Transfer'}</span>
              </button>
              {onOpenTAStudio && (
                <button
                  type="button"
                  onClick={onOpenTAStudio}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C85A26]/25 hover:bg-[#C85A26]/40 border border-amber-300/30 text-[11px] font-bold text-amber-200 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet size={12} />
                  <span>{hi ? 'TA & Contingency बिल' : 'TA Bill Studio'}</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-200">
                18 Zones • Bilingual Rajbhasha • A4 PDF &amp; Word
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight flex items-center gap-2.5">
              <FilePenLine className="text-amber-300 shrink-0" size={26} />
              <span>{hi ? 'रेलवे ऑफिस लेटर स्टूडियो' : 'Indian Railways Office Letter Studio'}</span>
            </h1>
            <p className="text-xs sm:text-sm text-teal-100/80 max-w-2xl">
              {hi
                ? 'सरकारी लेटर, मेमो, ऑफिस नोट, प्रपोज़ल, सर्कुलर व D.O. लेटर मिनटों में ड्राफ्ट करें। पुराने लेटर स्कैन कर ऑटो-रिप्लाई बनाएं और Searchable A4 PDF / Word (.docx) डाउनलोड करें।'
                : 'Draft formal Letters, Memos, Office Notes, Proposals, Circulars & D.O. Letters. Scan incoming documents for instant Auto-Reply and export searchable A4 PDF or editable Word (.docx).'}
            </p>
          </div>

          <div className={cn('flex flex-wrap gap-1.5 bg-black/20 p-1.5 rounded-2xl border border-white/10 self-start lg:self-center', onSubTabChange && 'xl:hidden')}>
            {(
              [
                { id: 'draft', label: hi ? 'ड्राफ्ट व A4' : 'Draft & A4 Studio', icon: FilePenLine },
                { id: 'notesheet', label: hi ? 'नोट-शीट (DFA)' : 'Note-Sheet (DFA)', icon: FileText },
                { id: 'templates', label: hi ? 'टेम्पलेट्स' : 'Templates & Sign', icon: BookOpen },
                { id: 'history', label: hi ? 'डाक रजिस्टर' : 'Dak Register', icon: History },
                { id: 'settings', label: hi ? 'लेटरहेड सेटिंग' : 'Settings', icon: Settings2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = studioTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStudioTab(tab.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-[#FBF8F3] text-[#0A2E2E] shadow-sm'
                      : 'text-teal-100/80 hover:text-white hover:bg-white/10'
                  )}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: DRAFT & A4 STUDIO */}
      {studioTab === 'draft' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT COMPOSER PANEL */}
          <div className={cn('xl:col-span-5 glass-porcelain rounded-3xl p-4 sm:p-5 space-y-4 no-print border border-[#0A2E2E]/10 dark:border-white/10', focusEditorMode && 'hidden')}>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#0A2E2E]/10 dark:border-white/10">
              <div>
                <h2 className="text-sm font-extrabold text-[#0A2E2E] dark:text-white">
                  {hi ? 'लेटर विवरण भरें' : 'Letter Composer'}
                </h2>
                <p className="text-[11px] text-[#5C625F] dark:text-[#98A29E]">
                  {activeLetterId ? 'Editing saved letter from History' : 'Draft ready in English, Hindi or Bilingual'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold cursor-pointer border border-emerald-200 dark:border-emerald-800"
              >
                <Plus size={12} /> New Letter
              </button>
            </div>

            {/* Doc Type Pills */}
            <div className="space-y-2">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                Document Format
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DOC_TYPES.map((dt) => (
                  <button
                    key={dt}
                    type="button"
                    onClick={() => {
                      setDocType(dt);
                      setCustomDocType('');
                    }}
                    className={cn(
                      'px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer',
                      docType === dt && !customDocType
                        ? 'bg-[#0A2E2E] text-[#FBF8F3] border-[#0A2E2E] dark:bg-teal-500 dark:text-[#061D1D]'
                        : 'bg-white dark:bg-white/5 text-[#141C1B] dark:text-slate-200 border-[#0A2E2E]/12 dark:border-white/10 hover:border-[#0D6B5E]/40'
                    )}
                  >
                    {dt}
                  </button>
                ))}
              </div>
              <input
                value={customDocType}
                onChange={(e) => setCustomDocType(e.target.value)}
                placeholder="Or custom format (e.g. Press Release, Representation, Complaint)"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none focus:border-[#0D6B5E]"
              />
            </div>

            {/* Letterhead & Bilingual */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] mb-1">
                  Railway Zone / Header
                </label>
                <select
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                >
                  {orgOptions.map((o) => (
                    <option key={o.val} value={o.val}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FBF8F3] dark:bg-white/5 border border-[#0A2E2E]/10 dark:border-white/10 text-xs font-semibold cursor-pointer">
                  <span>Hindi + English Header</span>
                  <input
                    type="checkbox"
                    checked={bilingualHeader}
                    onChange={(e) => setBilingualHeader(e.target.checked)}
                    className="accent-[#0D6B5E] w-4 h-4"
                  />
                </label>
              </div>
            </div>

            {orgType === 'Manual' && (
              <textarea
                rows={2}
                value={customHeader}
                onChange={(e) => setCustomHeader(e.target.value)}
                placeholder={'Enter custom letterhead lines (one per line)\ne.g. OFFICE OF THE SR. DEE (TRS), KOTA'}
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
              />
            )}

            {/* Language + Tone + Folder */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                >
                  {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] mb-1">Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                >
                  {TONES.map((t) => <option key={t.val} value={t.val}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] mb-1">Folder</label>
                <select
                  value={folder}
                  onChange={(e) => setFolder(e.target.value as FolderType)}
                  className="w-full px-2 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                >
                  <option value="GEN">General</option>
                  <option value="IW">Inward (IW)</option>
                  <option value="OW">Outward (OW)</option>
                </select>
              </div>
            </div>

            {/* Instant Translate Action Bar when non-English language is selected */}
            {language !== 'English' && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#E4F2ED]/80 dark:bg-teal-950/50 border border-[#0D6B5E]/20 text-[11px]">
                <span className="font-semibold text-[#0A2E2E] dark:text-teal-200 truncate">
                  Target: <b>{language}</b>
                </span>
                <button
                  type="button"
                  disabled={Boolean(refining)}
                  onClick={() => handleRefine('translate', language)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {refining === 'translate' ? <Loader2 size={11} className="animate-spin" /> : <Wand2 size={11} />}
                  Translate current A4 to {language === 'Bilingual (Hindi + English)' ? 'Bilingual' : language}
                </button>
              </div>
            )}

            {/* Quick Template Chips */}
            {systemTemplates.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E]">Quick Railway Templates</span>
                  <button
                    type="button"
                    onClick={() => setStudioTab('templates')}
                    className="text-[10px] font-bold text-[#0D6B5E] dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    See all ({systemTemplates.length + myTemplates.length})
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {systemTemplates.slice(0, 5).map((t) => (
                    <button
                      key={t._id}
                      type="button"
                      onClick={() => applyTemplate(t)}
                      className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-200 hover:bg-[#d1e9e1] transition-colors cursor-pointer"
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Letter No & Date + Auto # */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E]">
                    Letter / File No.
                  </label>
                  <button
                    type="button"
                    disabled={autoNumbering}
                    onClick={handleAutoNumber}
                    className="text-[10px] font-extrabold text-[#1E3A5F] dark:text-sky-300 bg-[#E6EEF7] dark:bg-sky-950/60 px-2 py-0.5 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    {autoNumbering ? '…' : 'Auto #'}
                  </button>
                </div>
                <input
                  value={letterNo}
                  onChange={(e) => setLetterNo(e.target.value)}
                  placeholder="e.g. WR/BCT/E/2026/104"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none focus:border-[#0D6B5E]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] mb-1">Date</label>
                <input
                  type="date"
                  value={letterDate}
                  onChange={(e) => {
                    setLetterDate(e.target.value);
                    if (e.target.value) {
                      const [y, m, d] = e.target.value.split('-');
                      if (y && m && d) setDisplayDate(`${d}/${m}/${y}`);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                />
              </div>
            </div>

            {/* Priority, Due Date & Mode (for Dak Register tracking) */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-[#5C625F] mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full px-2 py-1.5 rounded-xl text-[11px] font-semibold bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
                >
                  <option value="Normal">Normal</option>
                  <option value="Immediate">Immediate</option>
                  <option value="Most Immediate">Most Immediate</option>
                  <option value="Time-Bound">Time-Bound</option>
                  <option value="Confidential">Confidential</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#5C625F] mb-1">Reply Due</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-xl text-[11px] bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#5C625F] mb-1">Mode</label>
                <select
                  value={dispatchMode}
                  onChange={(e) => setDispatchMode(e.target.value as any)}
                  className="w-full px-2 py-1.5 rounded-xl text-[11px] font-semibold bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
                >
                  <option value="eOffice">eOffice</option>
                  <option value="Email">Email</option>
                  <option value="Post">Post</option>
                  <option value="Speed Post">Speed Post</option>
                  <option value="By Hand">By Hand</option>
                </select>
              </div>
            </div>

            {/* Sender + Signature Bank + Swap */}
            <div className="space-y-2 pt-1 border-t border-[#0A2E2E]/8 dark:border-white/8">
              <div className="flex gap-1.5 items-end">
                <div className="flex-1">
                  <label className="block text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E] mb-1">
                    From (Sender Name)
                  </label>
                  <input
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Officer / Employee Name"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                  />
                </div>
                {signatures.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const s = signatures.find((x) => x.id === e.target.value);
                      if (s) {
                        setSenderName(s.name);
                        setDesignation(s.designation);
                        toast.success(`Signature applied: ${s.name}`);
                      }
                      e.target.value = '';
                    }}
                    className="h-[34px] px-2 rounded-xl text-[11px] bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none max-w-[115px]"
                    title="Pick saved signature"
                  >
                    <option value="">Sign Bank</option>
                    {signatures.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const tmp = senderName;
                    setSenderName(receiverName);
                    setReceiverName(tmp);
                  }}
                  title="Swap Sender & Receiver"
                  className="h-[34px] px-2.5 rounded-xl bg-[#FAEBE2] hover:bg-[#f4d9c8] text-[#9A3F16] border border-[#C85A26]/20 cursor-pointer shrink-0"
                >
                  <ArrowLeftRight size={14} />
                </button>
              </div>
              <input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Designation (e.g. SSE / Office Superintendent / Sr. Clerk)"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  placeholder="To (Receiver Name / Authority)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                />
                <input
                  value={receiverAddress}
                  onChange={(e) => setReceiverAddress(e.target.value)}
                  placeholder="Office / Division Address"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
                />
              </div>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (विषय)"
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none focus:border-[#0D6B5E]"
              />
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Reference (संदर्भ — optional)"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none"
              />
            </div>

            {/* Smart Scan Document Button */}
            <button
              type="button"
              onClick={() => scanInputRef.current?.click()}
              disabled={scanning}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0A2E2E]/6 hover:bg-[#0A2E2E]/12 dark:bg-teal-500/15 dark:hover:bg-teal-500/25 border border-dashed border-[#0D6B5E]/40 text-[#0A2E2E] dark:text-teal-200 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {scanning ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Scanning Document…
                </>
              ) : (
                <>
                  <ScanLine size={15} /> Scan Existing Letter (JPG / PNG / PDF) → Auto-Reply
                </>
              )}
            </button>
            <input
              ref={scanInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={handleScanUpload}
            />

            {/* Rough Points + Voice */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E]">
                  Rough Points / Details (Speak or Type)
                </label>
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all',
                    isListening
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'bg-[#FAEBE2] text-[#9A3F16] hover:bg-[#f4d9c8]'
                  )}
                >
                  {isListening ? <MicOff size={12} /> : <Mic size={12} />}
                  {isListening ? 'Stop' : 'Speak'}
                </button>
              </div>
              <textarea
                rows={4}
                value={roughPoints}
                onChange={(e) => setRoughPoints(e.target.value)}
                placeholder="Write brief points in English, Hindi or Hinglish — e.g. Need 3 days CL for sister marriage, headquarters leaving permission required, handover given to Ramesh."
                className="w-full px-3 py-2.5 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none focus:border-[#0D6B5E] resize-y"
              />
            </div>

            {/* Enclosures & Copy To + Endorsement Presets */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <textarea
                  rows={2}
                  value={enclosures}
                  onChange={(e) => setEnclosures(e.target.value)}
                  placeholder="Enclosures (संलग्नक)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none resize-none"
                />
                <textarea
                  rows={2}
                  value={copyTo}
                  onChange={(e) => setCopyTo(e.target.value)}
                  placeholder="Copy To (प्रतिलिपि — e.g. DRM, Sr. DEE)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 dark:border-white/12 outline-none resize-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {[...BUILTIN_ENDORSEMENTS, ...endorsementPresets].map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => setCopyTo(ep.copyToText)}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E6EEF7] dark:bg-sky-950/60 text-[#1E3A5F] dark:text-sky-200 hover:opacity-85 cursor-pointer"
                  >
                    + {ep.label}
                  </button>
                ))}
                {copyTo.trim() && (
                  <button
                    type="button"
                    onClick={handleSaveEndorsementPreset}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#1E3A5F]/25 text-[#1E3A5F] dark:text-sky-300 cursor-pointer"
                  >
                    Save Copy-To Preset
                  </button>
                )}
              </div>
            </div>

            {/* Optional Logo & Watermark Accordion */}
            <details className="rounded-xl bg-[#FBF8F3] dark:bg-white/5 border border-[#0A2E2E]/10 dark:border-white/10 p-2.5 text-xs">
              <summary className="font-bold text-[#0A2E2E] dark:text-teal-200 cursor-pointer select-none flex items-center justify-between">
                <span>Optional Logo &amp; Watermark</span>
                {(logoSrc || watermarkSrc || watermarkText) && (
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300">Active</span>
                )}
              </summary>
              <div className="mt-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {logoSrc && (
                      <img src={logoSrc} alt="Logo" className="w-7 h-7 object-contain rounded border border-[#0A2E2E]/15 bg-white p-0.5 shrink-0" />
                    )}
                    <label className="text-[11px] font-semibold">Header Logo {logoSrc ? '(Added)' : ''}:</label>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="px-2.5 py-1 rounded-lg bg-white dark:bg-black/30 border border-[#0A2E2E]/15 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
                      <Upload size={11} /> Upload
                      <input type="file" accept="image/*" onChange={handleLogoFile} className="hidden" />
                    </label>
                    {logoSrc && (
                      <button type="button" onClick={() => setLogoSrc('')} className="text-rose-500 text-xs font-bold cursor-pointer">
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={watermarkText}
                    onChange={(e) => {
                      setWatermarkText(e.target.value);
                      if (e.target.value) setWatermarkSrc('');
                    }}
                    placeholder="Watermark text e.g. CONFIDENTIAL"
                    className="flex-1 px-2.5 py-1.5 rounded-lg text-[11px] bg-white dark:bg-black/30 border border-[#0A2E2E]/15 outline-none"
                  />
                  <label className="px-2 py-1.5 rounded-lg bg-white dark:bg-black/30 border border-[#0A2E2E]/15 text-[11px] font-bold cursor-pointer shrink-0">
                    {watermarkSrc ? 'Change Img' : 'Img'}
                    <input type="file" accept="image/*" onChange={handleWmFile} className="hidden" />
                  </label>
                  {(watermarkSrc || watermarkText) && (
                    <button
                      type="button"
                      onClick={() => { setWatermarkSrc(''); setWatermarkText(''); }}
                      className="text-rose-500 font-bold cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                {(watermarkSrc || watermarkText) && (
                  <div className="flex items-center gap-2 text-[10.5px]">
                    <span className="font-semibold text-[#5C625F]">Opacity:</span>
                    <input
                      type="range"
                      min={0.04}
                      max={0.3}
                      step={0.02}
                      value={prefs.watermarkOpacity}
                      onChange={(e) => setPrefs((p) => ({ ...p, watermarkOpacity: Number(e.target.value) }))}
                      className="flex-1 accent-[#0D6B5E] cursor-pointer"
                    />
                    <span className="font-mono w-8 text-right">{Math.round(prefs.watermarkOpacity * 100)}%</span>
                  </div>
                )}
              </div>
            </details>

            {/* Draft Readiness Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-bold">
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border',
                  orgHeaderLines.length > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                    : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-white/5 dark:text-slate-400 dark:border-white/10'
                )}
              >
                <CheckCircle2 size={10} /> Letterhead
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border',
                  subject.trim().length > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60'
                )}
              >
                <CheckCircle2 size={10} /> Subject
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border',
                  senderName.trim().length > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60'
                )}
              >
                <CheckCircle2 size={10} /> Signatory
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border bg-[#E4F2ED] text-[#0A2E2E] border-[#0D6B5E]/20 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-700/40">
                {language}
              </span>
            </div>

            {/* Primary CTA */}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="btn-shimmer flex-1 py-3 px-4 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] dark:bg-teal-500 dark:hover:bg-teal-400 text-[#FBF8F3] dark:text-[#061D1D] text-sm font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Drafting Official Letter…
                  </>
                ) : (
                  <>
                    <Sparkles size={16} /> Draft Official Letter
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSaveTplOpen(true)}
                className="px-3.5 py-3 rounded-xl bg-[#FAEBE2] hover:bg-[#f4d9c8] text-[#9A3F16] border border-[#C85A26]/20 text-xs font-extrabold cursor-pointer shrink-0"
                title="Save as Personal Template"
              >
                <Save size={15} />
              </button>
            </div>
          </div>

          {/* RIGHT LIVE A4 PAPER DESK */}
          <div className={cn('space-y-3', focusEditorMode ? 'xl:col-span-12' : 'xl:col-span-7')}>
            {/* Smart Refine Bar */}
            <div className="glass-porcelain rounded-2xl p-2.5 flex flex-wrap items-center gap-1.5 no-print border border-[#0A2E2E]/10 dark:border-white/10">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0A2E2E] dark:text-teal-300 px-2">
                <Wand2 size={13} /> Polish:
              </span>
              {[
                { id: 'formal', label: 'Formal' },
                { id: 'concise', label: 'Concise' },
                { id: 'expand', label: 'Expand' },
                { id: 'polite', label: 'Polite' },
                { id: 'strict', label: 'Strict' },
                { id: 'to-hindi', label: '→ Hindi' },
                { id: 'to-english', label: '→ English' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  disabled={Boolean(refining)}
                  onClick={() => handleRefine(btn.id)}
                  className="px-2.5 py-1 rounded-lg bg-[#FBF8F3] hover:bg-[#E4F2ED] dark:bg-white/5 dark:hover:bg-teal-950/60 border border-[#0A2E2E]/10 dark:border-white/10 text-[11px] font-bold text-[#141C1B] dark:text-slate-200 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {refining === btn.id && <Loader2 size={11} className="animate-spin" />}
                  {btn.label}
                </button>
              ))}
              {language !== 'English' && language !== 'Hindi' && (
                <button
                  type="button"
                  disabled={Boolean(refining)}
                  onClick={() => handleRefine('translate', language)}
                  className="px-2.5 py-1 rounded-lg bg-[#E4F2ED] hover:bg-[#d2e9e0] border border-[#0D6B5E]/25 text-[11px] font-bold text-[#0A2E2E] cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {refining === 'translate' && <Loader2 size={11} className="animate-spin" />}
                  → {language === 'Bilingual (Hindi + English)' ? 'Bilingual' : language}
                </button>
              )}
              <span className="ml-auto hidden md:inline text-[10px] font-mono text-[#5C625F] dark:text-[#98A29E] mr-1">
                Ctrl+S Save · Ctrl+P Print
              </span>
              <button
                type="button"
                disabled={savingHistory}
                onClick={() => handleSaveToHistory('Final')}
                className="ml-auto md:ml-0 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#C85A26] hover:opacity-90 text-white text-[11px] font-extrabold cursor-pointer"
              >
                {savingHistory ? <Loader2 size={11} className="animate-spin" /> : <Save size={12} />}
                Save Edits
              </button>
            </div>

            {/* MS WORD-GRADE FORMATTING RIBBON */}
            <WordEditorRibbon
              fontFamily={prefs.fontFamily}
              onFontFamilyChange={(font) => setPrefs((p) => ({ ...p, fontFamily: font }))}
              lineSpacing={lineSpacing}
              onLineSpacingChange={setLineSpacing}
              pageMargin={prefs.pageMargin}
              onPageMarginChange={(m) => setPrefs((p) => ({ ...p, pageMargin: m }))}
              onExec={applyFormat}
              onFontSize={applyFontSize}
              onBlockStyle={applyBlockStyle}
              onCaseTransform={applyCaseTransform}
              onToggleFirstLineIndent={applyFirstLineIndent}
              onInsertTable={insertCustomTable}
              onInsertText={insertInlineText}
              onInsertPageBreak={insertManualPageBreak}
              onClearPage={handleReset}
              onFindReplace={handleFindReplace}
              countMatches={countBodyMatches}
              focusMode={focusEditorMode}
              onToggleFocusMode={() => setFocusEditorMode((v) => !v)}
            />

            {/* A4 DESK + MARGIN RULER */}
            <div className="office-page-desk overflow-x-auto custom-scrollbar">
              <div
                className="office-print-scale mx-auto"
                style={{
                  width: '210mm',
                  transform: zoomFactor === 1 ? 'none' : `scale(${zoomFactor})`,
                  transformOrigin: 'top center',
                  marginBottom: zoomFactor < 1 ? `${-(1 - zoomFactor) * 260}px` : undefined,
                }}
              >
                <A4MarginRuler leftMm={marginObj.left} rightMm={marginObj.right} />
                <div
                  ref={paperRef}
                  className="office-print-page"
                  style={{
                    padding: `${marginObj.top}mm ${marginObj.right}mm ${marginObj.bottom}mm ${marginObj.left}mm`,
                    fontFamily: prefs.fontFamily,
                    lineHeight: lineSpacing,
                    ['--wm-op' as any]: String(wmOp),
                    ['--wm-text-a' as any]: String(Math.min(0.22, wmOp * 0.85)),
                    boxShadow: prefs.paperShadowStrong
                      ? '0 18px 46px rgba(10,46,46,0.22)'
                      : '0 2px 12px rgba(0,0,0,0.08)',
                    border: prefs.pageBorder ? '1.5px solid #475569' : '1px solid #e2ddd3',
                  }}
                >
                  {screenBreakYs.map((ty, idx) => (
                    <div
                      key={idx}
                      className="virtual-page-break-guides no-print pointer-events-none absolute left-0 right-0 z-[4] border-t border-dashed border-slate-400/70"
                      style={{ top: ty }}
                    >
                      <span className="absolute right-2 -top-3 bg-slate-100 text-slate-600 text-[9px] font-mono px-1.5 py-0.5 rounded">
                        Page {idx + 2}
                      </span>
                    </div>
                  ))}

                  {watermarkSrc && (
                    <div className="wm-image-layer">
                      <img src={watermarkSrc} alt="" />
                    </div>
                  )}
                  {watermarkText && <div className="wm-text-layer">{watermarkText}</div>}

                  {/* Official Priority Stamp */}
                  {priority !== 'Normal' && (
                    <div
                      style={{
                        textAlign: 'right',
                        fontSize: '9.5pt',
                        fontWeight: 800,
                        letterSpacing: '0.08em',
                        color: '#9f1239',
                        marginBottom: '6px',
                      }}
                    >
                      {priority.toUpperCase()}
                    </div>
                  )}

                  {/* Letterhead */}
                  {(logoSrc || orgHeaderLines.length > 0) && (
                    <div className="text-center mb-3 pb-2 border-b-2 border-[#0A2E2E]">
                      {logoSrc && (
                        <img
                          src={logoSrc}
                          alt="Organization Logo"
                          style={{ maxHeight: '72px', margin: '0 auto 6px', display: 'block' }}
                        />
                      )}
                      {orgHeaderLines.map((line, i) => (
                        <div
                          key={i}
                          className={/[\u0900-\u097F]/.test(line) ? 'paper-dept-hi' : 'paper-dept'}
                        >
                          {line}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Meta Row */}
                  {(prefs.showMetaAlways || hasMeta) && (
                    <div className="meta-row">
                      <span
                        ref={metaNoRef}
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => {
                          const txt = (e.currentTarget.textContent || '').replace(/^(No|पत्रांक):\s*/i, '').trim();
                          setLetterNo(txt);
                        }}
                        style={{ outline: 'none', minWidth: '45%' }}
                      />
                      <span
                        ref={metaDateRef}
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => {
                          const txt = (e.currentTarget.textContent || '').replace(/^(Date|दिनांक):\s*/i, '').trim();
                          setDisplayDate(txt);
                        }}
                        style={{ outline: 'none', minWidth: '40%', textAlign: 'right' }}
                      />
                    </div>
                  )}

                  {/* Editable Letter Body */}
                  <div
                    ref={letterBodyRef}
                    className="letter-body"
                    contentEditable={!generating}
                    suppressContentEditableWarning
                    spellCheck={prefs.spellcheck}
                    onPaste={(e) => {
                      if (!prefs.smarterPaste) return;
                      e.preventDefault();
                      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Tab' && prefs.tabInsertsSpaces) {
                        e.preventDefault();
                        document.execCommand('insertText', false, '    ');
                      }
                    }}
                    onInput={(e) => {
                      const html = e.currentTarget.innerHTML;
                      lastSyncedHtmlRef.current = html;
                      setBodyHtml(html);
                    }}
                    style={{
                      outline: 'none',
                      minHeight: '380px',
                      textAlign: prefs.bodyTextAlign,
                      lineHeight: lineSpacing,
                    }}
                  />

                  {/* Signature Block */}
                  {(prefs.showSignatureAlways || hasSig) && (
                    <div className="signature-section">
                      <b
                        ref={senderOutRef}
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => setSenderName((e.currentTarget.textContent || '').trim())}
                        style={{ fontSize: '12pt', outline: 'none', display: 'block', minHeight: '1.2em' }}
                      />
                      <i
                        ref={desigOutRef}
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => setDesignation((e.currentTarget.textContent || '').trim())}
                        style={{ fontSize: '11pt', outline: 'none', display: 'block', minHeight: '1.1em' }}
                      />
                    </div>
                  )}

                  {/* Enclosures & Copy To */}
                  {(prefs.showExtrasAlways || hasExtras) && (
                    <div style={{ marginTop: '16px', fontSize: '11pt' }}>
                      <div
                        ref={enclOutRef}
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          setEnclosures((e.currentTarget.textContent || '').replace(/^(Encl|संलग्नक):\s*/i, '').trim())
                        }
                        style={{ outline: 'none', minHeight: '1em', marginBottom: '4px' }}
                      />
                      <div
                        ref={copyOutRef}
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          setCopyTo((e.currentTarget.textContent || '').replace(/^(Copy to|प्रतिलिपि):\s*/i, '').trim())
                        }
                        style={{ outline: 'none', minHeight: '1em' }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* MS WORD STATUS BAR */}
            <WordStatusBar
              words={docStats.words}
              chars={docStats.chars}
              paragraphs={docStats.paragraphs}
              pages={docStats.pages}
              language={language}
              zoom={prefs.previewZoom}
              onZoomChange={(z) => setPrefs((p) => ({ ...p, previewZoom: z }))}
            />

            {/* EXPORT & SHARE BAR */}
            <div className="glass-porcelain rounded-2xl p-3 flex flex-wrap items-center justify-center sm:justify-between gap-2 no-print border border-[#0A2E2E]/10 dark:border-white/10">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePrintA4}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] text-[#FBF8F3] text-xs font-extrabold cursor-pointer shadow-sm"
                  title="Save crisp native vector PDF or print in Hindi, English & all Indian languages"
                >
                  <Printer size={14} /> Print / Vector PDF (All Languages)
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={exportingPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-60"
                >
                  {exportingPdf ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
                  Searchable PDF
                </button>
                <button
                  type="button"
                  onClick={handleDownloadDocx}
                  disabled={exportingDocx}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-60"
                >
                  {exportingDocx ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  Word (.docx)
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyPlain}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl glass-chip text-xs font-bold cursor-pointer"
                >
                  <Copy size={13} /> Copy
                </button>
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
                >
                  <MessageCircle size={13} /> WhatsApp
                </button>
                <button
                  type="button"
                  onClick={handleEmailShare}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl glass-chip text-xs font-bold cursor-pointer"
                >
                  <Mail size={13} /> Mail
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEMPLATES & SIGNATURE BANK */}
      {studioTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 glass-porcelain rounded-3xl p-5 space-y-4 border border-[#0A2E2E]/10 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#0A2E2E] dark:text-white">
                  Official Indian Railways Templates
                </h2>
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                  Click any template to load it straight into the Draft Composer.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {templateCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTplCategory(cat)}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border',
                      tplCategory === cat
                        ? 'bg-[#0A2E2E] text-[#FBF8F3] border-[#0A2E2E]'
                        : 'bg-white dark:bg-white/5 border-[#0A2E2E]/12 text-[#5C625F] dark:text-[#98A29E]'
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleTemplates.map((tpl) => (
                <div
                  key={tpl._id}
                  className="rounded-2xl bg-white dark:bg-black/25 border border-[#0A2E2E]/10 dark:border-white/10 p-4 flex flex-col gap-2 hover:border-[#0D6B5E]/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-200">
                        {tpl.docType} • {tpl.category || 'Custom'}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#0A2E2E] dark:text-white mt-1.5">
                        {tpl.title}
                      </h3>
                    </div>
                    {!tpl.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl._id)}
                        className="text-rose-400 hover:text-rose-600 cursor-pointer p-1"
                        title="Delete personal template"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#141C1B] dark:text-slate-200 line-clamp-1">
                    {tpl.subject}
                  </p>
                  <p className="text-[11px] text-[#5C625F] dark:text-[#98A29E] line-clamp-2 flex-1">
                    {tpl.roughPoints}
                  </p>
                  <button
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="mt-1 py-1.5 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] text-[#FBF8F3] text-xs font-bold cursor-pointer"
                  >
                    Use Template →
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 glass-porcelain rounded-3xl p-5 space-y-4 border border-[#0A2E2E]/10 dark:border-white/10">
            <div>
              <h2 className="text-base font-extrabold text-[#0A2E2E] dark:text-white flex items-center gap-2">
                <UserCheck size={17} className="text-[#0D6B5E]" /> Officer Signature Bank
              </h2>
              <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                Save frequent officers/signatories for 1-click insertion in letters.
              </p>
            </div>

            <div className="space-y-2">
              <input
                value={newSigName}
                onChange={(e) => setNewSigName(e.target.value)}
                placeholder="Officer / Sender Name"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              />
              <input
                value={newSigDesig}
                onChange={(e) => setNewSigDesig(e.target.value)}
                placeholder="Designation (e.g. Sr. DEE / Office Supdt.)"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              />
              <button
                type="button"
                onClick={handleAddSignature}
                className="w-full py-2 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Plus size={14} /> Add to Signature Bank
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#0A2E2E]/10 dark:border-white/10">
              {signatures.length === 0 ? (
                <p className="text-xs text-[#5C625F] text-center py-6">No signatures saved yet.</p>
              ) : (
                signatures.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/10"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#0A2E2E] dark:text-white truncate">{s.name}</div>
                      <div className="text-[11px] text-[#5C625F] truncate">{s.designation}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSenderName(s.name);
                          setDesignation(s.designation);
                          setStudioTab('draft');
                          toast.success(`Applied ${s.name}`);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#E4F2ED] text-[#0A2E2E] text-[10px] font-bold cursor-pointer"
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSignature(s.id)}
                        className="p-1 text-rose-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: NOTE-SHEET (DFA) */}
      {studioTab === 'notesheet' && (
        <OfficeNoteSheetPanel
          defaultHeader={orgHeaderLines.join('\n') || customHeader || 'INDIAN RAILWAYS\nESTABLISHMENT BRANCH'}
          defaultSenderName={senderName}
          defaultDesignation={designation}
          defaultFileNo={letterNo}
          onOpenInEditor={(payload) => {
            setDocType(payload.docType);
            setLetterNo(payload.letterNo);
            setSubject(payload.subject);
            setReference(payload.reference);
            setRoughPoints(payload.roughPoints);
            setLanguage(payload.language);
            lastSyncedHtmlRef.current = '';
            setBodyHtml(sanitizeClientHtml(payload.bodyHtml));
            setStudioTab('draft');
            toast.success('Note-Sheet opened in A4 Editor for PDF/DOCX export.');
          }}
        />
      )}

      {/* TAB 3: IW/OW DAK REGISTER & DISPATCH TRACKER */}
      {studioTab === 'history' && (
        <DakRegisterPanel
          isLoggedIn={Boolean(user)}
          loading={historyLoading}
          letters={historyList}
          onRequireAuth={() =>
            onRequireAuth('login', 'Sign in to access your IW/OW Dak Register & Saved Letters.')
          }
          onOpenLetter={handleOpenFromHistory}
          onToggleFavorite={handleToggleFav}
          onDeleteLetter={handleDeleteHistory}
          onTrackingUpdated={(id, patch) => {
            setHistoryList((prev) =>
              prev.map((item) => (item._id === id ? { ...item, ...patch } : item))
            );
          }}
        />
      )}

      {/* TAB 4: LETTERHEAD & EDITOR SETTINGS */}
      {studioTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="glass-porcelain rounded-3xl p-5 space-y-3 border border-[#0A2E2E]/10 dark:border-white/10">
            <h2 className="text-base font-extrabold text-[#0A2E2E] dark:text-white">Default Office Letterhead</h2>
            <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
              Auto-fill your Railway Zone, File Prefix and Officer Signature every time you open the studio.
            </p>
            <div>
              <label className="block text-[11px] font-bold text-[#5C625F] mb-1">Default Railway Zone</label>
              <select
                value={defaultOrgType}
                onChange={(e) => setDefaultOrgType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              >
                {orgOptions.map((o) => <option key={o.val} value={o.val}>{o.label}</option>)}
              </select>
            </div>
            {defaultOrgType === 'Manual' && (
              <textarea
                rows={2}
                value={defaultCustomHeader}
                onChange={(e) => setDefaultCustomHeader(e.target.value)}
                placeholder="Custom letterhead lines"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              />
            )}
            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/10 text-xs font-semibold cursor-pointer">
              <span>Show Bilingual (Hindi + English) Header by default</span>
              <input
                type="checkbox"
                checked={defaultBilingual}
                onChange={(e) => setDefaultBilingual(e.target.checked)}
                className="accent-[#0D6B5E] w-4 h-4"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={defaultSenderName}
                onChange={(e) => setDefaultSenderName(e.target.value)}
                placeholder="Default Sender Name"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              />
              <input
                value={defaultDesignation}
                onChange={(e) => setDefaultDesignation(e.target.value)}
                placeholder="Default Designation"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              />
              <input
                value={defaultDepartment}
                onChange={(e) => setDefaultDepartment(e.target.value)}
                placeholder="Department / Branch"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              />
              <input
                value={defaultLetterPrefix}
                onChange={(e) => setDefaultLetterPrefix(e.target.value)}
                placeholder="Default File Prefix e.g. WR/BCT/E/"
                className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/25 border border-[#0A2E2E]/12 outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveOfficeProfile}
              disabled={savingProfile}
              className="w-full py-2.5 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] text-[#FBF8F3] text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
            >
              {savingProfile ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Save Default Letterhead
            </button>
          </div>

          <div className="glass-porcelain rounded-3xl p-5 space-y-3 border border-[#0A2E2E]/10 dark:border-white/10">
            <h2 className="text-base font-extrabold text-[#0A2E2E] dark:text-white">A4 Editor &amp; Print Preferences</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-[#5C625F] mb-1">Page Margins</label>
                <select
                  value={prefs.pageMargin}
                  onChange={(e) => setPrefs((p) => ({ ...p, pageMargin: e.target.value as any }))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/12"
                >
                  <option value="Standard">Standard (18/20/25 mm)</option>
                  <option value="Narrow">Narrow (12 mm)</option>
                  <option value="Wide">Wide (25 mm)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#5C625F] mb-1">Font Family</label>
                <select
                  value={prefs.fontFamily}
                  onChange={(e) => setPrefs((p) => ({ ...p, fontFamily: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/12"
                >
                  <option value="Times New Roman">Times New Roman</option>
                  <option value="Arial">Arial</option>
                  <option value="Calibri">Calibri</option>
                  <option value="Noto Sans Devanagari, Times New Roman">Noto Sans Devanagari</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#5C625F] mb-1">Default Alignment</label>
                <select
                  value={prefs.bodyTextAlign}
                  onChange={(e) => setPrefs((p) => ({ ...p, bodyTextAlign: e.target.value as any }))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/12"
                >
                  <option value="justify">Justify</option>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#5C625F] mb-1">PDF Sharpness</label>
                <select
                  value={String(prefs.pdfScale)}
                  onChange={(e) => setPrefs((p) => ({ ...p, pdfScale: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/12"
                >
                  <option value="1.5">1.5× (Fast)</option>
                  <option value="2">2.0× (Crisp Default)</option>
                  <option value="2.5">2.5× (Ultra Sharp)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {(
                [
                  ['showMetaAlways', 'Always show Letter No. & Date row'],
                  ['showSignatureAlways', 'Always show Signature block'],
                  ['showExtrasAlways', 'Always show Enclosures & Copy To rows'],
                  ['spellcheck', 'Enable browser spellcheck underline'],
                  ['smarterPaste', 'Paste as plain text (strip external styling)'],
                  ['tabInsertsSpaces', 'Tab key inserts 4 spaces inside body'],
                  ['pageBorder', 'Show crisp dark border around A4 page'],
                  ['paperShadowStrong', 'Enhanced desk paper shadow'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-black/25 border border-[#0A2E2E]/10 text-xs font-semibold cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[key])}
                    onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                    className="accent-[#0D6B5E] w-4 h-4"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SCAN ACTION MODAL */}
      {scanModal.open && (
        <div className="fixed inset-0 z-50 bg-[#061D1D]/70 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-[#FBF8F3] dark:bg-[#121716] rounded-3xl p-6 w-full max-w-xl shadow-2xl border border-[#0A2E2E]/15 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white flex items-center gap-2">
                  <ScanLine className="text-[#0D6B5E]" size={20} /> Scan Complete!
                </h3>
                <p className="text-xs text-[#5C625F]">{scanModal.summary || 'Document read successfully.'}</p>
              </div>
              <button
                type="button"
                onClick={() => setScanModal((m) => ({ ...m, open: false }))}
                className="p-1 text-[#5C625F] hover:text-black cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {(scanModal.detectedLetterNo || scanModal.detectedSubject || scanModal.detectedSender) && (
              <div className="rounded-xl bg-[#E4F2ED]/70 dark:bg-teal-950/50 border border-[#0D6B5E]/20 p-3 text-xs space-y-1">
                {scanModal.detectedLetterNo && <div><b>Letter No:</b> {scanModal.detectedLetterNo} {scanModal.detectedDate && `(${scanModal.detectedDate})`}</div>}
                {scanModal.detectedSender && <div><b>From:</b> {scanModal.detectedSender}</div>}
                {scanModal.detectedSubject && <div><b>Subject:</b> {scanModal.detectedSubject}</div>}
                <label className="flex items-center gap-2 pt-1 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scanModal.autoFillMeta}
                    onChange={(e) => setScanModal((m) => ({ ...m, autoFillMeta: e.target.checked }))}
                    className="accent-[#0D6B5E]"
                  />
                  Auto-fill Subject, Reference &amp; Receiver fields
                </label>
              </div>
            )}

            <textarea
              rows={5}
              value={scanModal.extractedText}
              onChange={(e) => setScanModal((m) => ({ ...m, extractedText: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/30 border border-[#0A2E2E]/15 outline-none font-mono"
            />

            <div className="flex items-center gap-3 text-xs">
              <label className="font-bold text-[#0A2E2E] dark:text-teal-200">Target Length (A4 Pages):</label>
              <input
                type="number"
                min={1}
                max={5}
                value={scanModal.pages}
                onChange={(e) => setScanModal((m) => ({ ...m, pages: Math.max(1, Math.min(5, Number(e.target.value) || 1)) }))}
                className="w-16 px-2 py-1 rounded-lg bg-white border border-[#0A2E2E]/20 text-center font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyScanAction('reply')}
                className="py-2.5 px-3 rounded-xl bg-[#0A2E2E] text-[#FBF8F3] text-xs font-extrabold cursor-pointer"
              >
                Auto-Reply Letter
              </button>
              <button
                type="button"
                onClick={() => applyScanAction('note')}
                className="py-2.5 px-3 rounded-xl bg-[#C85A26] text-white text-xs font-extrabold cursor-pointer"
              >
                Office Note Summary
              </button>
              <button
                type="button"
                onClick={() => applyScanAction('copy')}
                className="py-2.5 px-3 rounded-xl bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Re-Type Exact Copy
              </button>
            </div>

            <div className="flex gap-2">
              <input
                value={scanModal.customInstr}
                onChange={(e) => setScanModal((m) => ({ ...m, customInstr: e.target.value }))}
                placeholder="Custom task e.g. Translate to Hindi & prepare Memo…"
                className="flex-1 px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/30 border border-[#0A2E2E]/15 outline-none"
              />
              <button
                type="button"
                onClick={() => applyScanAction('custom')}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAVE PERSONAL TEMPLATE MODAL */}
      {saveTplOpen && (
        <div className="fixed inset-0 z-50 bg-[#061D1D]/70 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-[#FBF8F3] dark:bg-[#121716] rounded-3xl p-6 w-full max-w-md shadow-2xl border border-[#0A2E2E]/15 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#0A2E2E] dark:text-white">
                Save as Personal Template
              </h3>
              <button type="button" onClick={() => setSaveTplOpen(false)} className="cursor-pointer">
                <X size={17} />
              </button>
            </div>
            <input
              value={newTplTitle}
              onChange={(e) => setNewTplTitle(e.target.value)}
              placeholder="Template Title (e.g. Monthly Safety Report)"
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/30 border border-[#0A2E2E]/15 outline-none"
            />
            <select
              value={newTplCategory}
              onChange={(e) => setNewTplCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-black/30 border border-[#0A2E2E]/15 outline-none"
            >
              {['Custom', 'Leave', 'Transfer', 'Establishment', 'Works/Stores', 'Grievance'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSaveTemplate}
              className="w-full py-2.5 rounded-xl bg-[#0A2E2E] text-[#FBF8F3] text-xs font-extrabold cursor-pointer"
            >
              Save Template
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolBtn({
  onClick,
  title,
  children,
}: {
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#141C1B] dark:text-slate-200 hover:bg-[#E4F2ED] dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
    >
      {children}
    </button>
  );
}
