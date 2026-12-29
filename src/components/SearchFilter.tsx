import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Filter,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import EligibilityBreakdownModal from './EligibilityBreakdownModal';
import { TransferCard, type TransferCardData } from './TransferCard';
import { toast } from 'sonner';
import { downloadOrShareTransferPoster } from '../lib/posterGenerator';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';
import {
  RAILWAY_ZONES,
  RAILWAY_DEPARTMENTS,
  PAY_LEVELS,
  SOCIAL_CATEGORIES,
  getDivisionsForZone,
  normalizeDepartment,
} from '../data/railwayMasterData';
import { RailwayRuleEngine, type MasterProfile } from '../railwayRuleEngine';

type SourceMode = 'all' | 'registered' | 'community';

export default function SearchFilter({
  onNavigate,
  onRequireAuth,
  onDraftAnnexure,
}: {
  onNavigate?: (tab: string) => void;
  onRequireAuth?: (mode: 'login' | 'register', reason?: string) => void;
  onDraftAnnexure?: (item: TransferCardData) => void;
}) {
  const { user, transferRequest } = useUser();
  const [sourceMode, setSourceMode] = useState<SourceMode>('all');
  const [registeredItems, setRegisteredItems] = useState<any[]>([]);
  const [communityItems, setCommunityItems] = useState<any[]>([]);
  const [totalReg, setTotalReg] = useState(0);
  const [totalComm, setTotalComm] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<any>(null);
  const [feedback, setFeedback] = useState('');
  const [filters, setFilters] = useState({
    zone: '',
    division: '',
    wantedZone: '',
    wantedDivision: '',
    includeNearby: true,
    department: '',
    gradePay: '',
    category: '',
    station: '',
  });

  const divisions = filters.zone ? getDivisionsForZone(filters.zone) : [];
  const wantedDivisions = filters.wantedZone ? getDivisionsForZone(filters.wantedZone) : [];
  const searchSeqRef = useRef(0);

  const handleSearch = useCallback(
    async (pageNum: number = 1) => {
      const reqId = ++searchSeqRef.current;
      setLoading(true);
      try {
        const regQs = new URLSearchParams();
        const commQs = new URLSearchParams();
        for (const qs of [regQs, commQs]) {
          if (filters.zone) qs.set('zone', filters.zone);
          if (filters.division) qs.set('division', filters.division);
          if (filters.wantedZone) qs.set('wantedZone', filters.wantedZone);
          if (filters.wantedDivision) qs.set('wantedDivision', filters.wantedDivision);
          if (filters.includeNearby) qs.set('includeNearby', 'true');
          if (filters.department) qs.set('department', filters.department);
          if (filters.gradePay) qs.set('gradePay', filters.gradePay);
          if (filters.category) qs.set('category', filters.category);
          qs.set('page', String(pageNum));
          qs.set('limit', '15');
        }
        if (filters.station.trim()) {
          regQs.set('station', filters.station.trim());
          commQs.set('q', filters.station.trim());
        }

        const [regRes, commRes] = await Promise.all([
          sourceMode === 'community' ? Promise.resolve(null) : apiFetch(`/api/search?${regQs.toString()}`),
          sourceMode === 'registered' ? Promise.resolve(null) : apiFetch(`/api/community/posts?${commQs.toString()}`),
        ]);

        // Ignore stale out-of-order responses
        if (reqId !== searchSeqRef.current) return;

        const rItems = regRes?.ok && Array.isArray(regRes.data?.items) ? regRes.data.items : [];
        const cItems = commRes?.ok && Array.isArray(commRes.data?.items) ? commRes.data.items : [];
        setRegisteredItems(rItems);
        setCommunityItems(cItems);
        setTotalReg(regRes?.ok ? Number(regRes.data?.total) || 0 : 0);
        setTotalComm(commRes?.ok ? Number(commRes.data?.total) || 0 : 0);
        setPage(pageNum);
        setHasMore(Boolean(regRes?.data?.hasMore || commRes?.data?.hasMore));
      } finally {
        if (reqId === searchSeqRef.current) setLoading(false);
      }
    },
    [filters, sourceMode]
  );

  // Debounce text search; instant reload on dropdown/mode changes
  useEffect(() => {
    const t = setTimeout(() => handleSearch(1), filters.station ? 300 : 0);
    return () => clearTimeout(t);
  }, [
    sourceMode,
    filters.zone,
    filters.division,
    filters.wantedZone,
    filters.wantedDivision,
    filters.includeNearby,
    filters.department,
    filters.gradePay,
    filters.category,
    filters.station,
    handleSearch,
  ]);

  const applyMatchMyRoute = () => {
    if (!transferRequest) return;
    setFilters({
      zone: transferRequest.wantedZones?.[0] || '',
      division: transferRequest.wantedDivisions?.[0] || '',
      wantedZone: transferRequest.zone || '',
      wantedDivision: transferRequest.division || '',
      includeNearby: true,
      department: transferRequest.department || '',
      gradePay: transferRequest.gradePay || '',
      category: '',
      station: '',
    });
  };

  const resetFilters = () => {
    setFilters({
      zone: '',
      division: '',
      wantedZone: '',
      wantedDivision: '',
      includeNearby: true,
      department: '',
      gradePay: '',
      category: '',
      station: '',
    });
  };

  const evaluateCandidate = (req: any, isCommunity = false) => {
    if (!user || !transferRequest) return null;
    const uA: MasterProfile = {
      id: user._id,
      hrmsId: user.hrmsId,
      name: user.name,
      category: (transferRequest.category || 'UR') as any,
      appointedAgainstCategory: user.appointedAgainstCategory || (transferRequest.category as any),
      isPwBD: Boolean(user.isPwBD),
      spouseGround: Boolean(user.spouseGround),
      medicalCategory: (user.medicalCategory || 'B1') as any,
      educationalQualifications: user.educationalQualifications || [],
      initialAppointment: {
        gradePay: user.initialAppointment?.gradePay || transferRequest.gradePay,
        post: user.initialAppointment?.post || transferRequest.post,
        department: normalizeDepartment(transferRequest.department),
        recruitmentType: (user.recruitmentType || 'Direct Recruitment (RRB/RRC)') as any,
      },
      currentStatus: {
        gradePay: transferRequest.gradePay,
        post: transferRequest.post,
        isPromoted: Boolean(transferRequest.currentStatus?.isPromoted),
      },
      probationCompleted: transferRequest.probationCompleted ?? true,
      hasQuarters: Boolean(user.hasQuarters),
      hasPendingVigilanceOrDAR: Boolean(user.hasPendingVigilanceOrDAR),
    };

    const pUser = isCommunity ? {} : req.userId || {};
    const uB: MasterProfile = {
      id: req._id,
      hrmsId: isCommunity ? req.hrmsId : pUser.hrmsId,
      name: isCommunity ? req.senderName : pUser.name,
      category: (req.category || 'UR') as any,
      appointedAgainstCategory: isCommunity ? (req.category as any) : pUser.appointedAgainstCategory || (req.category as any),
      isPwBD: Boolean(pUser.isPwBD),
      spouseGround: Boolean(pUser.spouseGround),
      medicalCategory: ((isCommunity ? user.medicalCategory : pUser.medicalCategory) || 'B1') as any,
      educationalQualifications: pUser.educationalQualifications || [],
      initialAppointment: {
        gradePay: pUser.initialAppointment?.gradePay || req.gradePay,
        post: pUser.initialAppointment?.post || req.post,
        department: normalizeDepartment(req.department),
        recruitmentType: (pUser.recruitmentType || 'Direct Recruitment (RRB/RRC)') as any,
      },
      currentStatus: {
        gradePay: req.gradePay,
        post: req.post,
        isPromoted: Boolean(req.currentStatus?.isPromoted),
      },
      probationCompleted: req.probationCompleted ?? true,
      hasQuarters: Boolean(pUser.hasQuarters),
      hasPendingVigilanceOrDAR: Boolean(pUser.hasPendingVigilanceOrDAR),
    };

    return RailwayRuleEngine.evaluateMatch(uA, uB);
  };

  const handleConnect = async (req: any, reversionAccepted = false) => {
    if (!user) {
      onRequireAuth?.('register', 'Sign in or register free to connect with verified railway employees.');
      return;
    }
    const hrmsId = req.userId?.hrmsId;
    if (!hrmsId) return;
    const { ok, data } = await apiFetch('/api/connections', {
      method: 'POST',
      body: JSON.stringify({
        targetHrmsId: hrmsId,
        matchType: 'direct',
        reversionAccepted,
        message: `Found your profile on Search (${req.zone}, ${req.department}, GP ${req.gradePay}).`,
      }),
    });
    const msg = ok ? `Connection request sent to ${req.userId?.name}!` : data?.message || 'Failed to connect.';
    setFeedback(msg);
    if (ok) {
      toast.success(msg);
      setSelectedMatch(null);
    } else {
      toast.error(msg);
    }
    setTimeout(() => setFeedback(''), 3500);
  };

  const handleCopyLink = (rawId: string) => {
    const url = `${window.location.origin}/listing/${rawId}`;
    navigator.clipboard.writeText(url).catch(() => {});
    toast.success('Direct share link copied!');
  };

  const handleSharePoster = async (item: TransferCardData) => {
    try {
      const res = await downloadOrShareTransferPoster(item, 'share');
      toast.success(res === 'shared' ? 'Transfer poster shared!' : 'Poster PNG downloaded!');
    } catch {
      toast.error('Could not generate poster PNG.');
    }
  };

  const handleReportPost = async (rawId: string) => {
    if (!user) {
      onRequireAuth?.('login', 'Sign in to report outdated or incorrect listings.');
      return;
    }
    const { ok, data } = await apiFetch(`/api/community/posts/${rawId}/report`, { method: 'POST' });
    if (ok) toast.success(data?.message || 'Reported to admin for review.');
    else toast.error(data?.message || 'Could not report listing right now.');
  };

  const combinedCount =
    sourceMode === 'registered' ? totalReg : sourceMode === 'community' ? totalComm : totalReg + totalComm;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Transfer Directory</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1 tabular-nums">
            {combinedCount.toLocaleString()} active mutual transfer listings across all 18 zones.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={applyMatchMyRoute}
            disabled={!transferRequest}
            className="btn-shimmer px-3.5 py-2 bg-[#0F4C4C] hover:bg-[#0A3939] text-[#FAF6EF] rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Sparkles size={13} /> Match My Route
          </button>
          <button
            onClick={resetFilters}
            className="glass-chip px-3 py-2 rounded-xl text-xs font-semibold text-[#3B3530] dark:text-slate-300 flex items-center gap-1 hover:bg-white/90 cursor-pointer"
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {([
          ['all', `All Listings (${totalReg + totalComm})`],
          ['registered', `Verified Profiles (${totalReg})`],
          ['community', `National Directory (${totalComm})`],
        ] as const).map(([m, label]) => (
          <button
            key={m}
            onClick={() => setSourceMode(m)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer tabular-nums ${
              sourceMode === m
                ? 'bg-[#0F4C4C] dark:bg-teal-600 text-[#FAF6EF] shadow-sm'
                : 'glass-chip text-[#3B3530] dark:text-slate-300 hover:border-[#0F4C4C]/40'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3 bg-[#E7F1EE] border border-[#0F4C4C]/20 text-[#0F4C4C] rounded-xl text-sm font-semibold">
          {feedback}
        </div>
      )}

      <div className="glass-layer-1 p-5 rounded-2xl space-y-4">
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3.5 top-3 text-[#6E655E]" size={18} />
            <input
              type="text"
              value={filters.station}
              onChange={(e) => setFilters((f) => ({ ...f, station: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch(1)}
              placeholder="Station code, division, post, or name (e.g. NDLS, Jaipur, ALP)..."
              className="w-full pl-10 pr-4 py-2.5 bg-white/80 dark:bg-black/30 border border-[#D8CBB8] dark:border-white/15 rounded-xl focus:ring-2 focus:ring-[#0F4C4C]/30 focus:border-[#0F4C4C] outline-none text-sm"
            />
          </div>
          <button
            onClick={() => handleSearch(1)}
            className="btn-shimmer bg-[#0F4C4C] hover:bg-[#0A3939] dark:bg-teal-600 text-[#FAF6EF] px-5 py-2.5 rounded-xl font-semibold flex items-center gap-2 text-sm cursor-pointer"
          >
            <Filter size={16} /> Search
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={filters.zone}
            onChange={(e) => setFilters((f) => ({ ...f, zone: e.target.value, division: '' }))}
            className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none"
          >
            <option value="">Any Current Zone</option>
            {RAILWAY_ZONES.map((z) => (
              <option key={z.code} value={z.name}>
                {z.name} ({z.code})
              </option>
            ))}
          </select>
          <select
            value={filters.division}
            disabled={!filters.zone}
            onChange={(e) => setFilters((f) => ({ ...f, division: e.target.value }))}
            className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none disabled:opacity-50"
          >
            <option value="">{filters.zone ? 'All Current Divisions' : 'Current Division (Select Zone)'}</option>
            {divisions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={filters.wantedZone}
            onChange={(e) => setFilters((f) => ({ ...f, wantedZone: e.target.value, wantedDivision: '' }))}
            className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none"
          >
            <option value="">Any Wanted Zone</option>
            {RAILWAY_ZONES.map((z) => (
              <option key={z.code} value={z.name}>
                {z.name} ({z.code})
              </option>
            ))}
          </select>
          <select
            value={filters.wantedDivision}
            disabled={!filters.wantedZone}
            onChange={(e) => setFilters((f) => ({ ...f, wantedDivision: e.target.value }))}
            className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none disabled:opacity-50"
          >
            <option value="">{filters.wantedZone ? 'All Wanted Divisions' : 'Wanted Division (Select Zone)'}</option>
            {wantedDivisions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={filters.department}
            onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))}
            className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none"
          >
            <option value="">All Departments</option>
            {RAILWAY_DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={filters.gradePay}
            onChange={(e) => setFilters((f) => ({ ...f, gradePay: e.target.value }))}
            className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none"
          >
            <option value="">All Pay Levels</option>
            {PAY_LEVELS.map((p) => (
              <option key={p.gradePay} value={p.gradePay}>
                {p.label}
              </option>
            ))}
          </select>
          <select
            value={filters.category}
            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
            className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none"
          >
            <option value="">All Categories</option>
            {SOCIAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-[#0A2E2E] dark:text-teal-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filters.includeNearby}
              onChange={(e) => setFilters((f) => ({ ...f, includeNearby: e.target.checked }))}
              className="accent-[#0D6B5E]"
            />
            Include Nearby Divisions
          </label>
        </div>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="text-center p-12 text-slate-500">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Searching directory...
          </div>
        ) : registeredItems.length === 0 && communityItems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl py-16 text-center text-slate-400">
            <Search size={42} className="mx-auto mb-3 opacity-40" />
            <p className="font-bold text-slate-600 dark:text-slate-300">No matching candidates found</p>
            <p className="text-xs mt-1">Adjust your filters or try our natural-language Smart Search for nearby divisions.</p>
            {onNavigate && (
              <button
                onClick={() => onNavigate('explore')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 cursor-pointer"
              >
                <Sparkles size={14} /> Try Smart Search
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {registeredItems.map((req: any, idx: number) => {
              const ev = evaluateCandidate(req, false);
              const isSelf = req.userId?.hrmsId === user?.hrmsId;
              return (
                <TransferCard
                  key={`reg-${req._id}`}
                  index={idx}
                  item={{
                    id: String(req._id),
                    listingType: 'hrms',
                    badgeLabel: req.userId?.isVerified ? 'Verified' : 'Active',
                    name: req.userId?.name || 'Railway Employee',
                    hrmsId: req.userId?.hrmsId,
                    zone: req.zone,
                    division: req.division,
                    station: req.station,
                    department: req.department,
                    post: req.post,
                    gradePay: String(req.gradePay),
                    category: req.category,
                    wantedZones: req.wantedZones || [],
                    wantedDivisions: req.wantedDivisions || [],
                    isVerified: Boolean(req.userId?.isVerified),
                    updatedAt: req.updatedAt,
                  }}
                  isLoggedIn={Boolean(user)}
                  compatibilityScore={ev?.compatibilityScore}
                  compatibilityEligible={ev?.isEligible}
                  requiresReversion={ev?.requiresReversion}
                  onViewRules={() => setSelectedMatch({ req, evaluation: ev })}
                  onUnlock={() => onRequireAuth?.('register', 'Sign in or register free to connect with verified railway employees.')}
                  onConnect={!isSelf ? () => handleConnect(req, Boolean(ev?.requiresReversion)) : undefined}
                  onDraftAnnexure={onDraftAnnexure}
                  onCopyLink={() => handleCopyLink(String(req._id))}
                  onSharePoster={handleSharePoster}
                />
              );
            })}

            {communityItems.map((post: any, idx: number) => {
              const ev = evaluateCandidate(post, true);
              return (
                <TransferCard
                  key={`comm-${post._id}`}
                  index={registeredItems.length + idx}
                  item={{
                    id: String(post._id),
                    listingType: 'pool',
                    badgeLabel: 'Active',
                    name: post.senderName || 'Railway Employee',
                    zone: post.zone,
                    division: post.division,
                    station: post.station,
                    department: post.department,
                    post: post.post,
                    gradePay: String(post.gradePay),
                    category: post.category,
                    wantedZones: post.wantedZones || [],
                    wantedDivisions: post.wantedDivisions || [],
                    contactMobile: post.contactMobile,
                    phoneLocked: post.phoneLocked,
                    isVerified: false,
                    updatedAt: post.postedAt || post.createdAt,
                  }}
                  isLoggedIn={Boolean(user)}
                  compatibilityScore={ev?.compatibilityScore}
                  compatibilityEligible={ev?.isEligible}
                  requiresReversion={ev?.requiresReversion}
                  onUnlock={() =>
                    onRequireAuth?.('register', 'Sign in or register free to view contact details for transfer listings.')
                  }
                  onDraftAnnexure={onDraftAnnexure}
                  onCopyLink={() => handleCopyLink(String(post._id))}
                  onSharePoster={handleSharePoster}
                  onReport={() => handleReportPost(String(post._id))}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {(page > 1 || hasMore) && (
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            disabled={page <= 1}
            onClick={() => handleSearch(page - 1)}
            className="flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 bg-white dark:bg-slate-900 text-sm font-bold disabled:opacity-40"
          >
            <ChevronLeft size={16} /> Prev
          </button>
          <span className="text-xs font-bold text-slate-500">Page {page}</span>
          <button
            disabled={!hasMore}
            onClick={() => handleSearch(page + 1)}
            className="flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 bg-white dark:bg-slate-900 text-sm font-bold disabled:opacity-40"
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}

      {selectedMatch && (
        <EligibilityBreakdownModal
          match={selectedMatch.req}
          evaluation={selectedMatch.evaluation}
          onClose={() => setSelectedMatch(null)}
          onConnect={(acceptRev) => handleConnect(selectedMatch.req, acceptRev)}
        />
      )}
    </div>
  );
}
