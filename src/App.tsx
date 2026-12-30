import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Toaster, toast } from 'sonner';
import {
  Home,
  Users,
  Search,
  ShieldCheck,
  LogOut,
  MessageSquare,
  UserCircle,
  Shield,
  Sparkles,
  BookOpen,
  Bookmark,
  Clock,
  BarChart3,
  Sun,
  Moon,
  Menu,
  X,
  ArrowLeftRight,
  WifiOff,
  Languages,
  Compass,
  LogIn,
  Lock,
  Command as CommandIcon,
  FileCheck2,
  PlusCircle,
  Download,
  ChevronDown,
  Calculator,
  FileSpreadsheet,
  FilePenLine,
  Info,
  Layers,
  Mail,
  CalendarDays,
  FileText,
  Star,
} from 'lucide-react';
import type { TransferCardData } from './components/TransferCard';
import ExploreHome from './components/ExploreHome';
import NotificationsCenter from './components/NotificationsCenter';
import AIChatbot from './components/AIChatbot';
import { BrandLogo } from './components/ui/BrandLogo';
import { WorkspaceSwitcher, WorkspaceDiscoveryStrip } from './components/WorkspaceSwitcher';
import { SmoothScrollProvider } from './components/ui/SmoothScrollProvider';
import { CommandSearchModal } from './components/ui/CommandSearchModal';
import { UserProvider, useUser } from './context/UserContext';
import { apiFetch } from './lib/api';
import { t } from './lib/i18n';
import { cn } from './lib/cn';
import {
  WORKSPACES,
  WORKSPACE_DISCOVERY_DISMISSED_KEY,
  getStoredDefaultWorkspace,
  getWorkspaceDef,
  inferWorkspaceFromTab,
  isValidWorkspaceId,
  setStoredDefaultWorkspace,
  type OfficeSubTab,
  type TaSubTab,
  type WorkspaceId,
} from './config/workspaces';
import {
  STATIC_SEO_PATHS,
  resolveSeoMetadataForPath,
} from './data/seoData';

const Dashboard = lazy(() => import('./components/Dashboard'));
const Matchmaker = lazy(() => import('./components/Matchmaker'));
const SearchFilter = lazy(() => import('./components/SearchFilter'));
const OnboardingForm = lazy(() => import('./components/OnboardingForm'));
const ChatList = lazy(() => import('./components/ChatList'));
const UserProfile = lazy(() => import('./components/UserProfile'));
const AISuggestions = lazy(() => import('./components/AISuggestions'));
const SavedMatches = lazy(() => import('./components/SavedMatches'));
const TransferHistory = lazy(() => import('./components/TransferHistory'));
const QuickPostModal = lazy(() => import('./components/QuickPostModal'));
const AdvancedRuleChecker = lazy(() => import('./components/AdvancedRuleChecker'));
const RailwayRuleGuide = lazy(() => import('./components/RailwayRuleGuide'));
const ZoneDemandHeatmap = lazy(() => import('./components/ZoneDemandHeatmap'));
const FormsProformaStudio = lazy(() => import('./components/FormsProformaStudio'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));
const ArchitectureDocs = lazy(() => import('./components/ArchitectureDocs'));
const LegalPages = lazy(() => import('./components/LegalPages'));
const SeniorityPayCalculator = lazy(() => import('./components/SeniorityPayCalculator'));
const TACalculatorStudio = lazy(() => import('./components/TACalculatorStudio'));
const OfficeLetterStudio = lazy(() => import('./components/OfficeLetterStudio'));
const ListingDetailView = lazy(() => import('./components/ListingDetailView'));

function resolveSeoPath(pathname: string): {
  tab: string;
  query?: string;
  title?: string;
  description?: string;
} {
  return resolveSeoMetadataForPath(pathname);
}

