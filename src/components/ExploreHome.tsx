import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  Search,
  ArrowRight,
  Users,
  X,
  SlidersHorizontal,
  Compass,
  ShieldCheck,
  LayoutGrid,
  List,
  GitBranch,
  Radar,
  CheckCircle2,
  Command as CommandIcon,
  ArrowUpRight,
  ArrowLeftRight,
  Phone,
  Lock,
  AlertTriangle,
  BellPlus,
  PlusCircle,
  MessageCircle,
  Copy,
  FileCheck2,
  Calculator,
  FileSignature,
} from 'lucide-react';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';
import { downloadOrShareTransferPoster } from '../lib/posterGenerator';
import { buildWhatsAppTransferUrl, cleanIndianMobile, copyTextWithToast } from '../lib/contactActions';
import { RAILWAY_DEPARTMENTS, RAILWAY_ZONES } from '../data/railwayMasterData';
import { TransferCard, type TransferCardData } from './TransferCard';
import { SpotlightCard } from './ui/SpotlightCard';
import { AnimatedCounter } from './ui/AnimatedCounter';
import { RailCorridorMap } from './ui/RailCorridorMap';
import { CorridorMarquee } from './ui/CorridorMarquee';
import { ChainConnectionMap } from './ui/ChainConnectionMap';
import { cn } from '../lib/cn';
import { SEO_CORRIDORS, SEO_DIVISIONS, SEO_FAQS, SEO_POSTS, SEO_ZONES } from '../data/seoData';

const QUICK_SUGGESTIONS = [
  'Jaipur',
  'Kota to Jaipur ALP',
  'Lucknow Trackman 1800',
  'Mumbai to Patna SM',
  'Delhi Division',
];

const CADRE_CHIPS = [
  { label: 'ALP (1900)', token: 'ALP 1900' },
  { label: 'Trackman (1800)', token: 'Trackman 1800' },
  { label: 'Station Master (4200)', token: 'Station Master 4200' },
  { label: 'Technician (1900)', token: 'Technician 1900' },
  { label: 'Pointsman (1800)', token: 'Pointsman 1800' },
  { label: 'Clerk (1900)', token: 'Clerk 1900' },
];

function getZoneCode(zoneName?: string): string {
  if (!zoneName) return 'IR';
  const found = RAILWAY_ZONES.find(
    (z) => z.name.toLowerCase() === zoneName.toLowerCase()
  );
  return found ? found.code : zoneName.slice(0, 3).toUpperCase();
}

