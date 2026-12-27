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
} from 'lucide-react';
import ExploreHome from './components/ExploreHome';
import NotificationsCenter from './components/NotificationsCenter';
import AIChatbot from './components/AIChatbot';
import { SmoothScrollProvider } from './components/ui/SmoothScrollProvider';
import { CommandSearchModal } from './components/ui/CommandSearchModal';
import { UserProvider, useUser } from './context/UserContext';
import { apiFetch } from './lib/api';
import { t } from './lib/i18n';
import { cn } from './lib/cn';
import {
  SEO_CORRIDORS,
  SEO_DIVISIONS,
  SEO_POSTS,
  SEO_ZONES,
  STATIC_SEO_PATHS,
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

function resolveSeoPath(pathname: string): {
  tab: string;
  query?: string;
  title?: string;
  description?: string;
} | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const staticHit = STATIC_SEO_PATHS.find((s) => s.path === clean);
  if (staticHit) {
    const titleMap: Record<string, string> = {
      explore: 'IRMutual (irmutual.in) — Indian Railways Mutual Transfer Portal (All 18 Zones)',
      search: 'Transfer Directory — Search Indian Railways Mutual Transfer Listings | IRMutual',
      matchmaker: '2-Way, 3-Way & 4-Way Mutual Transfer Matches | IRMutual',
      heatmap: 'Live Zone Demand Analytics — All 18 Indian Railways Zones | IRMutual',
      forms: 'Mutual Transfer Annexure-A Proforma PDF & Official Forms Studio | IRMutual',
      guide: 'IREM Vol-I Para 226 Mutual Transfer Rules & Circulars | IRMutual',
      rules: 'Mutual Transfer Eligibility Checker (IREM Para 226) | IRMutual',
    };
    return { tab: staticHit.tab, title: titleMap[staticHit.tab] };
  }

  const mZone = clean.match(/^\/transfers\/zone\/([^/]+)$/);
  if (mZone) {
    const hit = SEO_ZONES.find((z) => z.slug === mZone[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: hit.name,
        title: `${hit.name} (${hit.code}) Mutual Transfer — Listings & 3-Way Chains | IRMutual`,
        description: `Find active ${hit.name} (${hit.code}) mutual transfer partners, nearby divisions, 3-way chains & downloadable Annexure-A PDF proformas.`,
      };
    }
  }

  const mDiv = clean.match(/^\/transfers\/division\/([^/]+)$/);
  if (mDiv) {
    const hit = SEO_DIVISIONS.find((d) => d.slug === mDiv[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: hit.name,
        title: `${hit.name} Division (${hit.zoneCode}) Mutual Transfer Partners | IRMutual`,
        description: `Search verified ${hit.name} Division mutual transfer requests, nearby divisions & 3-way transfer chains under IREM Para 226.`,
      };
    }
  }

  const mPost = clean.match(/^\/transfers\/post\/([^/]+)$/);
  if (mPost) {
    const hit = SEO_POSTS.find((p) => p.slug === mPost[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: hit.query,
        title: `${hit.name} Mutual Transfer (GP ₹${hit.gp}) Across All 18 Zones | IRMutual`,
        description: `Connect with ${hit.name} mutual transfer partners (Grade Pay ₹${hit.gp}) across Indian Railways divisions.`,
      };
    }
  }

  const mRoute = clean.match(/^\/transfers\/route\/([^/]+)$/);
  if (mRoute) {
    const hit = SEO_CORRIDORS.find((c) => c.slug === mRoute[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: `${hit.from} to ${hit.to}`,
        title: `${hit.label} — Direct & 3-Way Chain Routes | IRMutual`,
        description: `Find direct mutual transfer swaps and 3-way closed chain routes for ${hit.from} to ${hit.to} across Indian Railways.`,
      };
    }
  }

  return null;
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [quickPostOpen, setQuickPostOpen] = useState(false);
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
  useEffect(() => {
    const applyLocation = () => {
      const urlParams = new URLSearchParams(window.location.search);
      const qParam = urlParams.get('q');
      const resolved = resolveSeoPath(window.location.pathname);
      if (resolved) {
        setActiveTab(resolved.tab);
        updateSeoHead(resolved.title, resolved.description, window.location.pathname);
        if (resolved.query) {
          setPendingSearch({ query: resolved.query, nonce: Date.now() });
        } else if (qParam) {
          setPendingSearch({ query: qParam, nonce: Date.now() });
        }
      } else if (qParam) {
        setActiveTab('explore');
        setPendingSearch({ query: qParam, nonce: Date.now() });
      }
    };
    applyLocation();
    window.addEventListener('popstate', applyLocation);
    return () => window.removeEventListener('popstate', applyLocation);
  }, []);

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
    setActiveTab(tab);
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
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-[#0A2E2E]/20 border-t-[#0A2E2E] dark:border-t-teal-400 rounded-full animate-spin mx-auto" />
          <div className="text-[#5C625F] text-sm font-medium">Loading IRMutual…</div>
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

  const drawerItems = [
    { id: 'explore', label: lang === 'hi' ? 'खोज' : 'Explore', icon: Compass },
    { id: 'search', label: lang === 'hi' ? 'ट्रांसफर डायरेक्टरी' : 'Transfer Directory', icon: Search },
    { id: 'matchmaker', label: lang === 'hi' ? 'पारस्परिक मिलान' : 'Mutual Matches', icon: Users },
    { id: 'heatmap', label: lang === 'hi' ? 'ज़ोन विश्लेषण' : 'Zone Analytics', icon: BarChart3 },
    { id: 'forms', label: lang === 'hi' ? 'आवेदन व प्रपत्र (PDF)' : 'Forms & Proformas (PDF)', icon: FileCheck2 },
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

  const mobileBottomItems = [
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
            <div className="flex items-center gap-3 min-w-0 shrink-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="w-9 h-9 rounded-xl glass-chip flex items-center justify-center text-[#0A2E2E] dark:text-[#F4F1EA] hover:bg-white transition-colors cursor-pointer"
                aria-label="Open menu"
              >
                <Menu size={17} />
              </button>
              <button
                onClick={() => handleNavigate('explore')}
                className="flex items-center gap-2.5 text-left cursor-pointer group"
              >
                <motion.div
                  whileHover={{ rotate: 180 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                  className="w-8 h-8 rounded-xl bg-[#0A2E2E] dark:bg-teal-500 flex items-center justify-center text-[#FBF8F3] dark:text-[#061D1D] shadow-sm"
                >
                  <ArrowLeftRight size={16} />
                </motion.div>
                <div className="hidden sm:block leading-tight">
                  <div className="font-extrabold text-[15px] tracking-tight text-[#0A2E2E] dark:text-[#F4F1EA] whitespace-nowrap">
                    {siteConfig?.siteName || 'IRMutual'}
                  </div>
                  <div className="text-[10px] font-medium text-[#5C625F] dark:text-[#98A29E] whitespace-nowrap">
                    irmutual.in
                  </div>
                </div>
              </button>
            </div>

            {/* Center Navigation Pills */}
            <nav className="hidden xl:flex items-center gap-0.5 min-w-0">
              {topNavItems.map((item) => {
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
                        className="absolute inset-0 rounded-full bg-[#E4F2ED] dark:bg-teal-500/20 border border-[#0D6B5E]/15 dark:border-teal-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Top-Right Controls: Post Transfer, Cmd+K, Language, Dark Mode & Account Dropdown */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                onClick={() => setQuickPostOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-bold shadow-sm transition-opacity cursor-pointer whitespace-nowrap"
              >
                <PlusCircle size={13} />
                <span>{t(lang, 'postTransfer')}</span>
              </button>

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
                  <NotificationsCenter />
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
                  <div className="flex items-center gap-2.5 text-[#F4F1EA] font-extrabold text-base">
                    <div className="w-8 h-8 rounded-lg bg-[#FBF8F3] text-[#0A2E2E] flex items-center justify-center">
                      <ArrowLeftRight size={16} />
                    </div>
                    {siteConfig?.siteName || 'IRMutual'}
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-teal-200/70 hover:text-white p-1 cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X size={19} />
                  </button>
                </div>

                <nav className="flex-1 py-3 overflow-y-auto custom-scrollbar">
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
                      onSeoLink={handleSeoLink}
                      externalQuery={pendingSearch}
                      quickSuggestions={siteConfig?.quickSuggestions}
                      featuredCorridors={siteConfig?.featuredCorridors}
                      lang={lang}
                    />
                  )}
                  <Suspense fallback={<TabLoader />}>
                    {activeTab === 'search' && (
                      <SearchFilter onNavigate={handleNavigate} onRequireAuth={openAuth} />
                    )}
                    {activeTab === 'matchmaker' && (
                      <Matchmaker onNavigate={handleNavigate} onRequireAuth={openAuth} />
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
                    {activeTab === 'forms' && <FormsProformaStudio />}
                    {activeTab === 'rules' && <AdvancedRuleChecker />}
                    {activeTab === 'guide' && <RailwayRuleGuide />}
                    {activeTab === 'admin' && <AdminPanel />}
                    {activeTab === 'architecture' && <ArchitectureDocs />}
                  </Suspense>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* FOOTER */}
        <footer className="relative z-10 hidden lg:block glass-island border-x-0 border-b-0 rounded-none mt-auto">
          <div className="max-w-[1400px] mx-auto px-8 py-4 flex items-center justify-between gap-4 text-xs text-[#5C625F] dark:text-[#98A29E]">
            <p>
              IRMutual (irmutual.in) — Independent Indian Railways Mutual Transfer Directory • Aligned with IREM Vol-I Para 226
            </p>
            <span className="font-mono text-[11px] font-bold tracking-wider text-[#0A2E2E] dark:text-teal-300">
              18 ZONES • 70+ DIVISIONS
            </span>
          </div>
        </footer>

        {/* CMD+K QUICK COMMAND PALETTE */}
        <CommandSearchModal
          open={cmdkOpen}
          onOpenChange={setCmdkOpen}
          onRunSearch={handleCommandSearch}
          onNavigate={handleNavigate}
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

        {/* MOBILE BOTTOM NAV */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 glass-island border-x-0 border-b-0 rounded-none flex items-center justify-around py-1.5 z-30 shadow-lg">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() =>
                  !user && item.id === 'profile' ? openAuth('login') : handleNavigate(item.id)
                }
                className={cn(
                  'flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors cursor-pointer',
                  active ? 'text-[#0A2E2E] dark:text-teal-300' : 'text-[#7D8581] dark:text-slate-500'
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