function updateSeoHead(title?: string, description?: string, pathOverride?: string) {
  if (typeof document === 'undefined') return;
  if (title) document.title = title;
  if (description) {
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', description);
  }
  const canonicalPath = pathOverride || window.location.pathname || '/';
  const href = `${window.location.origin}${canonicalPath}`;
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function TabLoader() {
  return (
    <div className="py-24 text-center text-[#5C625F]">
      <div className="w-7 h-7 border-2 border-[#0A2E2E]/20 border-t-[#0A2E2E] dark:border-t-teal-400 rounded-full animate-spin mx-auto mb-3" />
      <span className="text-xs font-medium">Loading…</span>
    </div>
  );
}

const PROTECTED_TABS = new Set([
  'dashboard',
  'chats',
  'saved',
  'history',
  'profile',
  'suggestions',
  'admin',
]);

function AppContent() {
  const { user, loading, logout } = useUser();
  const [activeTab, setActiveTab] = useState<string>('explore');
  const [defaultWorkspace, setDefaultWorkspace] = useState<WorkspaceId>(() => getStoredDefaultWorkspace());
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('mutual');
  const [taSubTab, setTaSubTab] = useState<TaSubTab>('generator');
  const [taNewNonce, setTaNewNonce] = useState(0);
  const [officeSubTab, setOfficeSubTab] = useState<OfficeSubTab>('draft');
  const [officeNewNonce, setOfficeNewNonce] = useState(0);
  const [discoveryDismissed, setDiscoveryDismissed] = useState(() => {
    try {
      return localStorage.getItem(WORKSPACE_DISCOVERY_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const userNavigatedRef = useRef(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [quickPostOpen, setQuickPostOpen] = useState(false);
  const [prefillPartner, setPrefillPartner] = useState<TransferCardData | null>(null);
  const [activeListingId, setActiveListingId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [pendingSearch, setPendingSearch] = useState<{ query: string; nonce: number } | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [siteConfig, setSiteConfig] = useState<any>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');
  const [lang, setLang] = useState<'en' | 'hi'>(() =>
    localStorage.getItem('appLang') === 'hi' ? 'hi' : 'en'
  );
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [authModal, setAuthModal] = useState<{
    open: boolean;
    mode: 'login' | 'register';
    reason?: string;
  }>({
    open: false,
    mode: 'login',
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        toast.success('IRMutual App installed on your home screen!');
      }
      setInstallPrompt(null);
    } catch {
      setInstallPrompt(null);
    }
  };

  const handleSaveAlert = async (query: string) => {
    const cleanQ = query.trim();
    if (!cleanQ) return;
    if (!user) {
      openAuth('register', 'Sign in or register free to receive automatic Match Alerts when a partner joins!');
      return;
    }
    const { ok, data } = await apiFetch('/api/alerts', {
      method: 'POST',
      body: JSON.stringify({ query: cleanQ }),
    });
    if (ok) {
      toast.success(data?.message || t(lang, 'alertSaved'));
    } else {
      toast.error(data?.message || 'Could not create alert.');
    }
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('darkMode', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('appLang', lang);
  }, [lang]);

  useEffect(() => {
    apiFetch('/api/config/public').then(({ ok, data }) => {
      if (ok && data) {
        setSiteConfig(data);
        const code = String(data.googleSiteVerification || '').trim();
        if (code && !document.querySelector('meta[name="google-site-verification"]')) {
          const m = document.createElement('meta');
          m.setAttribute('name', 'google-site-verification');
          m.setAttribute('content', code);
          document.head.appendChild(m);
        }
      }
    });
  }, []);

  // Parse clean SEO URLs on initial load & browser back/forward
  const handleDraftAnnexure = (item: TransferCardData) => {
    setPrefillPartner(item);
    handleNavigate('forms');
    toast.success(`Partner ${item.name} pre-filled into Joint Annexure-A!`);
  };

  useEffect(() => {
    const applyLocation = () => {
      const urlParams = new URLSearchParams(window.location.search);
      const qParam = urlParams.get('q');
      const mList = window.location.pathname.match(/^\/listing\/([a-f0-9]{24})\/?$/i);
      if (mList) {
        setActiveListingId(mList[1]);
        setActiveTab('listing');
        updateSeoHead('Mutual Transfer Listing | IRMutual', undefined, window.location.pathname);
        return;
      }
      setActiveListingId(null);
      const urlPath = window.location.pathname;
      const isRootUntouched = (urlPath === '/' || urlPath === '') && !qParam;
      if (isRootUntouched && !userNavigatedRef.current) {
        const pref = getStoredDefaultWorkspace();
        setDefaultWorkspace(pref);
        setActiveWorkspace(pref);
        const targetTab = getWorkspaceDef(pref).defaultTab;
        setActiveTab(targetTab);
        const resolvedRoot = resolveSeoPath('/');
        if (resolvedRoot) updateSeoHead(resolvedRoot.title, resolvedRoot.description, '/');
        return;
      }
      const resolved = resolveSeoPath(urlPath);
      if (resolved) {
        setActiveTab(resolved.tab);
        setActiveWorkspace((prev) => inferWorkspaceFromTab(resolved.tab, prev));
        updateSeoHead(resolved.title, resolved.description, urlPath);
        if (resolved.query) {
          setPendingSearch({ query: resolved.query, nonce: Date.now() });
        } else if (qParam) {
          setPendingSearch({ query: qParam, nonce: Date.now() });
        }
      } else if (qParam) {
        setActiveTab('explore');
        setActiveWorkspace('mutual');
        setPendingSearch({ query: qParam, nonce: Date.now() });
      }
    };
    applyLocation();
    window.addEventListener('popstate', applyLocation);
    return () => window.removeEventListener('popstate', applyLocation);
  }, []);

  // Sync user's DB-saved preferredWorkspace after auth resolves
  useEffect(() => {
    const pref = user?.preferredWorkspace;
    if (!pref || !isValidWorkspaceId(pref)) return;
    setDefaultWorkspace(pref);
    setStoredDefaultWorkspace(pref);
    const urlParams = new URLSearchParams(window.location.search);
    const isRootUntouched =
      (window.location.pathname === '/' || window.location.pathname === '') && !urlParams.get('q');
    if (isRootUntouched && !userNavigatedRef.current) {
      setActiveWorkspace(pref);
      setActiveTab(getWorkspaceDef(pref).defaultTab);
    }
  }, [user?.preferredWorkspace]);

  const dismissDiscovery = () => {
    setDiscoveryDismissed(true);
    try {
      localStorage.setItem(WORKSPACE_DISCOVERY_DISMISSED_KEY, '1');
    } catch {}
  };

  const handleSwitchWorkspace = (wsId: WorkspaceId) => {
    userNavigatedRef.current = true;
    setActiveWorkspace(wsId);
    const def = getWorkspaceDef(wsId);
    setActiveTab(def.defaultTab);
    if (wsId === 'ta') setTaSubTab('generator');
    if (wsId === 'office') setOfficeSubTab('draft');
    dismissDiscovery();
    setMobileMenuOpen(false);
    if (window.location.pathname !== def.path) {
      window.history.pushState({}, '', def.path);
      const resolved = resolveSeoPath(def.path);
      if (resolved) updateSeoHead(resolved.title, resolved.description, def.path);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePinDefaultWorkspace = async (wsId: WorkspaceId) => {
    setDefaultWorkspace(wsId);
    setStoredDefaultWorkspace(wsId);
    const def = getWorkspaceDef(wsId);
    if (user) {
      apiFetch('/api/users/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredWorkspace: wsId }),
      }).catch(() => {});
    }
    toast.success(
      lang === 'hi'
        ? `${def.nameHi} अब आपका डिफ़ॉल्ट होम (irmutual.in) है!`
        : `${def.name} pinned as your default home on irmutual.in!`
    );
  };

  // Global Alt+1 / Alt+2 / Alt+3 workspace switcher shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === '1') {
        e.preventDefault();
        handleSwitchWorkspace('mutual');
      } else if (e.key === '2') {
        e.preventDefault();
        handleSwitchWorkspace('ta');
      } else if (e.key === '3') {
        e.preventDefault();
        handleSwitchWorkspace('office');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const openAuth = (mode: 'login' | 'register', reason?: string) => {
    setAuthModal({ open: true, mode, reason });
    setMobileMenuOpen(false);
  };

  const handleNavigate = (tab: string) => {
    userNavigatedRef.current = true;
    setActiveTab(tab);
    setActiveWorkspace((prev) => inferWorkspaceFromTab(tab, prev));
    setMobileMenuOpen(false);
    const pathEntry = STATIC_SEO_PATHS.find((s) => s.tab === tab);
    if (pathEntry && window.location.pathname !== pathEntry.path) {
      window.history.pushState({}, '', pathEntry.path);
      const resolved = resolveSeoPath(pathEntry.path);
      if (resolved) updateSeoHead(resolved.title, resolved.description, pathEntry.path);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSeoLink = (path: string, query: string, title?: string) => {
    setActiveTab('explore');
    window.history.pushState({}, '', path);
    const resolved = resolveSeoPath(path);
    updateSeoHead(title || resolved?.title, resolved?.description, path);
    setPendingSearch({ query, nonce: Date.now() });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCommandSearch = (query: string) => {
    setActiveTab('explore');
    setPendingSearch({ query, nonce: Date.now() });
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#FBF8F3] dark:bg-[#090B0B]">
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <BrandLogo size={54} className="animate-pulse" />
          </div>
          <div className="w-8 h-8 border-2 border-[#0A2E2E]/20 border-t-[#0D6B5E] dark:border-t-teal-400 rounded-full animate-spin mx-auto" />
          <div className="text-[#5C625F] text-sm font-semibold">Loading IRMutual…</div>
        </div>
      </div>
    );
  }

  const topNavItems = [
    { id: 'explore', label: lang === 'hi' ? 'खोज' : 'Explore' },
    { id: 'search', label: lang === 'hi' ? 'डायरेक्टरी' : 'Directory' },
    { id: 'matchmaker', label: lang === 'hi' ? 'मैचमेकर' : 'Matches' },
    { id: 'heatmap', label: lang === 'hi' ? 'ज़ोन विश्लेषण' : 'Analytics' },
    { id: 'forms', label: lang === 'hi' ? 'फॉर्म / PDF' : 'Forms & PDF' },
  ];

  const taNavItems: Array<{ id: TaSubTab; label: string; icon: any }> = [
    { id: 'generator', label: lang === 'hi' ? 'बिल बिल्डर' : 'Bill Builder', icon: FileSpreadsheet },
    { id: 'calendar', label: lang === 'hi' ? 'कैलेंडर' : 'Monthly Calendar', icon: CalendarDays },
    { id: 'history', label: lang === 'hi' ? 'सहेजे गए बिल' : 'Saved Bills', icon: Clock },
    { id: 'train-status', label: lang === 'hi' ? 'ट्रेन समय' : 'Live Train', icon: Compass },
    { id: 'rules', label: lang === 'hi' ? 'DA नियम' : 'DA Rules', icon: BookOpen },
  ];

  const officeNavItems: Array<{ id: OfficeSubTab; label: string; icon: any }> = [
    { id: 'draft', label: lang === 'hi' ? 'ड्राफ्ट स्टूडियो' : 'Draft Studio', icon: FilePenLine },
    { id: 'notesheet', label: lang === 'hi' ? 'नोट-शीट (DFA)' : 'Note-Sheet (DFA)', icon: FileText },
    { id: 'templates', label: lang === 'hi' ? 'टेम्पलेट्स' : 'Templates', icon: BookOpen },
    { id: 'history', label: lang === 'hi' ? 'डाक रजिस्टर' : 'Dak Register', icon: Layers },
    { id: 'settings', label: lang === 'hi' ? 'सेटिंग' : 'Settings', icon: ShieldCheck },
  ];

  const drawerItems = [
    { id: 'explore', label: lang === 'hi' ? 'खोज' : 'Explore', icon: Compass },
    { id: 'search', label: lang === 'hi' ? 'ट्रांसफर डायरेक्टरी' : 'Transfer Directory', icon: Search },
    { id: 'matchmaker', label: lang === 'hi' ? 'पारस्परिक मिलान' : 'Mutual Matches', icon: Users },
    { id: 'heatmap', label: lang === 'hi' ? 'ज़ोन विश्लेषण' : 'Zone Analytics', icon: BarChart3 },
    { id: 'forms', label: lang === 'hi' ? 'आवेदन व प्रपत्र (PDF)' : 'Forms & Proformas (PDF)', icon: FileCheck2 },
    { id: 'calculator', label: lang === 'hi' ? 'वरिष्ठता व वेतन कैलकुलेटर' : 'Seniority & Pay Calc', icon: Calculator },
    { id: 'rules', label: lang === 'hi' ? 'पात्रता जांच' : 'Eligibility Checker', icon: ShieldCheck },
    { id: 'guide', label: lang === 'hi' ? 'नियम मार्गदर्शिका' : 'Rule Guide (IREM)', icon: BookOpen },
    ...(user
      ? [
          { id: 'dashboard', label: lang === 'hi' ? 'मेरा डैशबोर्ड' : 'My Dashboard', icon: Home },
          { id: 'chats', label: lang === 'hi' ? 'संदेश और अनुरोध' : 'Messages & Requests', icon: MessageSquare },
          { id: 'saved', label: lang === 'hi' ? 'सहेजे गए मिलान' : 'Saved Matches', icon: Bookmark },
          { id: 'suggestions', label: lang === 'hi' ? 'स्थानांतरण सुझाव' : 'Transfer Insights', icon: Sparkles },
          { id: 'history', label: lang === 'hi' ? 'आवेदन चेकलिस्ट' : 'Transfer Checklist', icon: Clock },
          { id: 'profile', label: lang === 'hi' ? 'मेरी प्रोफ़ाइल' : 'My Profile', icon: UserCircle },
          ...(user.role === 'admin'
            ? [{ id: 'admin', label: lang === 'hi' ? 'एडमिन कंसोल' : 'Admin Console', icon: Shield }]
            : []),
        ]
      : []),
  ];

  const mobileBottomItems =
    activeWorkspace === 'ta'
      ? [
          { id: 'ta:generator', label: lang === 'hi' ? 'बिल्डर' : 'Builder', icon: FileSpreadsheet },
          { id: 'ta:calendar', label: lang === 'hi' ? 'कैलेंडर' : 'Calendar', icon: CalendarDays },
          { id: 'ta:history', label: lang === 'hi' ? 'बिल' : 'Saved', icon: Clock },
          { id: 'ta:train-status', label: lang === 'hi' ? 'ट्रेन' : 'Trains', icon: Compass },
          { id: 'ta:rules', label: lang === 'hi' ? 'नियम' : 'Rules', icon: BookOpen },
        ]
      : activeWorkspace === 'office'
        ? [
            { id: 'office:draft', label: lang === 'hi' ? 'ड्राफ्ट' : 'Draft', icon: FilePenLine },
            { id: 'office:notesheet', label: lang === 'hi' ? 'नोटशीट' : 'NoteSheet', icon: FileText },
            { id: 'office:templates', label: lang === 'hi' ? 'टेम्पलेट' : 'Templates', icon: BookOpen },
            { id: 'office:history', label: lang === 'hi' ? 'डाक' : 'Register', icon: Layers },
            { id: 'office:settings', label: lang === 'hi' ? 'सेटिंग' : 'Settings', icon: ShieldCheck },
          ]
        : [
            { id: 'explore', label: lang === 'hi' ? 'खोज' : 'Explore', icon: Compass },
            { id: 'search', label: lang === 'hi' ? 'सूची' : 'Directory', icon: Search },
            { id: 'matchmaker', label: lang === 'hi' ? 'मिलान' : 'Matches', icon: Users },
            { id: 'heatmap', label: lang === 'hi' ? 'ज़ोन' : 'Zones', icon: BarChart3 },
            user
              ? { id: 'chats', label: lang === 'hi' ? 'संदेश' : 'Messages', icon: MessageSquare }
              : { id: 'profile', label: lang === 'hi' ? 'खाता' : 'Sign In', icon: UserCircle },
          ];

  const needsAuthGate = !user && PROTECTED_TABS.has(activeTab);

  return (
    <SmoothScrollProvider>
      <div className="relative min-h-screen bg-[#FBF8F3] dark:bg-[#090B0B] font-sans text-[#141C1B] dark:text-[#F4F1EA] transition-colors duration-300 flex flex-col">
        {/* Global Sonner Notifications */}
        <Toaster
          position="bottom-right"
          richColors
          theme={darkMode ? 'dark' : 'light'}
        />

        {/* LAYER 0: Lightweight Static Ambient Canvas (Zero GPU blur / blend lag) */}
        <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 ambient-canvas" />

        {!isOnline && (
          <div className="relative z-50 bg-[#C85A26] text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 shrink-0">
            <WifiOff size={14} /> Offline — please reconnect to view live listings.
          </div>
        )}

        {siteConfig?.maintenanceMode && (
          <div className="relative z-50 bg-amber-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 shrink-0">
            Scheduled portal maintenance is in progress — browsing remains available.
          </div>
        )}

        {siteConfig?.announcement?.enabled && siteConfig?.announcement?.text && !bannerDismissed && (
          <div
            className={cn(
              'relative z-40 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-3 shrink-0',
              siteConfig.announcement.tone === 'success'
                ? 'bg-emerald-700 text-white'
                : siteConfig.announcement.tone === 'warning'
                  ? 'bg-amber-600 text-white'
                  : 'bg-[#0A2E2E] text-[#FBF8F3]'
            )}
          >
            <span className="truncate">{siteConfig.announcement.text}</span>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              aria-label="Dismiss announcement"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* FLOATING DETACHED SCROLL-MORPHING GLASS ISLAND HEADER */}
        <div
          className={cn(
            'sticky top-0 z-30 transition-all duration-300',
            scrolled ? 'px-3 sm:px-6 pt-2.5' : 'px-0 pt-0'
          )}
        >
          <header
            className={cn(
              'mx-auto flex items-center justify-between gap-3 h-16 transition-all duration-300',
              scrolled
                ? 'max-w-[1380px] rounded-2xl glass-island px-4 sm:px-5 shadow-xl'
                : 'max-w-full glass-island border-x-0 border-t-0 rounded-none px-4 sm:px-6 lg:px-8'
            )}
          >
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="w-9 h-9 rounded-xl glass-chip flex items-center justify-center text-[#0A2E2E] dark:text-[#F4F1EA] hover:bg-white transition-colors cursor-pointer shrink-0"
                aria-label="Open menu"
              >
                <Menu size={17} />
              </button>
              <WorkspaceSwitcher
                activeWorkspace={activeWorkspace}
                defaultWorkspace={defaultWorkspace}
                onSwitchWorkspace={handleSwitchWorkspace}
                onPinDefault={handlePinDefaultWorkspace}
                lang={lang}
              />
            </div>

            {/* Center Context-Aware Navigation Pills (Changes per Workspace) */}
            <nav className="hidden xl:flex items-center gap-0.5 min-w-0">
              {activeWorkspace === 'mutual' &&
                topNavItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavigate(item.id)}
                      className={cn(
                        'relative px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        active
                          ? 'text-[#0A2E2E] dark:text-teal-200'
                          : 'text-[#5C625F] dark:text-[#98A29E] hover:text-[#0A2E2E] dark:hover:text-white'
                      )}
                    >
                      {active && (
                        <motion.div
                          layoutId="topNavGlassPill"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 rounded-full bg-[#E4F2ED] dark:bg-teal-500/20 border border-[#0D6B5E]/20 dark:border-teal-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                    </button>
                  );
                })}

              {activeWorkspace === 'ta' &&
                taNavItems.map((item) => {
                  const active = activeTab === 'ta-studio' && taSubTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab('ta-studio');
                        setTaSubTab(item.id);
                      }}
                      className={cn(
                        'relative px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        active
                          ? 'text-[#9A3F16] dark:text-amber-200'
                          : 'text-[#5C625F] dark:text-[#98A29E] hover:text-[#9A3F16] dark:hover:text-amber-200'
                      )}
                    >
                      {active && (
                        <motion.div
                          layoutId="topNavGlassPill"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 rounded-full bg-[#FAEBE2] dark:bg-amber-500/20 border border-[#C85A26]/25 dark:border-amber-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                    </button>
                  );
                })}

              {activeWorkspace === 'office' &&
                officeNavItems.map((item) => {
                  const active = activeTab === 'office-letters' && officeSubTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab('office-letters');
                        setOfficeSubTab(item.id);
                      }}
                      className={cn(
                        'relative px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        active
                          ? 'text-[#1E3A5F] dark:text-sky-200'
                          : 'text-[#5C625F] dark:text-[#98A29E] hover:text-[#1E3A5F] dark:hover:text-sky-200'
                      )}
                    >
                      {active && (
                        <motion.div
                          layoutId="topNavGlassPill"
                          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                          className="absolute inset-0 rounded-full bg-[#E6EEF7] dark:bg-sky-500/20 border border-[#1E3A5F]/20 dark:border-sky-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                        />
                      )}
                      <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                    </button>
                  );
                })}
            </nav>

            {/* Top-Right Controls: Context Primary CTA, Cmd+K, Language, Dark Mode & Account Dropdown */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {activeWorkspace === 'ta' ? (
                <button
                  onClick={() => {
                    setActiveTab('ta-studio');
                    setTaSubTab('generator');
                    setTaNewNonce((n) => n + 1);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-bold shadow-sm transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle size={13} />
                  <span>{lang === 'hi' ? 'नया TA बिल' : 'New TA Bill'}</span>
                </button>
              ) : activeWorkspace === 'office' ? (
                <button
                  onClick={() => {
                    setActiveTab('office-letters');
                    setOfficeSubTab('draft');
                    setOfficeNewNonce((n) => n + 1);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#1E3A5F] hover:bg-[#17304f] dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle size={13} />
                  <span>{lang === 'hi' ? 'नया लेटर' : 'New Letter'}</span>
                </button>
              ) : (
                <button
                  onClick={() => setQuickPostOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-bold shadow-sm transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle size={13} />
                  <span>{t(lang, 'postTransfer')}</span>
                </button>
              )}

              {installPrompt && !user && (
                <button
                  onClick={handleInstallApp}
                  className="hidden 2xl:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Download size={13} />
                  <span>{t(lang, 'installApp')}</span>
                </button>
              )}

              <button
                onClick={() => setCmdkOpen(true)}
                className="hidden md:inline-flex items-center justify-center gap-1.5 h-9 px-2.5 2xl:px-3 rounded-xl glass-chip text-[#5C625F] dark:text-[#98A29E] hover:text-[#0A2E2E] dark:hover:text-white hover:border-[#0D6B5E]/35 transition-colors text-xs font-semibold cursor-pointer whitespace-nowrap"
                aria-label="Open quick search"
                title="Quick Search (⌘K)"
              >
                <Search size={14} />
                <span className="hidden 2xl:inline-flex items-center gap-0.5 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0A2E2E]/6 dark:bg-white/10">
                  <CommandIcon size={9} />K
                </span>
              </button>

              <button
                onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
                className="h-9 px-2.5 rounded-xl glass-chip text-[#141C1B] dark:text-[#F4F1EA] hover:bg-white transition-colors text-xs font-mono font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                aria-label="Toggle language"
              >
                <Languages size={13} />
                <span className="hidden sm:inline">{lang === 'en' ? 'EN' : 'HI'}</span>
              </button>

              <button
                onClick={() => setDarkMode((d) => !d)}
                className="w-9 h-9 rounded-xl glass-chip flex items-center justify-center text-[#0A2E2E] dark:text-amber-400 hover:bg-white transition-colors cursor-pointer shrink-0"
                aria-label="Toggle dark mode"
              >
                {darkMode ? <Sun size={15} /> : <Moon size={15} />}
              </button>

              {!user ? (
                <div className="flex items-center gap-1.5 pl-0.5">
                  <button
                    onClick={() => openAuth('login')}
                    className="h-9 px-3 rounded-xl glass-chip text-[#0A2E2E] dark:text-[#F4F1EA] text-xs font-semibold flex items-center gap-1.5 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogIn size={13} /> <span>{lang === 'hi' ? 'लॉगिन' : 'Sign In'}</span>
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    onClick={() => openAuth('register')}
                    className="btn-shimmer h-9 px-3.5 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] dark:bg-teal-500 dark:hover:bg-teal-400 text-[#FBF8F3] dark:text-[#061D1D] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{lang === 'hi' ? 'पंजीकरण' : 'Register'}</span>
                  </motion.button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 pl-0.5">
                  <NotificationsCenter
                    onNavigate={handleNavigate}
                    onOpenSearch={handleCommandSearch}
                    onOpenListing={(id) => {
                      const cleanId = id.replace(/^(pool|hrms)-/, '');
                      setActiveListingId(cleanId);
                      setActiveTab('listing');
                    }}
                  />
                  <div className="relative" ref={accountMenuRef}>
                    <button
                      type="button"
                      onClick={() => setAccountMenuOpen((o) => !o)}
                      className="h-9 pl-1.5 pr-2.5 rounded-xl glass-chip flex items-center gap-2 hover:bg-white dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                      aria-label="Open account menu"
                      aria-expanded={accountMenuOpen}
                    >
                      <span className="relative w-6 h-6 rounded-lg bg-[#0A2E2E] dark:bg-teal-500 flex items-center justify-center text-[#FBF8F3] dark:text-[#061D1D] text-[10px] font-extrabold shrink-0">
                        {(user.name || 'U').substring(0, 2).toUpperCase()}
                        {user.role === 'admin' && (
                          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-600 border border-white dark:border-[#0A2E2E] flex items-center justify-center">
                            <Shield size={8} className="text-white" />
                          </span>
                        )}
                      </span>
                      <span className="hidden sm:inline text-xs font-bold text-[#0A2E2E] dark:text-[#F4F1EA] max-w-[96px] truncate">
                        {(user.name || 'Account').split(' ')[0]}
                      </span>
                      <ChevronDown
                        size={13}
                        className={cn(
                          'text-[#5C625F] dark:text-[#98A29E] transition-transform shrink-0',
                          accountMenuOpen && 'rotate-180'
                        )}
                      />
                    </button>

                    <AnimatePresence>
                      {accountMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.97 }}
                          transition={{ duration: 0.14 }}
                          className="absolute right-0 top-12 w-60 rounded-2xl bg-white dark:bg-[#101818] border border-[#0A2E2E]/15 dark:border-white/10 shadow-2xl p-2 z-50"
                        >
                          <div className="px-3 py-2.5 border-b border-slate-100 dark:border-white/10 mb-1">
                            <div className="text-xs font-extrabold text-[#0A2E2E] dark:text-white truncate">
                              {user.name}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono text-[10px] font-semibold text-[#5C625F] dark:text-[#98A29E]">
                                {user.hrmsId}
                              </span>
                              <span
                                className={cn(
                                  'px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide',
                                  user.role === 'admin'
                                    ? 'bg-[#0A2E2E] text-emerald-300 dark:bg-teal-500/20'
                                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                )}
                              >
                                {user.role === 'admin' ? 'Admin' : 'Verified'}
                              </span>
                            </div>
                          </div>

                          {[
                            { id: 'dashboard', label: lang === 'hi' ? 'मेरा डैशबोर्ड' : 'My Dashboard', icon: Home },
                            ...(user.role === 'admin'
                              ? [
                                  {
                                    id: 'admin',
                                    label: lang === 'hi' ? 'एडमिन कंसोल' : 'Admin Console',
                                    icon: Shield,
                                    highlight: true,
                                  },
                                ]
                              : []),
                            { id: 'profile', label: lang === 'hi' ? 'प्रोफ़ाइल व स्टेटस' : 'My Profile & Status', icon: UserCircle },
                            { id: 'chats', label: lang === 'hi' ? 'संदेश व अनुरोध' : 'Messages & Requests', icon: MessageSquare },
                            { id: 'saved', label: lang === 'hi' ? 'सहेजे गए मिलान' : 'Saved Matches', icon: Bookmark },
                          ].map((item) => {
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setAccountMenuOpen(false);
                                  handleNavigate(item.id);
                                }}
                                className={cn(
                                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left',
                                  (item as any).highlight
                                    ? 'bg-[#0A2E2E]/8 text-[#0A2E2E] dark:bg-teal-500/15 dark:text-teal-200 hover:bg-[#0A2E2E] hover:text-white'
                                    : 'text-[#1D2B2A] dark:text-slate-200 hover:bg-[#F3EFE7] dark:hover:bg-white/10'
                                )}
                              >
                                <Icon size={14} />
                                <span>{item.label}</span>
                              </button>
                            );
                          })}

                          {installPrompt && (
                            <button
                              type="button"
                              onClick={() => {
                                setAccountMenuOpen(false);
                                handleInstallApp();
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer text-left"
                            >
                              <Download size={14} />
                              <span>{t(lang, 'installApp')}</span>
                            </button>
                          )}

                          <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              logout();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
                          >
                            <LogOut size={14} />
                            <span>{lang === 'hi' ? 'लॉग आउट' : 'Sign Out'}</span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </div>
          </header>
        </div>

        {/* SLIDE-OVER DRAWER (Obsidian Pine) */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-[#061D1D]/55 backdrop-blur-xs z-40"
              />
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                data-lenis-prevent
                className="fixed inset-y-0 left-0 z-50 w-72 obsidian-vault text-[#D4E3DF] flex flex-col shadow-2xl border-r border-white/10"
              >
                <div className="p-5 border-b border-white/10 flex items-center justify-between">
                  <BrandLogo size={34} showWordmark light subtitle="irmutual.in" />
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-teal-200/70 hover:text-white p-1 cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X size={19} />
                  </button>
                </div>

                <nav className="flex-1 py-3 overflow-y-auto custom-scrollbar">
                  <div className="px-4 pb-3 mb-2 border-b border-white/10 space-y-1.5">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-teal-200/60 px-1">
                      {lang === 'hi' ? 'ऐप बदलें (3 ऐप्स)' : 'Workspaces (3 Apps)'}
                    </div>
                    {WORKSPACES.map((ws) => {
                      const isActive = activeWorkspace === ws.id;
                      const isPinned = defaultWorkspace === ws.id;
                      const Icon =
                        ws.id === 'ta'
                          ? FileSpreadsheet
                          : ws.id === 'office'
                            ? FilePenLine
                            : ArrowLeftRight;
                      return (
                        <div
                          key={ws.id}
                          onClick={() => handleSwitchWorkspace(ws.id)}
                          className={cn(
                            'flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl cursor-pointer transition-colors border',
                            isActive
                              ? 'bg-white/15 border-amber-400/50 text-white'
                              : 'bg-white/[0.04] border-transparent text-teal-100/80 hover:bg-white/10'
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className={cn('w-2 h-2 rounded-full shrink-0', ws.dotClass)} />
                            <Icon size={14} className="shrink-0" />
                            <span className="text-xs font-bold truncate">
                              {lang === 'hi' ? ws.shortNameHi : ws.shortName}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePinDefaultWorkspace(ws.id);
                            }}
                            title="Pin as default home"
                            className={cn(
                              'p-1 rounded-lg cursor-pointer',
                              isPinned ? 'text-amber-300' : 'text-teal-200/40 hover:text-amber-300'
                            )}
                          >
                            <Star size={12} className={isPinned ? 'fill-amber-300' : ''} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {drawerItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavigate(item.id)}
                        className={cn(
                          'w-full flex items-center gap-3 px-5 py-2.5 text-[13px] font-medium transition-colors cursor-pointer',
                          active
                            ? 'text-white bg-white/12 border-r-2 border-amber-400'
                            : 'hover:text-white hover:bg-white/[0.05]'
                        )}
                      >
                        <Icon
                          size={16}
                          className={active ? 'text-amber-300' : 'text-teal-200/70'}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                  <div className="my-2 mx-4 border-t border-white/10" />
                  {[
                    { id: 'about', label: lang === 'hi' ? 'हमारे बारे में व टीम' : 'About & Team', icon: Info },
                    { id: 'pricing', label: lang === 'hi' ? 'प्लान व बिज़नेस मॉडल' : 'Pricing & Model', icon: Layers },
                    { id: 'contact', label: lang === 'hi' ? 'संपर्क व सहायता' : 'Contact & Support', icon: Mail },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavigate(item.id)}
                        className={cn(
                          'w-full flex items-center gap-3 px-5 py-2 text-[12.5px] font-medium transition-colors cursor-pointer',
                          active
                            ? 'text-white bg-white/12 border-r-2 border-amber-400'
                            : 'text-teal-100/75 hover:text-white hover:bg-white/[0.05]'
                        )}
                      >
                        <Icon
                          size={15}
                          className={active ? 'text-amber-300' : 'text-teal-200/60'}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="p-4 border-t border-white/10 space-y-2">
                  {user ? (
                    <>
                      <div className="px-2">
                        <div className="text-xs font-bold text-[#F4F1EA] truncate">{user.name}</div>
                        <div className="text-[11px] font-mono text-teal-200/70">
                          {user.hrmsId} {user.role === 'admin' ? '• ADMIN' : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          logout();
                          setMobileMenuOpen(false);
                          setActiveTab('explore');
                        }}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold hover:text-amber-300 hover:bg-white/10 transition-colors w-full rounded-lg text-teal-100/80 cursor-pointer"
                      >
                        <LogOut size={15} /> {lang === 'hi' ? 'साइन आउट' : 'Sign Out'}
                      </button>
                    </>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => openAuth('login')}
                        className="py-2 rounded-xl border border-white/25 text-xs font-semibold text-[#F4F1EA] hover:bg-white/10 cursor-pointer"
                      >
                        Sign In
                      </button>
                      <button
                        onClick={() => openAuth('register')}
                        className="py-2 rounded-xl bg-[#FBF8F3] text-[#0A2E2E] text-xs font-bold hover:bg-white cursor-pointer"
                      >
                        Register
                      </button>
                    </div>
                  )}
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* FIRST-VISIT SUITE DISCOVERY STRIP */}
        <AnimatePresence>
          {!discoveryDismissed && (
            <WorkspaceDiscoveryStrip
              activeWorkspace={activeWorkspace}
              defaultWorkspace={defaultWorkspace}
              onSwitchWorkspace={handleSwitchWorkspace}
              onPinDefault={handlePinDefaultWorkspace}
              onDismiss={dismissDiscovery}
              lang={lang}
            />
          )}
        </AnimatePresence>

        {/* MAIN CONTENT */}
        <main className="relative z-10 flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-14">
          <AnimatePresence mode="wait">
            <motion.div
              key={needsAuthGate ? `gate-${activeTab}` : activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            >
              {needsAuthGate ? (
                <div className="max-w-md mx-auto my-12 glass-island rounded-3xl p-8 text-center space-y-5">
                  <div className="w-14 h-14 rounded-2xl bg-[#E4F2ED] text-[#0A2E2E] dark:bg-teal-950/60 dark:text-teal-300 flex items-center justify-center mx-auto">
                    <Lock size={26} />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-[#0A2E2E] dark:text-[#F4F1EA]">
                      Sign In Required
                    </h2>
                    <p className="text-sm text-[#5C625F] dark:text-[#98A29E] mt-1.5 leading-relaxed">
                      Sign in or create your employee profile to manage your transfer request, message partners securely, and track your HRMS checklist.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row justify-center gap-2.5">
                    <button
                      onClick={() => openAuth('register')}
                      className="btn-shimmer px-6 py-2.5 rounded-xl bg-[#0A2E2E] text-[#FBF8F3] font-semibold text-sm cursor-pointer"
                    >
                      Create Account
                    </button>
                    <button
                      onClick={() => openAuth('login')}
                      className="glass-chip px-6 py-2.5 rounded-xl font-semibold text-sm text-[#141C1B] dark:text-slate-200 cursor-pointer"
                    >
                      Sign In
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {activeTab === 'explore' && (
                    <ExploreHome
                      onNavigate={handleNavigate}
                      onRequireAuth={openAuth}
                      onOpenCommand={() => setCmdkOpen(true)}
                      onOpenQuickPost={() => setQuickPostOpen(true)}
                      onSaveAlert={handleSaveAlert}
                      onDraftAnnexure={handleDraftAnnexure}
                      onSeoLink={handleSeoLink}
                      externalQuery={pendingSearch}
                      quickSuggestions={siteConfig?.quickSuggestions}
                      featuredCorridors={siteConfig?.featuredCorridors}
                      lang={lang}
                    />
                  )}
                  <Suspense fallback={<TabLoader />}>
                    {activeTab === 'search' && (
                      <SearchFilter
                        onNavigate={handleNavigate}
                        onRequireAuth={openAuth}
                        onDraftAnnexure={handleDraftAnnexure}
                      />
                    )}
                    {activeTab === 'matchmaker' && (
                      <Matchmaker
                        onNavigate={handleNavigate}
                        onRequireAuth={openAuth}
                        onDraftAnnexure={handleDraftAnnexure}
                      />
                    )}
                    {activeTab === 'dashboard' && <Dashboard onNavigate={handleNavigate} />}
                    {activeTab === 'profile' && <UserProfile />}
                    {activeTab === 'saved' && <SavedMatches />}
                    {activeTab === 'suggestions' && <AISuggestions onNavigate={handleNavigate} />}
                    {activeTab === 'history' && <TransferHistory />}
                    {activeTab === 'chats' && <ChatList />}
                    {activeTab === 'heatmap' && (
                      <ZoneDemandHeatmap onExploreQuery={(q) => handleCommandSearch(q)} />
                    )}
                    {activeTab === 'forms' && (
                      <FormsProformaStudio
                        prefillPartner={prefillPartner}
                        onClearPrefill={() => setPrefillPartner(null)}
                      />
                    )}
                    {activeTab === 'calculator' && (
                      <SeniorityPayCalculator onNavigate={handleNavigate} />
                    )}
                    {activeTab === 'ta-studio' && (
                      <TACalculatorStudio
                        onBackToMutual={() => handleSwitchWorkspace('mutual')}
                        onRequireAuth={openAuth}
                        activeSubTab={taSubTab}
                        onSubTabChange={setTaSubTab}
                        newBillNonce={taNewNonce}
                        onSwitchWorkspace={handleSwitchWorkspace}
                        lang={lang}
                      />
                    )}
                    {activeTab === 'office-letters' && (
                      <OfficeLetterStudio
                        onBackToMutual={() => handleSwitchWorkspace('mutual')}
                        onOpenTAStudio={() => handleSwitchWorkspace('ta')}
                        onRequireAuth={openAuth}
                        activeSubTab={officeSubTab}
                        onSubTabChange={setOfficeSubTab}
                        newLetterNonce={officeNewNonce}
                        onSwitchWorkspace={handleSwitchWorkspace}
                        lang={lang}
                      />
                    )}
                    {activeTab === 'listing' && activeListingId && (
                      <ListingDetailView
                        listingId={activeListingId}
                        onBack={() => handleNavigate('explore')}
                        onRequireAuth={openAuth}
                        onDraftAnnexure={handleDraftAnnexure}
                        onExploreRoute={(q) => handleCommandSearch(q)}
                      />
                    )}
                    {activeTab === 'rules' && <AdvancedRuleChecker />}
                    {activeTab === 'guide' && <RailwayRuleGuide />}
                    {activeTab === 'admin' && <AdminPanel />}
                    {activeTab === 'architecture' && <ArchitectureDocs />}
                    {['about', 'pricing', 'privacy', 'terms', 'disclaimer', 'contact'].includes(activeTab) && (
                      <LegalPages
                        page={
                          activeTab as
                            | 'about'
                            | 'pricing'
                            | 'privacy'
                            | 'terms'
                            | 'disclaimer'
                            | 'contact'
                        }
                        onNavigate={handleNavigate}
                      />
                    )}
                  </Suspense>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* FULL PRODUCTION 4-COLUMN SEO & LEGAL FOOTER */}
        <footer className="relative z-10 glass-island border-x-0 border-b-0 rounded-none mt-auto pb-20 lg:pb-0">
          <div className="max-w-[1400px] mx-auto px-5 sm:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
            <div className="space-y-3">
              <BrandLogo size={40} showWordmark subtitle="irmutual.in • Railway Workforce SaaS" />
              <p className="text-[#5C625F] dark:text-[#98A29E] leading-relaxed">
                Cloud workforce SaaS for Indian Railways personnel across all 18 zones &amp; 70+
                divisions — combining 2-way &amp; 3-way mutual transfer matching, 7th CPC TA &amp;
                Contingency billing, and bilingual official letter drafting.
              </p>
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider px-2.5 py-1 rounded-full bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-300">
                WORKFORCE SAAS • 18 ZONES • JAIPUR, INDIA
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="font-extrabold text-[11px] uppercase tracking-wider text-[#0A2E2E] dark:text-white">
                Platform Tools
              </div>
              <ul className="space-y-1.5 text-[#5C625F] dark:text-[#98A29E]">
                {[
                  { label: 'Smart Search & Live Sahayak', href: '/', tab: 'explore' },
                  { label: 'Transfer Directory', href: '/directory', tab: 'search' },
                  { label: '2-Way & 3-Way Matches', href: '/matches', tab: 'matchmaker' },
                  { label: 'Live Zone Analytics', href: '/zone-analytics', tab: 'heatmap' },
                  { label: 'Forms & Annexure-A PDF', href: '/forms-proforma', tab: 'forms' },
                  { label: 'TA & Contingency Bill Studio', href: '/ta-calculator', tab: 'ta-studio' },
                  { label: 'Office Letter & Memo Studio', href: '/office-letters', tab: 'office-letters' },
                  { label: 'Seniority & Pay Calculator', href: '/calculator', tab: 'calculator' },
                  { label: 'IREM Para 226 Rules', href: '/irem-rules', tab: 'guide' },
                  { label: 'Eligibility Checker', href: '/eligibility-checker', tab: 'rules' },
                ].map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNavigate(link.tab);
                      }}
                      className="hover:text-[#0D6B5E] dark:hover:text-teal-300 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="font-extrabold text-[11px] uppercase tracking-wider text-[#0A2E2E] dark:text-white">
                Popular Mutual Searches
              </div>
              <ul className="space-y-1.5 text-[#5C625F] dark:text-[#98A29E]">
                {[
                  { label: 'Kota to Jaipur Mutual', href: '/transfers/route/kota-to-jaipur', q: 'Kota to Jaipur' },
                  { label: 'Bhavnagar to Jaipur Mutual', href: '/transfers/route/bhavnagar-to-jaipur', q: 'Bhavnagar to Jaipur' },
                  { label: 'Delhi to Lucknow Mutual', href: '/transfers/route/delhi-to-lucknow', q: 'Delhi to Lucknow' },
                  { label: 'Mumbai to Patna Mutual', href: '/transfers/route/mumbai-to-patna', q: 'Mumbai to Patna' },
                  { label: 'ALP Mutual Transfer', href: '/transfers/post/alp', q: 'ALP 1900' },
                  { label: 'Trackman / Group D Mutual', href: '/transfers/post/trackman', q: 'Trackman 1800' },
                  { label: 'Station Master Mutual', href: '/transfers/post/station-master', q: 'Station Master 4200' },
                ].map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSeoLink(link.href, link.q);
                      }}
                      className="hover:text-[#0D6B5E] dark:hover:text-teal-300 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="font-extrabold text-[11px] uppercase tracking-wider text-[#0A2E2E] dark:text-white">
                Trust, Legal &amp; Support
              </div>
              <ul className="space-y-1.5 text-[#5C625F] dark:text-[#98A29E]">
                {[
                  { label: 'About & Team', href: '/about', tab: 'about' },
                  { label: 'Pricing & Business Model', href: '/pricing', tab: 'pricing' },
                  { label: 'Privacy Policy', href: '/privacy', tab: 'privacy' },
                  { label: 'Terms of Service', href: '/terms', tab: 'terms' },
                  { label: 'Disclaimer', href: '/disclaimer', tab: 'disclaimer' },
                  { label: 'Contact & Support', href: '/contact', tab: 'contact' },
                ].map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNavigate(link.tab);
                      }}
                      className="hover:text-[#0D6B5E] dark:hover:text-teal-300 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
                <li>
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#0D6B5E] dark:hover:text-teal-300 transition-colors"
                  >
                    Sitemap XML
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-[#0A2E2E]/10 dark:border-white/10">
            <div className="max-w-[1400px] mx-auto px-5 sm:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#5C625F] dark:text-[#98A29E]">
              <p>© {new Date().getFullYear()} IRMutual (irmutual.in) · Jaipur, Rajasthan, India. Independent SaaS platform — not affiliated with Ministry of Railways / HRMS.</p>
              <a href="mailto:support@irmutual.in" className="font-mono font-semibold text-[#0D6B5E] dark:text-teal-300 hover:underline">
                support@irmutual.in
              </a>
            </div>
          </div>
        </footer>

        {/* CMD+K QUICK COMMAND PALETTE */}
        <CommandSearchModal
          open={cmdkOpen}
          onOpenChange={setCmdkOpen}
          onRunSearch={handleCommandSearch}
          onNavigate={handleNavigate}
          onSwitchWorkspace={handleSwitchWorkspace}
          defaultWorkspace={defaultWorkspace}
          onRequireAuth={openAuth}
          isLoggedIn={Boolean(user)}
        />

        {/* AUTH MODAL */}
        <AnimatePresence>
          {authModal.open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#061D1D]/55 backdrop-blur-sm overflow-y-auto flex items-start sm:items-center justify-center p-4"
              data-lenis-prevent
              onClick={(e) => {
                if (e.target === e.currentTarget) setAuthModal((m) => ({ ...m, open: false }));
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                className="w-full max-w-3xl my-4"
              >
                <Suspense fallback={<TabLoader />}>
                  <OnboardingForm
                    initialMode={authModal.mode}
                    promptReason={authModal.reason}
                    onClose={() => setAuthModal((m) => ({ ...m, open: false }))}
                    onComplete={() => {
                      setAuthModal({ open: false, mode: 'login' });
                      setActiveTab('dashboard');
                    }}
                  />
                </Suspense>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MOBILE BOTTOM NAV (Context-Aware per Workspace) */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 glass-island border-x-0 border-b-0 rounded-none flex items-center justify-around py-1.5 z-30 shadow-lg">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const active = item.id.startsWith('ta:')
              ? activeTab === 'ta-studio' && taSubTab === item.id.slice(3)
              : item.id.startsWith('office:')
                ? activeTab === 'office-letters' && officeSubTab === item.id.slice(7)
                : activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id.startsWith('ta:')) {
                    setActiveTab('ta-studio');
                    setTaSubTab(item.id.slice(3) as TaSubTab);
                  } else if (item.id.startsWith('office:')) {
                    setActiveTab('office-letters');
                    setOfficeSubTab(item.id.slice(7) as OfficeSubTab);
                  } else if (!user && item.id === 'profile') {
                    openAuth('login');
                  } else {
                    handleNavigate(item.id);
                  }
                }}
                className={cn(
                  'flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors cursor-pointer',
                  active
                    ? activeWorkspace === 'ta'
                      ? 'text-[#C85A26] dark:text-amber-300'
                      : activeWorkspace === 'office'
                        ? 'text-[#1E3A5F] dark:text-sky-300'
                        : 'text-[#0A2E2E] dark:text-teal-300'
                    : 'text-[#7D8581] dark:text-slate-500'
                )}
              >
                <Icon size={19} />
                <span className="text-[10px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <Suspense fallback={null}>
          {quickPostOpen && (
            <QuickPostModal
              open={quickPostOpen}
              onClose={() => setQuickPostOpen(false)}
              onRunSearch={handleCommandSearch}
              onSaveAlert={handleSaveAlert}
              onRequireAuth={openAuth}
              lang={lang}
            />
          )}
        </Suspense>

        <AIChatbot
          onNavigate={handleNavigate}
          onRunSearch={handleCommandSearch}
          onOpenQuickPost={() => setQuickPostOpen(true)}
          onSaveAlert={handleSaveAlert}
          onDraftAnnexure={handleDraftAnnexure}
          onRequireAuth={openAuth}
          lang={lang}
        />
      </div>
    </SmoothScrollProvider>
  );
}

export default function App() {
  return (
    <UserProvider>
      <AppContent />
    </UserProvider>
  );
}