export default function ExploreHome({
  onNavigate,
  onRequireAuth,
  onOpenCommand,
  onOpenQuickPost,
  onSaveAlert,
  onDraftAnnexure,
  onSeoLink,
  externalQuery,
  quickSuggestions,
  featuredCorridors,
  lang = 'en',
}: {
  onNavigate: (tab: string) => void;
  onRequireAuth: (mode: 'login' | 'register', reason?: string) => void;
  onOpenCommand?: () => void;
  onOpenQuickPost?: () => void;
  onSaveAlert?: (query: string) => void;
  onDraftAnnexure?: (item: TransferCardData) => void;
  onSeoLink?: (path: string, query: string, title?: string) => void;
  externalQuery?: { query: string; nonce: number } | null;
  quickSuggestions?: string[];
  featuredCorridors?: Array<{ label: string; query: string; tag: string }>;
  lang?: 'en' | 'hi';
}) {
  const { user, transferRequest } = useUser();
  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'smart' | 'route'>('smart');
  const [routeFrom, setRouteFrom] = useState('');
  const [routeTo, setRouteTo] = useState('');
  const [directionOverride, setDirectionOverride] = useState<'any' | 'to' | 'from'>('any');
  const [deptOverride, setDeptOverride] = useState('');
  const [viewMode, setViewMode] = useState<'card' | 'row'>('card');
  const [qualityFilter, setQualityFilter] = useState<'all' | 'strong' | 'medium'>('all');
  const [selectedChainIdx, setSelectedChainIdx] = useState(0);
  const [activeResultTab, setActiveResultTab] = useState<'direct' | 'chains' | 'nearby'>('direct');
  const [chainTypeFilter, setChainTypeFilter] = useState<'all' | '3-way' | '4-way'>('all');
  const [inlineOriginInput, setInlineOriginInput] = useState('');
  const [result, setResult] = useState<any>(null);
  const [extraExactItems, setExtraExactItems] = useState<TransferCardData[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const searchSeqRef = useRef(0);
  const lastSearchParamsRef = useRef<{
    q: string;
    from?: string;
    to?: string;
    direction?: 'any' | 'to' | 'from';
    dept?: string;
  }>({ q: '' });
  const [stats, setStats] = useState({
    activeRequests: 0,
    communityPosts: 0,
    verifiedUsers: 0,
    zonesCovered: 18,
  });

  const resultsRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      setSearchMode('smart');
      setTimeout(() => searchInputRef.current?.focus(), 0);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    apiFetch('/api/stats').then(({ ok, data }) => {
      if (ok && data) setStats(data);
    });
  }, []);

  const runSmartSearch = useCallback(
    async (
      q: string,
      opts?: {
        direction?: 'any' | 'to' | 'from';
        dept?: string;
        from?: string;
        to?: string;
        scroll?: boolean;
      }
    ) => {
      const reqId = ++searchSeqRef.current;
      const cleaned = q.trim();
      const nextDir = opts?.direction ?? directionOverride;
      const nextDept = opts?.dept !== undefined ? opts.dept : deptOverride;
      setActiveQuery(cleaned || (opts?.from || opts?.to ? `${opts?.from || ''} to ${opts?.to || ''}`.trim() : ''));
      if (q !== undefined && !opts?.from && !opts?.to) setQueryInput(cleaned);
      if (opts?.direction !== undefined) setDirectionOverride(opts.direction);
      if (opts?.dept !== undefined) setDeptOverride(opts.dept);
      setLoading(true);
      setExtraExactItems([]);
      setCurrentPage(1);
      setSelectedChainIdx(0);
      setQualityFilter('all');
      lastSearchParamsRef.current = {
        q: cleaned,
        from: opts?.from?.trim(),
        to: opts?.to?.trim(),
        direction: nextDir,
        dept: nextDept,
      };

      if (opts?.scroll && resultsRef.current) {
        resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      try {
        const qs = new URLSearchParams();
        if (cleaned) qs.set('q', cleaned);
        if (opts?.from?.trim()) qs.set('from', opts.from.trim());
        if (opts?.to?.trim()) qs.set('to', opts.to.trim());
        if (nextDir && nextDir !== 'any' && !opts?.from && !opts?.to) qs.set('direction', nextDir);
        if (nextDept) qs.set('department', nextDept);
        qs.set('includeNearby', 'true');
        qs.set('limit', '24');
        qs.set('page', '1');
        const { ok, data } = await apiFetch(`/api/smart-search?${qs.toString()}`);
        if (reqId !== searchSeqRef.current) return;
        if (ok && data) {
          setResult(data);
          setChainTypeFilter('all');
          setSelectedChainIdx(0);
          if ((data.exactItems?.length || 0) > 0) setActiveResultTab('direct');
          else if ((data.chainRoutes?.length || 0) > 0) setActiveResultTab('chains');
          else if ((data.nearbyItems?.length || 0) > 0) setActiveResultTab('nearby');
          else setActiveResultTab('direct');
        }
      } finally {
        if (reqId === searchSeqRef.current) setLoading(false);
      }
    },
    [directionOverride, deptOverride]
  );

  const handleLoadMore = async () => {
    if (loadingMore || !result) return;
    const nextPage = currentPage + 1;
    const lp = lastSearchParamsRef.current;
    setLoadingMore(true);
    try {
      const qs = new URLSearchParams();
      if (lp.q) qs.set('q', lp.q);
      if (lp.from) qs.set('from', lp.from);
      if (lp.to) qs.set('to', lp.to);
      if (lp.direction && lp.direction !== 'any' && !lp.from && !lp.to) qs.set('direction', lp.direction);
      if (lp.dept) qs.set('department', lp.dept);
      qs.set('includeNearby', 'false');
      qs.set('limit', '24');
      qs.set('page', String(nextPage));
      const { ok, data } = await apiFetch(`/api/smart-search?${qs.toString()}`);
      if (ok && Array.isArray(data?.exactItems) && data.exactItems.length > 0) {
        const seen = new Set([
          ...(result.exactItems || []).map((x: any) => x.id),
          ...extraExactItems.map((x) => x.id),
        ]);
        const fresh = data.exactItems.filter((x: any) => !seen.has(x.id));
        setExtraExactItems((prev) => [...prev, ...fresh]);
        setCurrentPage(nextPage);
        setResult((prev: any) => ({ ...prev, hasMore: Boolean(data.hasMore) }));
      } else {
        setResult((prev: any) => ({ ...prev, hasMore: false }));
      }
    } finally {
      setLoadingMore(false);
    }
  };

  // Initial feed load
  useEffect(() => {
    runSmartSearch('', { direction: 'any', dept: '' });
  }, []);

  // Triggered externally from Cmd+K Command Palette
  useEffect(() => {
    if (externalQuery && externalQuery.query) {
      runSmartSearch(externalQuery.query, { direction: 'any', scroll: true });
      toast.success(`Filtering directory for "${externalQuery.query}"`);
    }
  }, [externalQuery?.nonce]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMode === 'route') {
      const fromVal = routeFrom.trim();
      const toVal = routeTo.trim();
      if (!fromVal && !toVal) {
        runSmartSearch('', { direction: 'any', scroll: true });
        return;
      }
      runSmartSearch('', { from: fromVal, to: toVal, scroll: true });
    } else {
      runSmartSearch(queryInput, { direction: 'any', scroll: true });
    }
  };

  const handleSwapRoute = () => {
    setRouteFrom(routeTo);
    setRouteTo(routeFrom);
  };

  const handleMyRouteSearch = () => {
    if (!transferRequest) return;
    const fromVal = transferRequest.division || transferRequest.zone || '';
    const toVal = transferRequest.wantedDivisions?.[0] || transferRequest.wantedZones?.[0] || '';
    setSearchMode('route');
    setRouteFrom(fromVal);
    setRouteTo(toVal);
    runSmartSearch('', { from: fromVal, to: toVal, scroll: true });
    toast.success(`Searching mutual swaps for ${fromVal} ⇄ ${toVal}`);
  };

  const handleHubOrMarqueeSelect = (query: string, label?: string) => {
    runSmartSearch(query, { direction: 'any', scroll: true });
    toast.success(`Showing transfers around ${label || query}`);
  };

  const handleCopyListingLink = (item: TransferCardData) => {
    const url = `${window.location.origin}/listing/${item.id}`;
    navigator.clipboard.writeText(url).catch(() => {});
    toast.success('Direct share link copied! Share in any railway group.');
  };

  const handleSharePoster = async (item: TransferCardData) => {
    try {
      const res = await downloadOrShareTransferPoster(item, 'share');
      toast.success(
        res === 'shared' ? 'Transfer poster shared!' : 'Poster PNG downloaded — share it anywhere!'
      );
    } catch {
      toast.error('Could not generate poster PNG.');
    }
  };

  const handleReportListing = async (item: TransferCardData) => {
    if (!user) {
      onRequireAuth('login', 'Sign in to report outdated or incorrect listings.');
      return;
    }
    const { ok, data } = await apiFetch(`/api/community/posts/${item.id}/report`, {
      method: 'POST',
    });
    if (ok) {
      toast.success(data?.message || 'Reported to admin for quick review.');
    } else {
      toast.error(data?.message || 'Could not report listing right now.');
    }
  };

  const handleConnectHrms = async (item: TransferCardData) => {
    if (!user) {
      onRequireAuth(
        'register',
        'Create your free account to connect with verified railway employees.'
      );
      return;
    }
    if (!item.hrmsId || item.hrmsId === user.hrmsId) return;
    const { ok, data } = await apiFetch('/api/connections', {
      method: 'POST',
      body: JSON.stringify({
        targetHrmsId: item.hrmsId,
        matchType: 'direct',
        message: `Interested in mutual transfer (${item.zone} • ${item.division}).`,
      }),
    });
    if (ok) {
      toast.success(`Connection request sent to ${item.name}.`);
    } else {
      toast.error(data?.message || 'Could not send request.');
    }
  };

  const totalLiveListings = (stats.activeRequests || 0) + (stats.communityPosts || 0);
  const interpreted = result?.interpreted;
  const allExactItems: TransferCardData[] = useMemo(
    () => [...(result?.exactItems || []), ...extraExactItems],
    [result?.exactItems, extraExactItems]
  );
  const exactItems: TransferCardData[] = useMemo(() => {
    if (qualityFilter === 'strong') {
      return allExactItems.filter((x) => (x.matchScore || 0) >= 85 || x.matchTier === 'exact-swap');
    }
    if (qualityFilter === 'medium') {
      return allExactItems.filter(
        (x) => ((x.matchScore || 0) >= 60 && (x.matchScore || 0) < 85) || x.matchTier === 'zone-match' || x.matchTier === 'nearby'
      );
    }
    return allExactItems;
  }, [allExactItems, qualityFilter]);
  const chainRoutes: any[] = result?.chainRoutes || [];
  const threeWayCount = chainRoutes.filter((c) => c.type === '3-way').length;
  const fourWayCount = chainRoutes.filter((c) => c.type === '4-way').length;
  const visibleChains = useMemo(() => {
    if (chainTypeFilter === 'all') return chainRoutes;
    return chainRoutes.filter((c) => c.type === chainTypeFilter);
  }, [chainRoutes, chainTypeFilter]);
  const activeChain = visibleChains[selectedChainIdx] || visibleChains[0] || null;
  const nearbyItems: TransferCardData[] = result?.nearbyItems || [];
  const strongCount = allExactItems.filter((x) => (x.matchScore || 0) >= 85 || x.matchTier === 'exact-swap').length;
  const mediumCount = allExactItems.filter((x) => ((x.matchScore || 0) >= 60 && (x.matchScore || 0) < 85) || x.matchTier === 'zone-match').length;
  const suggestionList =
    quickSuggestions && quickSuggestions.length > 0 ? quickSuggestions : QUICK_SUGGESTIONS;
  const nearbyDivisions: Array<{ division: string; zone: string }> =
    interpreted?.nearbyDivisions || [];
  const targetLabel =
    interpreted?.targetLocation?.division || interpreted?.targetLocation?.zone || '';
  const activeScopeBadge = targetLabel ? targetLabel.toUpperCase() : 'ALL INDIA';

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* =================================================================
          LAYER A — Editorial Split Hero with Scroll Parallax & Rail Map
          ================================================================= */}
      <section
        className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center pt-2 sm:pt-4"
      >
        {/* Left Column — Editorial Typography + Gradient Search Capsule + Animated Counters */}
        <div className="lg:col-span-7 space-y-6">
          {/* Translucent Eyebrow Pill */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2 rounded-full glass-chip px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-[#0A2E2E] dark:text-teal-200"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0D6B5E] opacity-70" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0D6B5E] dark:bg-teal-400" />
            </span>
            {lang === 'hi'
              ? '18 रेलवे ज़ोन • IREM पैरा 226 निर्देशिका'
              : '18 Railway Zones • IREM Para 226 Directory'}
          </motion.div>

          {/* Sculptural Fraunces Optical Serif Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="font-display text-[38px] sm:text-[50px] lg:text-[56px] font-semibold leading-[1.05] tracking-[-0.028em] text-[#0A2E2E] dark:text-[#F4F1EA]"
          >
            {lang === 'hi' ? (
              <>
                हर रेलवे ज़ोन में अपना{' '}
                <span className="italic font-medium text-[#0D6B5E] dark:text-teal-300">
                  म्यूचुअल ट्रांसफर
                </span>{' '}
                साथी खोजें।
              </>
            ) : (
              <>
                Find your mutual railway transfer{' '}
                <span className="italic font-medium bg-gradient-to-r from-[#0D6B5E] via-[#0A2E2E] to-[#C85A26] dark:from-teal-300 dark:via-emerald-200 dark:to-amber-300 bg-clip-text text-transparent">
                  across every zone.
                </span>
              </>
            )}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="text-sm sm:text-base text-[#5C625F] dark:text-[#98A29E] max-w-xl leading-relaxed font-medium"
          >
            {lang === 'hi'
              ? 'शहर, डिवीज़न, कॉरिडोर या पद से खोजें — नजदीकी डिवीज़न और 2-वे / 3-वे चेन मिलान के साथ।'
              : 'Search naturally by city, division, corridor, or cadre. Automatically surfaces surrounding divisions, grade-pay compatibility, and direct or chain matches.'}
          </motion.p>

          {/* Mode Switcher: Smart Search vs 2-Slot From → To Route */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.13 }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="inline-flex items-center p-1 rounded-xl glass-chip">
              <button
                type="button"
                onClick={() => setSearchMode('smart')}
                className={cn(
                  'relative px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                  searchMode === 'smart'
                    ? 'text-[#0A2E2E] dark:text-teal-200'
                    : 'text-[#5C625F] dark:text-[#98A29E]'
                )}
              >
                {searchMode === 'smart' && (
                  <motion.div
                    layoutId="heroSearchMode"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#E4F2ED] dark:bg-teal-500/20"
                  />
                )}
                <span className="relative z-10">Smart Search</span>
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('route')}
                className={cn(
                  'relative px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer',
                  searchMode === 'route'
                    ? 'text-[#0A2E2E] dark:text-teal-200'
                    : 'text-[#5C625F] dark:text-[#98A29E]'
                )}
              >
                {searchMode === 'route' && (
                  <motion.div
                    layoutId="heroSearchMode"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#E4F2ED] dark:bg-teal-500/20"
                  />
                )}
                <ArrowLeftRight size={12} className="relative z-10" />
                <span className="relative z-10">From → To Route</span>
              </button>
            </div>
            {transferRequest && (
              <button
                type="button"
                onClick={handleMyRouteSearch}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#FAEBE2] text-[#9A3F16] border border-[#C85A26]/25 hover:bg-[#F6DAC9] dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700/40 transition-colors cursor-pointer"
              >
                My Route ({transferRequest.division} ⇄ {transferRequest.wantedDivisions?.[0] || transferRequest.wantedZones?.[0] || 'Open'})
              </button>
            )}
          </motion.div>

          {/* Luminous Conic-Beam Smart Search Capsule */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="conic-beam-wrap"
          >
            <form
              onSubmit={handleSubmit}
              className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-[20.5px] bg-white/95 dark:bg-[#111716]/95 backdrop-blur-xl"
            >
              {searchMode === 'route' ? (
                <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 px-1.5 min-w-0">
                  <div className="flex-1 min-w-0 bg-[#F7F2EA]/75 dark:bg-white/[0.05] rounded-xl px-3 py-1.5 border border-[#0A2E2E]/8 dark:border-white/10">
                    <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                      Current Posting (From)
                    </div>
                    <input
                      type="text"
                      value={routeFrom}
                      onChange={(e) => setRouteFrom(e.target.value)}
                      placeholder="e.g. Kota, Mumbai, NDLS"
                      className="w-full bg-transparent border-0 outline-none text-sm font-semibold text-[#141C1B] dark:text-[#F4F1EA] placeholder:text-[#7D8581] py-0.5"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSwapRoute}
                    className="self-center w-8 h-8 rounded-full glass-chip flex items-center justify-center text-[#C85A26] dark:text-amber-400 hover:bg-[#FAEBE2] transition-colors shrink-0 cursor-pointer"
                    title="Swap From & To"
                  >
                    <ArrowLeftRight size={14} />
                  </button>
                  <div className="flex-1 min-w-0 bg-[#E4F2ED]/65 dark:bg-teal-950/30 rounded-xl px-3 py-1.5 border border-[#0D6B5E]/15 dark:border-teal-700/40">
                    <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#0D6B5E] dark:text-teal-300">
                      Desired Place (To)
                    </div>
                    <input
                      type="text"
                      value={routeTo}
                      onChange={(e) => setRouteTo(e.target.value)}
                      placeholder="e.g. Jaipur, Patna, Lucknow"
                      className="w-full bg-transparent border-0 outline-none text-sm font-semibold text-[#141C1B] dark:text-[#F4F1EA] placeholder:text-[#7D8581] py-0.5"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center gap-2.5 px-3 min-w-0">
                  <Search size={19} className="text-[#0D6B5E] dark:text-teal-400 shrink-0" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder="Try Jaipur, Kota to Jaipur ALP, jaipur jana hai kota se…"
                    className="w-full bg-transparent border-0 outline-none text-sm sm:text-[15px] text-[#141C1B] dark:text-[#F4F1EA] placeholder:text-[#7D8581] py-2.5 font-medium"
                  />
                  {queryInput ? (
                    <button
                      type="button"
                      onClick={() => runSmartSearch('', { direction: 'any', dept: '' })}
                      className="text-[#7D8581] hover:text-[#141C1B] dark:hover:text-white p-1 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X size={16} />
                    </button>
                  ) : (
                    onOpenCommand && (
                      <button
                        type="button"
                        onClick={onOpenCommand}
                        className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#0A2E2E]/12 dark:border-white/15 bg-[#F7F2EA] dark:bg-white/[0.06] px-2 py-1 font-mono text-[10px] font-bold text-[#5C625F] dark:text-[#98A29E] hover:border-[#0D6B5E]/40 cursor-pointer shrink-0"
                        title="Open quick command palette"
                      >
                        <CommandIcon size={10} /> K
                      </button>
                    )
                  )}
                </div>
              )}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                type="submit"
                disabled={loading}
                className="btn-shimmer px-6 py-3 rounded-2xl bg-[#0A2E2E] hover:bg-[#072222] dark:bg-teal-500 dark:hover:bg-teal-400 text-[#FBF8F3] dark:text-[#061D1D] text-sm font-bold flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60 shrink-0"
              >
                {loading ? 'Searching…' : 'Find Matches'}
                <ArrowRight size={15} />
              </motion.button>
            </form>
          </motion.div>

          {/* Quick Suggestion Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#5C625F] dark:text-[#98A29E] mr-1">
              Try
            </span>
            {suggestionList.map((pill) => {
              const isActive = activeQuery.toLowerCase() === pill.toLowerCase();
              return (
                <motion.button
                  key={pill}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => runSmartSearch(pill, { direction: 'any', scroll: true })}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer',
                    isActive
                      ? 'bg-[#0A2E2E] text-[#FBF8F3] shadow-sm dark:bg-teal-500 dark:text-[#061D1D]'
                      : 'glass-chip text-[#2A3331] dark:text-slate-200 hover:border-[#0D6B5E]/40'
                  )}
                >
                  {pill}
                </motion.button>
              );
            })}
          </div>

          {/* 4 Animated Counter Mini-Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <StatTile value={totalLiveListings} suffix="+" label="Active Listings" />
            <StatTile value={stats.verifiedUsers} label="Verified Profiles" />
            <StatTile value={stats.zonesCovered || 18} label="Railway Zones" />
            <StatTile value={70} suffix="+" label="Divisions" />
          </div>

          {/* Cross-Suite Employee Tools Quick Strip */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#5C625F] dark:text-[#98A29E] mr-0.5">
              Employee Tools
            </span>
            <button
              type="button"
              onClick={() => onNavigate('ta-studio')}
              className="glass-chip inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold text-[#9A3F16] dark:text-amber-300 hover:border-[#C85A26]/40 transition-colors cursor-pointer"
            >
              <Calculator size={13} /> TA &amp; Contingency Bill
            </button>
            <button
              type="button"
              onClick={() => onNavigate('office-letters')}
              className="glass-chip inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold text-[#1E3A5F] dark:text-sky-300 hover:border-[#1E3A5F]/40 transition-colors cursor-pointer"
            >
              <FileSignature size={13} /> Office Letters &amp; Dak
            </button>
            <button
              type="button"
              onClick={() => onNavigate('forms')}
              className="glass-chip inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold text-[#0D6B5E] dark:text-teal-300 hover:border-[#0D6B5E]/40 transition-colors cursor-pointer"
            >
              <FileCheck2 size={13} /> Annexure-A / NOC PDF
            </button>
          </div>
        </div>

        {/* Right Column — Interactive Obsidian India Rail Corridor Map (Zero continuous parallax lag) */}
        <div className="lg:col-span-5 relative">
          <RailCorridorMap
            activeLocation={targetLabel || activeQuery}
            onSelectHub={(q) => handleHubOrMarqueeSelect(q)}
          />

          {/* Clean Static Overlapping Glass Badges */}
          <div className="hidden sm:flex items-center gap-2 glass-island rounded-xl px-3 py-2 absolute -left-5 top-16 shadow-lg pointer-events-none">
            <div className="w-6 h-6 rounded-lg bg-[#E4F2ED] dark:bg-teal-950 flex items-center justify-center text-[#0D6B5E] dark:text-teal-300">
              <GitBranch size={13} />
            </div>
            <div className="leading-tight">
              <div className="text-[11px] font-bold text-[#0A2E2E] dark:text-[#F4F1EA]">
                Direct &amp; 3-Way Chain
              </div>
              <div className="text-[9px] text-[#5C625F] dark:text-[#98A29E]">
                Automatic cycle matching
              </div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 glass-island rounded-xl px-3 py-2 absolute -right-3 bottom-24 shadow-lg pointer-events-none">
            <div className="w-6 h-6 rounded-lg bg-[#FAEBE2] dark:bg-amber-950 flex items-center justify-center text-[#C85A26] dark:text-amber-300">
              <Radar size={13} />
            </div>
            <div className="leading-tight">
              <div className="text-[11px] font-bold text-[#0A2E2E] dark:text-[#F4F1EA]">
                Nearby Hub Discovery
              </div>
              <div className="text-[9px] text-[#5C625F] dark:text-[#98A29E]">
                Adjacent divisions included
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          LAYER B — Kinetic Infinite Corridor Marquee
          ================================================================= */}
      <section aria-label="Popular transfer corridors" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C625F] dark:text-[#98A29E]">
            High-Demand Corridors
          </span>
          <span className="text-[11px] font-medium text-[#5C625F] dark:text-[#98A29E] hidden sm:inline">
            Hover to pause • Click any route to filter
          </span>
        </div>
        <CorridorMarquee
          activeQuery={activeQuery}
          corridors={featuredCorridors}
          onSelect={(q, label) => handleHubOrMarqueeSelect(q, label)}
        />
      </section>

      {/* =================================================================
          LAYER C — 3-Card Interactive Bento Feature Strip (When browsing)
          ================================================================= */}
      {!activeQuery && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Bento 1: 2-Way & 3-Way Chain Finder */}
            <SpotlightCard
              enableTilt
              maxTilt={4}
              className="p-5 cursor-pointer group"
              onClick={() => onNavigate('matchmaker')}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-[#E4F2ED] dark:bg-teal-950/70 flex items-center justify-center text-[#0D6B5E] dark:text-teal-300">
                  <GitBranch size={19} />
                </div>
                <ArrowUpRight
                  size={16}
                  className="text-[#5C625F] group-hover:text-[#0A2E2E] dark:group-hover:text-teal-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                />
              </div>
              <h3 className="font-bold text-[15px] text-[#0A2E2E] dark:text-[#F4F1EA] mt-4">
                2-Way &amp; 3-Way Chain Finder
              </h3>
              <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-1 leading-relaxed">
                Unlocks multi-party triangular cycles when direct one-to-one swaps aren&apos;t available.
              </p>
              {/* Mini SVG Triangle Cycle */}
              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#F7F2EA]/90 dark:bg-white/[0.04] px-3.5 py-2.5 border border-[#0A2E2E]/6 dark:border-white/8">
                <svg viewBox="0 0 120 38" className="w-28 h-8 overflow-visible" aria-hidden="true">
                  <path
                    d="M16,30 L60,8 L104,30 Z"
                    fill="none"
                    stroke="#0D6B5E"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                    opacity="0.45"
                  />
                  <circle cx="16" cy="30" r="4" fill="#0A2E2E" />
                  <circle cx="60" cy="8" r="4" fill="#C85A26" />
                  <circle cx="104" cy="30" r="4" fill="#0D6B5E" />
                </svg>
                <span className="font-mono text-[10px] font-bold text-[#0D6B5E] dark:text-teal-300">
                  A → B → C → A
                </span>
              </div>
            </SpotlightCard>

            {/* Bento 2: Nearby Division Radar */}
            <SpotlightCard
              enableTilt
              maxTilt={4}
              className="p-5 cursor-pointer group"
              onClick={() => handleHubOrMarqueeSelect('Jaipur', 'Jaipur & Nearby')}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-[#FAEBE2] dark:bg-amber-950/60 flex items-center justify-center text-[#C85A26] dark:text-amber-300">
                  <Radar size={19} />
                </div>
                <ArrowUpRight
                  size={16}
                  className="text-[#5C625F] group-hover:text-[#C85A26] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                />
              </div>
              <h3 className="font-bold text-[15px] text-[#0A2E2E] dark:text-[#F4F1EA] mt-4">
                Nearby Division Radar
              </h3>
              <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-1 leading-relaxed">
                Searching Jaipur automatically checks neighboring divisions like Ajmer, Kota, and Bikaner.
              </p>
              <div className="mt-4 flex items-center gap-1.5 flex-wrap rounded-xl bg-[#F7F2EA]/90 dark:bg-white/[0.04] px-3 py-2.5 border border-[#0A2E2E]/6 dark:border-white/8">
                {['JP', 'AII', 'KOTA', 'BKN'].map((c, i) => (
                  <span
                    key={c}
                    className={cn(
                      'font-mono text-[10px] font-bold px-2 py-0.5 rounded-md',
                      i === 0
                        ? 'bg-[#0A2E2E] text-[#FBF8F3]'
                        : 'bg-white dark:bg-white/10 text-[#C85A26] dark:text-amber-300 border border-[#C85A26]/20'
                    )}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </SpotlightCard>

            {/* Bento 3: Verified & Rule-Checked */}
            <SpotlightCard
              enableTilt
              maxTilt={4}
              className="p-5 cursor-pointer group"
              onClick={() => onNavigate('rules')}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-[#E4F2ED] dark:bg-teal-950/70 flex items-center justify-center text-[#0A2E2E] dark:text-teal-300">
                  <ShieldCheck size={19} />
                </div>
                <ArrowUpRight
                  size={16}
                  className="text-[#5C625F] group-hover:text-[#0A2E2E] dark:group-hover:text-teal-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                />
              </div>
              <h3 className="font-bold text-[15px] text-[#0A2E2E] dark:text-[#F4F1EA] mt-4">
                Rule-Checked (IREM 226)
              </h3>
              <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-1 leading-relaxed">
                Instant checks on Grade Pay, department, cadre, and social category before you apply.
              </p>
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#F7F2EA]/90 dark:bg-white/[0.04] px-3 py-2.5 border border-[#0A2E2E]/6 dark:border-white/8">
                <CheckCircle2 size={14} className="text-[#0D6B5E] dark:text-teal-400 shrink-0" />
                <span className="font-mono text-[10px] font-bold text-[#0A2E2E] dark:text-slate-200 truncate">
                  Pay Level • Cadre • Category
                </span>
              </div>
            </SpotlightCard>
        </section>
      )}

      {/* =================================================================
          LAYER D — Interactive Explorer Workspace (Sidebar + Boarding-Pass Grid)
          ================================================================= */}
      <div
        ref={resultsRef}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-24"
      >
        {/* Persistent Left Glass Refinement Sidebar */}
        <aside className="lg:col-span-3 lg:sticky lg:top-24 glass-layer-1 rounded-[22px] p-5 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#0A2E2E]/10 dark:border-white/10">
            <span className="font-bold text-sm text-[#0A2E2E] dark:text-[#F4F1EA] flex items-center gap-2">
              <SlidersHorizontal size={15} className="text-[#C85A26] dark:text-amber-400" />
              Guided Refinements
            </span>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#E4F2ED] text-[#0A2E2E] dark:bg-teal-950/60 dark:text-teal-300 truncate max-w-[100px]">
              {activeScopeBadge}
            </span>
          </div>

          {/* Transfer Direction */}
          <div className="space-y-2">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
              Search Mode
            </div>
            <div className="flex flex-col gap-1.5">
              {([
                ['to', targetLabel ? `Going to ${targetLabel} (Posted there)` : 'Going to City (Posted there)'],
                ['from', targetLabel ? `Posted in ${targetLabel} (Wanting in)` : 'Wanting to Come to City'],
              ] as const).map(([dir, label]) => {
                const isSelected =
                  dir === 'to'
                    ? directionOverride === 'to' || directionOverride === 'any'
                    : directionOverride === 'from';
                return (
                  <button
                    key={dir}
                    onClick={() => runSmartSearch(activeQuery, { direction: dir })}
                    className={cn(
                      'w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer',
                      isSelected
                        ? 'bg-[#0A2E2E] text-[#FBF8F3] shadow-xs dark:bg-teal-500 dark:text-[#061D1D]'
                        : 'glass-chip text-[#2A3331] dark:text-slate-200 hover:border-[#0D6B5E]/40'
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nearby Divisions */}
          {nearbyDivisions.length > 0 && (
            <div className="space-y-2">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                Nearby Divisions
              </div>
              <div className="flex flex-wrap gap-1.5">
                {nearbyDivisions.slice(0, 4).map((nd) => (
                  <motion.button
                    key={nd.division}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => runSmartSearch(nd.division, { direction: 'any' })}
                    className="glass-chip px-2.5 py-1 rounded-full text-xs font-semibold text-[#9A3F16] dark:text-amber-300 border-[#C85A26]/25 hover:bg-[#FAEBE2]/80 transition-colors cursor-pointer"
                  >
                    + {nd.division}
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {/* Cadre & Grade Pay */}
          <div className="space-y-2">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
              Cadre &amp; Grade Pay
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CADRE_CHIPS.map((chip) => {
                const isActive = activeQuery
                  .toLowerCase()
                  .includes(chip.token.split(' ')[0].toLowerCase());
                return (
                  <motion.button
                    key={chip.label}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      const nextQ = targetLabel ? `${targetLabel} ${chip.token}` : chip.token;
                      runSmartSearch(nextQ, { direction: 'any' });
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums transition-colors cursor-pointer',
                      isActive
                        ? 'bg-[#C85A26] text-white'
                        : 'glass-chip text-[#2A3331] dark:text-slate-200 hover:border-[#0D6B5E]/40'
                    )}
                  >
                    {chip.label}
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Department Dropdown */}
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
              Department
            </div>
            <select
              value={deptOverride}
              onChange={(e) => runSmartSearch(activeQuery, { dept: e.target.value })}
              className="w-full glass-chip rounded-xl px-3 py-2 text-xs font-semibold text-[#141C1B] dark:text-[#F4F1EA] outline-none focus:border-[#0D6B5E] cursor-pointer"
            >
              <option value="">All Departments</option>
              {RAILWAY_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Obsidian-Pine Sidebar CTA / Active Profile */}
          {!user ? (
            <div className="obsidian-vault rounded-2xl p-4 text-[#F4F1EA] space-y-3">
              <h3 className="font-bold text-sm tracking-tight">Publish Your Transfer Profile</h3>
              <p className="text-xs text-teal-100/75 leading-relaxed">
                Trackmen, SM, ALP, Technicians &amp; Clerks — unlock verified contacts and chain matches.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onRequireAuth('register')}
                  className="flex-1 py-2 rounded-xl bg-[#FBF8F3] text-[#0A2E2E] text-xs font-bold hover:bg-white transition-colors cursor-pointer"
                >
                  Create Account
                </motion.button>
                <button
                  onClick={() => onRequireAuth('login')}
                  className="px-3 py-2 rounded-xl border border-white/25 text-[#F4F1EA] text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>
          ) : (
            <div className="obsidian-vault rounded-2xl p-4 text-[#F4F1EA] space-y-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <ShieldCheck size={13} /> Your Active Profile
              </div>
              <div className="text-sm font-bold truncate">{user.name}</div>
              {transferRequest && (
                <div className="text-xs text-teal-100/75 font-mono">
                  {getZoneCode(transferRequest.zone)} • {transferRequest.division} • GP{' '}
                  {transferRequest.gradePay}
                </div>
              )}
              <button
                onClick={() => onNavigate('matchmaker')}
                className="w-full py-2 rounded-xl bg-[#FBF8F3] text-[#0A2E2E] text-xs font-bold hover:bg-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                View Mutual Matches <ArrowRight size={13} />
              </button>
            </div>
          )}
        </aside>

        {/* Main Results Stage */}
        <section className="lg:col-span-9 space-y-6 min-w-0">
          {/* Top Glass Toolbar with View Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0A2E2E] dark:text-[#F4F1EA]">
                Matching Requests
              </h2>
              {interpreted && (
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <Compass size={13} className="text-[#C85A26]" />
                  <span>
                    Filter:{' '}
                    <strong className="text-[#141C1B] dark:text-white">
                      {interpreted.summaryText}
                    </strong>
                  </span>
                  <span className="font-mono tabular-nums text-[#0D6B5E] dark:text-teal-300 font-bold">
                    ({Number(result?.exactTotal || 0).toLocaleString('en-IN')})
                  </span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
              {activeQuery && onSaveAlert && (
                <button
                  type="button"
                  onClick={() => onSaveAlert(activeQuery)}
                  className="glass-chip px-3 py-1.5 rounded-xl text-xs font-bold text-[#0D6B5E] dark:text-teal-300 hover:bg-emerald-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BellPlus size={13} /> {lang === 'hi' ? 'मैच अलर्ट' : 'Set Alert'}
                </button>
              )}
              {onOpenQuickPost && (
                <button
                  type="button"
                  onClick={onOpenQuickPost}
                  className="px-3 py-1.5 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle size={13} /> {lang === 'hi' ? 'ट्रांसफर डालें' : 'Post Yours'}
                </button>
              )}
              {/* Animated Cards / Compact List Switcher */}
              <div className="inline-flex items-center p-1 rounded-xl glass-chip">
                <button
                  type="button"
                  onClick={() => setViewMode('card')}
                  className={cn(
                    'relative px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                    viewMode === 'card'
                      ? 'text-[#0A2E2E] dark:text-teal-200'
                      : 'text-[#5C625F] dark:text-[#98A29E]'
                  )}
                >
                  {viewMode === 'card' && (
                    <motion.div
                      layoutId="exploreViewToggle"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#E4F2ED] dark:bg-teal-500/20 shadow-xs"
                    />
                  )}
                  <LayoutGrid size={13} className="relative z-10" />
                  <span className="relative z-10">Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('row')}
                  className={cn(
                    'relative px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer',
                    viewMode === 'row'
                      ? 'text-[#0A2E2E] dark:text-teal-200'
                      : 'text-[#5C625F] dark:text-[#98A29E]'
                  )}
                >
                  {viewMode === 'row' && (
                    <motion.div
                      layoutId="exploreViewToggle"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#E4F2ED] dark:bg-teal-500/20 shadow-xs"
                    />
                  )}
                  <List size={13} className="relative z-10" />
                  <span className="relative z-10">List</span>
                </button>
              </div>

              <button
                onClick={() => onNavigate('search')}
                className="text-xs font-semibold text-[#0A2E2E] dark:text-teal-300 hover:underline flex items-center gap-1 cursor-pointer"
              >
                Full Directory <ArrowRight size={13} />
              </button>
            </div>
          </div>

          {/* Clear Plain-Language Search Understanding Banner */}
          {interpreted && (activeQuery || interpreted.targetLocation) && (
            <div className="rounded-2xl bg-[#E4F2ED]/80 dark:bg-teal-950/35 border border-[#0D6B5E]/20 dark:border-teal-700/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#0A2E2E] dark:text-teal-100 leading-relaxed">
                <Compass size={16} className="text-[#C85A26] shrink-0 mt-0.5" />
                <div>
                  {interpreted.direction === 'route' && interpreted.fromLocation && interpreted.toLocation ? (
                    <span>
                      <strong>Route:</strong>{' '}
                      {interpreted.fromLocation.division || interpreted.fromLocation.zone} →{' '}
                      {interpreted.toLocation.division || interpreted.toLocation.zone} — Direct Swaps ({Number(result?.exactTotal || 0).toLocaleString('en-IN')}),{' '}
                      3-Way &amp; 4-Way Chains ({chainRoutes.length}), aur Nearby/Leaving ({nearbyItems.length}) alag-alag tabs mein hain.
                    </span>
                  ) : interpreted.direction === 'from' && targetLabel ? (
                    <span>
                      <strong>Origin:</strong> {targetLabel} se — Yahan {targetLabel} aana chahne wale employees dikh rahe hain.
                    </span>
                  ) : targetLabel ? (
                    <span>
                      <strong>Target:</strong> {targetLabel} jana hai — Yahan <strong>{targetLabel} mein abhi posted</strong> (bahar aane wale) employees dikh rahe hain.
                    </span>
                  ) : (
                    <span>{interpreted.summaryText}</span>
                  )}
                </div>
              </div>
              {interpreted.direction !== 'route' && targetLabel && (
                <button
                  type="button"
                  onClick={() => {
                    if (transferRequest?.division) {
                      setSearchMode('route');
                      setRouteFrom(transferRequest.division);
                      setRouteTo(targetLabel);
                      runSmartSearch('', { from: transferRequest.division, to: targetLabel, scroll: false });
                    } else {
                      setActiveResultTab('chains');
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#0A2E2E] text-[#FBF8F3] dark:bg-teal-500 dark:text-[#061D1D] text-[11px] font-bold shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                >
                  {transferRequest?.division
                    ? `Find 3/4-Way from ${transferRequest.division}`
                    : 'Find 3-Way / 4-Way Chains'}
                </button>
              )}
            </div>
          )}

          {/* Segmented Zero-Confusion 3-Tab Result Bar */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl glass-layer-1 border border-[#0A2E2E]/10 dark:border-white/10">
            {[
              {
                id: 'direct' as const,
                icon: CheckCircle2,
                label:
                  interpreted?.direction === 'route'
                    ? 'Direct Swaps'
                    : interpreted?.direction === 'from' && targetLabel
                      ? `Wanting ${targetLabel}`
                      : targetLabel
                        ? `Posted in ${targetLabel}`
                        : 'Direct Matches',
                count: Number(result?.exactTotal ?? exactItems.length),
                highlight: false,
              },
              {
                id: 'chains' as const,
                icon: GitBranch,
                label: '3-Way & 4-Way Chains',
                count: chainRoutes.length,
                highlight: chainRoutes.length > 0,
              },
              {
                id: 'nearby' as const,
                icon: Radar,
                label: interpreted?.direction === 'route' && targetLabel ? `Nearby & Leaving ${targetLabel}` : 'Nearby Divisions',
                count: nearbyItems.length,
                highlight: false,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeResultTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveResultTab(tab.id)}
                  className={cn(
                    'flex-1 min-w-[140px] flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer',
                    isActive
                      ? 'bg-[#0A2E2E] text-[#FBF8F3] shadow-sm dark:bg-teal-500 dark:text-[#061D1D]'
                      : tab.highlight
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/60'
                        : 'text-[#44504E] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
                  )}
                >
                  <Icon size={14} className="shrink-0" />
                  <span className="truncate">{tab.label}</span>
                  <span
                    className={cn(
                      'font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums',
                      isActive
                        ? 'bg-white/20 text-white dark:bg-[#061D1D]/20 dark:text-[#061D1D]'
                        : tab.highlight
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0A2E2E]/10 text-[#0A2E2E] dark:bg-white/10 dark:text-slate-200'
                    )}
                  >
                    {tab.count.toLocaleString('en-IN')}
                  </span>
                </button>
              );
            })}
          </div>

          {/* ─── TAB 1: DIRECT MATCHES ─── */}
          {activeResultTab === 'direct' && (
            <div className="space-y-4">
              {allExactItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {([
                    ['all', `All (${allExactItems.length})`, ''],
                    ['strong', `Strong Match (${strongCount})`, 'bg-emerald-500'],
                    ['medium', `Good / Zone (${mediumCount})`, 'bg-amber-400'],
                  ] as const).map(([key, label, dot]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setQualityFilter(key)}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer',
                        qualityFilter === key
                          ? 'bg-[#0A2E2E] text-white border-[#0A2E2E] dark:bg-teal-500 dark:text-[#061D1D]'
                          : 'glass-chip text-[#2A3331] dark:text-slate-200 hover:border-[#0D6B5E]/35'
                      )}
                    >
                      {dot && <span className={cn('w-2 h-2 rounded-full', dot)} />}
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {loading ? (
                <div
                  className={cn(
                    viewMode === 'card'
                      ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                      : 'space-y-3'
                  )}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className={cn(
                        'rounded-[22px] glass-porcelain animate-pulse',
                        viewMode === 'card' ? 'h-60' : 'h-24'
                      )}
                    />
                  ))}
                </div>
              ) : exactItems.length === 0 ? (
                <SpotlightCard className="py-14 px-6 text-center space-y-3">
                  <Users size={36} className="mx-auto text-[#9CA39F]" />
                  <p className="font-bold text-[#0A2E2E] dark:text-[#F4F1EA] text-sm">
                    {result?.source === 'offline'
                      ? 'Live directory is currently syncing — please check back shortly.'
                      : chainRoutes.length > 0
                        ? `No direct 1-to-1 swap yet — ${chainRoutes.length} connected 3-Way / 4-Way Chain Route(s) found!`
                        : 'No direct matching listings found for this route.'}
                  </p>
                  <p className="text-xs text-[#5C625F] dark:text-[#98A29E] max-w-md mx-auto">
                    {chainRoutes.length > 0
                      ? 'Switch to the 3-Way & 4-Way Chains tab to connect through intermediate divisions.'
                      : 'Try checking the 3-Way & 4-Way Chains tab or Nearby & Leaving tab to widen your options.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {chainRoutes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveResultTab('chains')}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <GitBranch size={13} /> View {chainRoutes.length} Chain Routes
                      </button>
                    )}
                    {nearbyItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveResultTab('nearby')}
                        className="glass-chip px-4 py-2 rounded-xl text-xs font-bold text-[#0A2E2E] dark:text-teal-300 cursor-pointer"
                      >
                        View Nearby &amp; Leaving ({nearbyItems.length})
                      </button>
                    )}
                  </div>
                </SpotlightCard>
              ) : (
                <div className="space-y-4">
                  <div
                    className={cn(
                      viewMode === 'card'
                        ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                        : 'space-y-3'
                    )}
                  >
                    {exactItems.map((item, idx) => (
                      <TransferCard
                        key={item.id}
                        item={item}
                        variant={viewMode}
                        index={idx}
                        isLoggedIn={Boolean(user)}
                        onUnlock={() =>
                          onRequireAuth(
                            'register',
                            'Sign in or register free to view contact details and send connection requests.'
                          )
                        }
                        onConnect={() => handleConnectHrms(item)}
                        onSharePoster={handleSharePoster}
                        onReport={handleReportListing}
                        onDraftAnnexure={onDraftAnnexure}
                        onCopyLink={handleCopyListingLink}
                      />
                    ))}
                  </div>
                  {result?.hasMore && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={handleLoadMore}
                        disabled={loadingMore}
                        className="glass-chip px-6 py-2.5 rounded-xl text-xs font-bold text-[#0A2E2E] dark:text-teal-300 hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {loadingMore
                          ? 'Loading more…'
                          : `Load More Listings (${exactItems.length} of ${Number(result?.exactTotal || exactItems.length).toLocaleString('en-IN')})`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ─── TAB 2: DEDICATED 3-WAY & 4-WAY CHAINS ─── */}
          {activeResultTab === 'chains' && (
            <div className="space-y-4">
              {chainRoutes.length > 0 && activeChain ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {([
                        ['all', `All (${chainRoutes.length})`],
                        ['3-way', `3-Way (${threeWayCount})`],
                        ['4-way', `4-Way (${fourWayCount})`],
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setChainTypeFilter(key);
                            setSelectedChainIdx(0);
                          }}
                          className={cn(
                            'px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                            chainTypeFilter === key
                              ? 'bg-[#0A2E2E] text-white border-[#0A2E2E] dark:bg-teal-500 dark:text-[#061D1D]'
                              : 'glass-chip text-[#2A3331] dark:text-slate-200'
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] font-medium text-[#5C625F] dark:text-[#98A29E]">
                      Click any route below to view its loop map &amp; partner contacts
                    </span>
                  </div>

                  {/* Chain selector chips */}
                  <div className="flex flex-wrap gap-2">
                    {visibleChains.map((ch, idx) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedChainIdx(idx)}
                        className={cn(
                          'px-3 py-1.5 rounded-xl text-[11px] font-bold font-mono border cursor-pointer transition-colors',
                          activeChain.id === ch.id
                            ? 'bg-[#0A2E2E] text-white border-[#0A2E2E] dark:bg-teal-500 dark:text-[#061D1D]'
                            : ch.quality === 'high'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300'
                        )}
                      >
                        {ch.type === '4-way' ? '4-Way' : '3-Way'} via {ch.bridgeLabel} • {ch.matchScore}%
                      </button>
                    ))}
                  </div>

                  {/* Visual Loop Map */}
                  <ChainConnectionMap
                    cycle={activeChain.cycle}
                    type={activeChain.type}
                    matchScore={activeChain.matchScore}
                    legQualities={activeChain.legQualities}
                  />

                  {/* Step-by-Step Plain-Language Flow Strip */}
                  <div className="rounded-2xl bg-[#F7F2EA]/85 dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-4 space-y-2.5">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6B5E] dark:text-teal-300">
                      Step-by-Step Chain Flow ({activeChain.type === '4-way' ? '4 Employees Loop' : '3 Employees Loop'})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {activeChain.cycle.map((node: any, idx: number) => {
                        const nextNode = activeChain.cycle[(idx + 1) % activeChain.cycle.length];
                        return (
                          <div
                            key={`${node.id}-${idx}`}
                            className="rounded-xl bg-white dark:bg-[#141F1F] border border-[#0A2E2E]/8 dark:border-white/10 p-3 text-xs space-y-1"
                          >
                            <div className="font-mono text-[9.5px] font-bold text-[#C85A26] dark:text-amber-400">
                              STEP {idx + 1} • {node.listingType === 'you' ? 'YOU' : `PARTNER ${idx}`}
                            </div>
                            <div className="font-bold text-[#0A2E2E] dark:text-white truncate">
                              {node.name}
                            </div>
                            <div className="text-[11px] font-semibold text-[#3D4B49] dark:text-slate-300 flex items-center gap-1 flex-wrap">
                              <span>{node.division}</span>
                              <ArrowRight size={11} className="text-[#0D6B5E] shrink-0" />
                              <span className="text-[#0D6B5E] dark:text-teal-300">{nextNode.division}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {activeChain.categoryWarning && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3.5 py-2">
                      <AlertTriangle size={14} /> {activeChain.categoryWarning}
                    </div>
                  )}

                  {/* Partner Contact Cards inside active 3-way / 4-way chain */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeChain.cycle
                      .filter((node: any) => node.listingType !== 'you')
                      .map((partner: any, pIdx: number) => {
                        const nextIdx = (pIdx + 2) % activeChain.cycle.length;
                        const destDiv = activeChain.cycle[nextIdx]?.division || partner.wantedDivisions?.[0] || partner.wantedZones?.[0] || 'Target';
                        const mob = user && !partner.phoneLocked ? cleanIndianMobile(partner.contactMobile) : null;
                        const waUrl = mob
                          ? buildWhatsAppTransferUrl(
                              { ...partner, contactMobile: mob },
                              user
                                ? {
                                    name: user.name,
                                    division: transferRequest?.division,
                                    zone: transferRequest?.zone,
                                    post: transferRequest?.post,
                                    gradePay: transferRequest?.gradePay,
                                  }
                                : null
                            )
                          : null;
                        const partnerCardData: TransferCardData = {
                          id: String(partner.id || '').replace(/^(pool|reg)-/, ''),
                          listingType: partner.listingType === 'hrms' ? 'hrms' : 'pool',
                          badgeLabel: partner.isVerified ? 'Verified' : 'Active',
                          name: partner.name,
                          hrmsId: partner.hrmsId,
                          zone: partner.zone,
                          division: partner.division,
                          station: partner.station || 'Unspecified',
                          department: partner.department,
                          post: partner.post || 'Unspecified',
                          gradePay: String(partner.gradePay),
                          category: partner.category || 'UR',
                          wantedZones: partner.wantedZones || [],
                          wantedDivisions: partner.wantedDivisions || [],
                          contactMobile: mob || undefined,
                        };

                        return (
                          <SpotlightCard key={partner.id} className="rounded-2xl p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-[#0A2E2E] dark:text-[#F4F1EA] flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#E4F2ED] text-[#0A2E2E] dark:bg-teal-950 dark:text-teal-300">
                                    Partner {pIdx + 1}
                                  </span>
                                  <span className="truncate">{partner.name}</span>
                                </div>
                                <div className="text-xs font-semibold text-[#141C1B]/85 dark:text-slate-200 mt-1">
                                  Posted: <strong>{partner.division}</strong> ({getZoneCode(partner.zone)}) → Wants: <strong className="text-[#0D6B5E] dark:text-teal-300">{destDiv}</strong>
                                </div>
                                <div className="text-[11px] text-[#5C625F] dark:text-[#98A29E] mt-0.5">
                                  {partner.post || partner.department} • GP ₹{partner.gradePay} • {partner.category || 'UR'}
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#0A2E2E]/8 dark:border-white/10">
                              {onDraftAnnexure && (
                                <button
                                  type="button"
                                  onClick={() => onDraftAnnexure(partnerCardData)}
                                  className="glass-chip px-2.5 py-1.5 rounded-xl text-[#C85A26] hover:bg-orange-50 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  title="Draft Joint Annexure-A PDF"
                                >
                                  <FileCheck2 size={13} /> PDF
                                </button>
                              )}
                              {!user ? (
                                <button
                                  onClick={() => onRequireAuth('register', 'Create your free account to unlock chain partner contacts.')}
                                  className="px-3 py-1.5 rounded-xl bg-[#0A2E2E] text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                                >
                                  <Lock size={11} /> Unlock Contact
                                </button>
                              ) : partner.listingType === 'hrms' ? (
                                <button
                                  onClick={() => handleConnectHrms(partner)}
                                  className="px-3 py-1.5 rounded-xl bg-[#0A2E2E] text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                                >
                                  Connect <ArrowRight size={11} />
                                </button>
                              ) : mob ? (
                                <>
                                  <a
                                    href={`tel:+91${mob}`}
                                    className="px-2.5 py-1.5 rounded-xl bg-[#0D6B5E] hover:bg-[#0A574D] text-white text-[11px] font-bold font-mono flex items-center gap-1 shrink-0"
                                    title={`Call ${mob}`}
                                  >
                                    <Phone size={11} /> Call
                                  </a>
                                  {waUrl && (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
                                      title="Chat on WhatsApp"
                                    >
                                      <MessageCircle size={11} /> WhatsApp
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => copyTextWithToast(mob, 'Mobile number')}
                                    className="glass-chip p-1.5 rounded-xl text-[#0A2E2E] dark:text-teal-200 hover:bg-white cursor-pointer"
                                    title={`Copy ${mob}`}
                                    aria-label="Copy mobile number"
                                  >
                                    <Copy size={12} />
                                  </button>
                                </>
                              ) : (
                                <span className="text-[11px] font-semibold text-[#5C625F] shrink-0">Listed</span>
                              )}
                            </div>
                          </SpotlightCard>
                        );
                      })}
                  </div>
                </>
              ) : interpreted?.direction !== 'route' ? (
                <SpotlightCard className="p-6 sm:p-8 text-center space-y-4">
                  <GitBranch size={36} className="mx-auto text-[#0D6B5E] dark:text-teal-400" />
                  <div className="space-y-1">
                    <h3 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white">
                      Enter Your Current Posting to Find 3-Way &amp; 4-Way Chains
                    </h3>
                    <p className="text-xs text-[#5C625F] dark:text-[#98A29E] max-w-md mx-auto">
                      You searched for {targetLabel || 'a destination'}. Tell us where you are currently posted (e.g. Bhavnagar) so we can connect a closed loop back to your division!
                    </p>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const orig = inlineOriginInput.trim() || transferRequest?.division || '';
                      if (!orig || !targetLabel) return;
                      setSearchMode('route');
                      setRouteFrom(orig);
                      setRouteTo(targetLabel);
                      runSmartSearch('', { from: orig, to: targetLabel, scroll: false });
                    }}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 max-w-md mx-auto"
                  >
                    <input
                      type="text"
                      value={inlineOriginInput}
                      onChange={(e) => setInlineOriginInput(e.target.value)}
                      placeholder={transferRequest?.division ? `e.g. ${transferRequest.division}` : 'Your current station/division (e.g. Bhavnagar)'}
                      className="flex-1 rounded-xl border border-[#0A2E2E]/15 dark:border-white/15 bg-white dark:bg-[#141F1F] px-3.5 py-2.5 text-xs font-semibold outline-none focus:border-[#0D6B5E]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl bg-[#0A2E2E] text-white dark:bg-teal-500 dark:text-[#061D1D] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      Find 3-Way &amp; 4-Way Chains <ArrowRight size={13} />
                    </button>
                  </form>
                </SpotlightCard>
              ) : (
                <SpotlightCard className="p-8 text-center space-y-3">
                  <GitBranch size={34} className="mx-auto text-[#9CA39F]" />
                  <p className="font-bold text-[#0A2E2E] dark:text-white text-sm">
                    No closed 3-way or 4-way loop found for this exact route &amp; Grade Pay yet.
                  </p>
                  <p className="text-xs text-[#5C625F] dark:text-[#98A29E] max-w-md mx-auto">
                    Try removing any strict post/category filter, check the Nearby &amp; Leaving tab, or post your transfer request so new employees can close your chain.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {nearbyItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveResultTab('nearby')}
                        className="glass-chip px-4 py-2 rounded-xl text-xs font-bold text-[#0A2E2E] dark:text-teal-300 cursor-pointer"
                      >
                        Check Nearby &amp; Leaving ({nearbyItems.length})
                      </button>
                    )}
                    {onOpenQuickPost && (
                      <button
                        type="button"
                        onClick={onOpenQuickPost}
                        className="px-4 py-2 rounded-xl bg-[#C85A26] text-white text-xs font-bold cursor-pointer"
                      >
                        Post Your Transfer
                      </button>
                    )}
                  </div>
                </SpotlightCard>
              )}
            </div>
          )}

          {/* ─── TAB 3: NEARBY & LEAVING TARGET ─── */}
          {activeResultTab === 'nearby' && (
            <div className="space-y-4">
              {nearbyDivisions.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {nearbyDivisions.slice(0, 4).map((nd) => (
                    <SpotlightCard
                      key={`${nd.zone}-${nd.division}`}
                      className="rounded-2xl p-4 cursor-pointer group"
                      onClick={() => handleHubOrMarqueeSelect(nd.division, `${nd.division} Division`)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[#0A2E2E] dark:text-[#F4F1EA] text-sm truncate">
                            {nd.division} Division
                          </div>
                          <div className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5 truncate">
                            <span className="font-mono font-bold text-[#C85A26] dark:text-amber-400">
                              {getZoneCode(nd.zone)}
                            </span>{' '}
                            • {nd.zone}
                          </div>
                        </div>
                        <ArrowRight
                          size={18}
                          className="text-[#0A2E2E] dark:text-teal-300 group-hover:translate-x-1 transition-transform shrink-0"
                        />
                      </div>
                    </SpotlightCard>
                  ))}
                </div>
              )}

              {nearbyItems.length > 0 ? (
                <div
                  className={cn(
                    viewMode === 'card'
                      ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                      : 'space-y-3'
                  )}
                >
                  {nearbyItems.map((item, idx) => (
                    <TransferCard
                      key={item.id}
                      item={item}
                      variant={viewMode}
                      index={idx}
                      isLoggedIn={Boolean(user)}
                      onUnlock={() =>
                        onRequireAuth(
                          'register',
                          'Sign in or register free to view contact details for nearby listings.'
                        )
                      }
                      onConnect={() => handleConnectHrms(item)}
                      onSharePoster={handleSharePoster}
                      onReport={handleReportListing}
                      onDraftAnnexure={onDraftAnnexure}
                      onCopyLink={handleCopyListingLink}
                    />
                  ))}
                </div>
              ) : (
                <SpotlightCard className="py-12 px-6 text-center space-y-2">
                  <Radar size={32} className="mx-auto text-[#9CA39F]" />
                  <p className="font-bold text-[#0A2E2E] dark:text-white text-sm">
                    No additional nearby or leaving listings found.
                  </p>
                  <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                    Check the Direct Matches or 3-Way &amp; 4-Way Chains tabs above.
                  </p>
                </SpotlightCard>
              )}
            </div>
          )}
        </section>
      </div>

      {/* =================================================================
          LAYER E — Crawlable All-India Transfer Directory & FAQ (SEO)
          ================================================================= */}
      <section className="glass-porcelain rounded-3xl p-6 sm:p-8 space-y-6 mt-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#0A2E2E] dark:text-[#F4F1EA]">
            Explore Indian Railways Mutual Transfers by Zone, Division &amp; Cadre
          </h2>
          <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
            Direct access to popular routes, division transfer boards, official Annexure-A PDF proformas &amp; IREM Vol-I Para 226 guidance.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
          {/* Zones */}
          <div className="space-y-2">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6B5E] dark:text-teal-300">
              All 18 Railway Zones
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {SEO_ZONES.map((z) => (
                <a
                  key={z.slug}
                  href={`/transfers/zone/${z.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    if (onSeoLink) onSeoLink(`/transfers/zone/${z.slug}`, z.name);
                    else runSmartSearch(z.name, { direction: 'any', scroll: true });
                  }}
                  className="px-2 py-1 rounded-lg bg-[#F7F2EA]/85 dark:bg-white/[0.05] hover:bg-[#E4F2ED] dark:hover:bg-teal-950/60 text-[#0A2E2E] dark:text-slate-200 font-semibold transition-colors"
                >
                  {z.code}
                </a>
              ))}
            </div>
          </div>

          {/* Popular Divisions */}
          <div className="space-y-2">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0D6B5E] dark:text-teal-300">
              Popular Divisions
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {SEO_DIVISIONS.slice(0, 18).map((d) => (
                <a
                  key={d.slug}
                  href={`/transfers/division/${d.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    if (onSeoLink) onSeoLink(`/transfers/division/${d.slug}`, d.name);
                    else runSmartSearch(d.name, { direction: 'any', scroll: true });
                  }}
                  className="px-2 py-1 rounded-lg bg-[#F7F2EA]/85 dark:bg-white/[0.05] hover:bg-[#E4F2ED] dark:hover:bg-teal-950/60 text-[#141C1B] dark:text-slate-200 font-medium transition-colors"
                >
                  {d.name}
                </a>
              ))}
            </div>
          </div>

          {/* Cadres / Posts */}
          <div className="space-y-2">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C85A26] dark:text-amber-400">
              By Post / Cadre
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {SEO_POSTS.slice(0, 10).map((p) => (
                <a
                  key={p.slug}
                  href={`/transfers/post/${p.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    if (onSeoLink) onSeoLink(`/transfers/post/${p.slug}`, p.query);
                    else runSmartSearch(p.query, { direction: 'any', scroll: true });
                  }}
                  className="px-2 py-1 rounded-lg bg-[#FAEBE2]/75 dark:bg-amber-950/35 hover:bg-[#F5D6C3] text-[#9A3F16] dark:text-amber-300 font-medium transition-colors"
                >
                  {p.name.split('(')[0].trim()}
                </a>
              ))}
            </div>
          </div>

          {/* Popular Routes */}
          <div className="space-y-2">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C85A26] dark:text-amber-400">
              Top Transfer Routes
            </h3>
            <ul className="space-y-1">
              {SEO_CORRIDORS.slice(0, 8).map((c) => (
                <li key={c.slug}>
                  <a
                    href={`/transfers/route/${c.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      const q = `${c.from} to ${c.to}`;
                      if (onSeoLink) onSeoLink(`/transfers/route/${c.slug}`, q);
                      else runSmartSearch('', { from: c.from, to: c.to, scroll: true });
                    }}
                    className="text-[#0A2E2E] dark:text-teal-300 hover:underline font-medium"
                  >
                    {c.from} → {c.to} Mutual Transfer
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* FAQ Accordion */}
        <div className="pt-5 border-t border-[#0A2E2E]/10 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="font-bold text-sm text-[#0A2E2E] dark:text-[#F4F1EA]">
              Frequently Asked Questions — Indian Railways Mutual Transfer
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('forms')}
              className="text-xs font-bold text-[#0D6B5E] dark:text-teal-300 hover:underline cursor-pointer"
            >
              Download Annexure-A PDF Forms →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {SEO_FAQS.map((faq) => (
              <details
                key={faq.question}
                className="rounded-2xl bg-[#F7F2EA]/75 dark:bg-white/[0.04] border border-[#0A2E2E]/8 dark:border-white/10 px-4 py-3 text-xs group"
              >
                <summary className="font-bold text-[#0A2E2E] dark:text-[#F4F1EA] cursor-pointer list-none flex items-center justify-between gap-2">
                  <span>{faq.question}</span>
                  <span className="text-[#C85A26] font-mono text-sm group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="text-[#5C625F] dark:text-[#98A29E] mt-2 leading-relaxed">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function StatTile({
  value,
  suffix = '',
  label,
}: {
  value: number;
  suffix?: string;
  label: string;
}) {
  return (
    <div className="glass-porcelain rounded-2xl px-3.5 py-3">
      <div className="text-lg sm:text-xl font-extrabold text-[#0A2E2E] dark:text-teal-300 tabular-nums leading-tight">
        <AnimatedCounter value={value} suffix={suffix} />
      </div>
      <div className="text-[11px] font-medium text-[#5C625F] dark:text-[#98A29E] truncate mt-0.5">
        {label}
      </div>
    </div>
  );
}
