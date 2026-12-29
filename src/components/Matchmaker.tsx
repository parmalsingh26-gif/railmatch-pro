import React, { useEffect, useState, useCallback } from 'react';
import {
  Network,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  MessageSquare,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Layers,
  Send,
  Phone,
  Lock,
  Map as MapIcon,
  MessageCircle,
  Copy,
  FileCheck2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { MatchCycle } from '../types';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';
import { buildWhatsAppTransferUrl, cleanIndianMobile, copyTextWithToast } from '../lib/contactActions';
import type { TransferCardData } from './TransferCard';
import EligibilityBreakdownModal from './EligibilityBreakdownModal';
import { ChainConnectionMap } from './ui/ChainConnectionMap';
import { RailwayRuleEngine, type MasterProfile } from '../railwayRuleEngine';
import { normalizeDepartment } from '../data/railwayMasterData';

export default function Matchmaker({
  onNavigate,
  onRequireAuth,
  onDraftAnnexure,
}: {
  onNavigate?: (tab: string) => void;
  onRequireAuth?: (mode: 'login' | 'register', reason?: string) => void;
  onDraftAnnexure?: (item: TransferCardData) => void;
}) {
  const { user, transferRequest } = useUser();
  const [tab, setTab] = useState<'chains' | 'group'>('chains');
  const [matches, setMatches] = useState<MatchCycle[]>([]);
  const [groupPosts, setGroupPosts] = useState<any[]>([]);
  const [groupMatchesCount, setGroupMatchesCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingGroup, setLoadingGroup] = useState(false);
  const [error, setError] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [connectedIds, setConnectedIds] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<'all' | '2-way' | '3-way' | '4-way'>('all');
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [includeNearby, setIncludeNearby] = useState(false);
  const [includePool, setIncludePool] = useState(true);
  const [feedback, setFeedback] = useState<string>('');
  const [selectedRuleMatch, setSelectedRuleMatch] = useState<any>(null);

  const fetchMatches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (typeFilter !== 'all') params.set('type', typeFilter);
      if (onlyEligible) params.set('onlyEligible', 'true');
      if (includeNearby) params.set('includeNearby', 'true');
      params.set('includePool', includePool ? 'true' : 'false');
      const { ok, data } = await apiFetch(`/api/matches?${params.toString()}`);
      if (ok && Array.isArray(data?.matches)) {
        setMatches(data.matches);
        setGroupMatchesCount(Number(data.groupMatchesCount) || 0);
      } else {
        setMatches([]);
        if (!ok) setError(data?.message || 'Unable to load matches.');
      }
    } finally {
      setLoading(false);
    }
  }, [typeFilter, onlyEligible, includeNearby, includePool]);

  const fetchGroupMatches = useCallback(async () => {
    setLoadingGroup(true);
    try {
      const qs = new URLSearchParams({ matchMyProfile: 'true', limit: '25' });
      if (includeNearby) qs.set('includeNearby', 'true');
      const { ok, data } = await apiFetch(`/api/community/posts?${qs.toString()}`);
      if (ok && Array.isArray(data?.items)) {
        setGroupPosts(data.items);
        setGroupMatchesCount(Number(data.total) || data.items.length);
      }
    } finally {
      setLoadingGroup(false);
    }
  }, [includeNearby]);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  useEffect(() => {
    if (tab === 'group') fetchGroupMatches();
  }, [tab, fetchGroupMatches]);

  const handleBookmark = async (match: MatchCycle) => {
    if (!user) return;
    const { ok, data } = await apiFetch('/api/saved-matches', {
      method: 'POST',
      body: JSON.stringify({ matchData: match }),
    });
    if (ok) {
      setSavedIds((prev) => [...prev, match.id]);
      setFeedback('Match saved to bookmarks.');
    } else {
      setFeedback(data?.message || 'Could not save match.');
    }
    setTimeout(() => setFeedback(''), 3000);
  };

  const handleConnectCycle = async (match: MatchCycle) => {
    if (!user) return;
    const allPartners = match.cycle.filter((e) => e.hrmsId !== user.hrmsId);
    const hrmsPartners = allPartners.filter((e) => e.listingType !== 'pool');
    const poolPartners = allPartners.filter((e) => e.listingType === 'pool');

    if (hrmsPartners.length === 0) {
      const msg =
        poolPartners.length > 0
          ? 'This cycle uses directory listings — please contact partner(s) directly using the Call / WhatsApp buttons on each card!'
          : 'No HRMS partners to connect in this cycle.';
      setFeedback(msg);
      toast.info(msg);
      setTimeout(() => setFeedback(''), 5000);
      return;
    }

    let sent = 0;
    let lastMsg = '';
    for (const partner of hrmsPartners) {
      const { ok, data } = await apiFetch('/api/connections', {
        method: 'POST',
        body: JSON.stringify({
          targetHrmsId: partner.hrmsId,
          matchType: match.type,
          matchId: match.id,
          reversionAccepted: Boolean(match.requiresReversion),
          message: `Interested in ${match.type} mutual transfer cycle (${match.matchScore}% compatibility).`,
        }),
      });
      if (ok) sent++;
      else lastMsg = data?.message || '';
    }

    if (sent > 0) {
      setConnectedIds((prev) => [...prev, match.id]);
      const poolNote =
        poolPartners.length > 0
          ? ` Also call/WhatsApp the ${poolPartners.length} directory partner(s) directly on their card.`
          : ' Check Messages & Requests.';
      const msg =
        hrmsPartners.length === 1
          ? `Connection request sent to ${hrmsPartners[0].name}!${poolNote}`
          : `Sent ${sent} of ${hrmsPartners.length} HRMS connection request(s)!${poolNote}`;
      setFeedback(msg);
      toast.success(msg);
    } else {
      const errMsg = lastMsg || 'Could not send connection request.';
      setFeedback(errMsg);
      toast.error(errMsg);
    }
    setTimeout(() => setFeedback(''), 4500);
  };

  const openRulesForMatch = (match: MatchCycle) => {
    if (!user || !transferRequest) return;
    const partner = match.cycle.find((e) => e.hrmsId !== user.hrmsId) || match.cycle[0];
    if (!partner) return;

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

    const uB: MasterProfile = {
      id: partner.id,
      hrmsId: partner.hrmsId,
      name: partner.name,
      category: (partner.category || 'UR') as any,
      isPwBD: false,
      medicalCategory: (partner.medicalCategory || 'B1') as any,
      educationalQualifications: [],
      initialAppointment: {
        gradePay: partner.gradePay,
        post: partner.post || 'Unspecified',
        department: normalizeDepartment(partner.department),
        recruitmentType: (partner.recruitmentType || 'Direct Recruitment (RRB/RRC)') as any,
      },
      currentStatus: {
        gradePay: partner.gradePay,
        post: partner.post || 'Unspecified',
        isPromoted: false,
      },
      probationCompleted: true,
    };

    const evaluation = RailwayRuleEngine.evaluateMatch(uA, uB);
    setSelectedRuleMatch({
      match,
      req: { ...partner, userId: { name: partner.name, hrmsId: partner.hrmsId, isVerified: partner.isVerified } },
      evaluation,
    });
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto my-8 glass-layer-1 rounded-3xl p-8 sm:p-12 text-center space-y-6">
        <div className="w-14 h-14 rounded-2xl bg-[#0F4C4C] dark:bg-teal-600 text-[#FAF6EF] flex items-center justify-center mx-auto shadow-lg">
          <Network size={28} />
        </div>
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E7F1EE] dark:bg-teal-950/60 text-[#0F4C4C] dark:text-teal-300 text-[11px] font-bold uppercase tracking-wider">
            <Lock size={11} /> Direct &amp; Multi-Way Matching
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F4C4C] dark:text-[#F5F1EA]">
            Find 2-Way, 3-Way &amp; 4-Way Mutual Transfer Cycles
          </h2>
          <p className="text-sm text-[#6E655E] dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            Register with your current Zone, Division, Department, and Pay Level to automatically discover eligible direct and chain mutual transfer matches under IREM Vol-I Para 226.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            onClick={() => onRequireAuth?.('register', 'Create your free profile to unlock 2-way, 3-way & 4-way transfer matching.')}
            className="btn-shimmer px-7 py-3 rounded-xl bg-[#0F4C4C] hover:bg-[#0A3939] text-[#FAF6EF] font-semibold text-sm shadow-lg cursor-pointer"
          >
            Create Account
          </button>
          <button
            onClick={() => onRequireAuth?.('login')}
            className="glass-chip px-6 py-3 rounded-xl font-semibold text-sm text-[#1F1D1B] dark:text-slate-200 cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Mutual Matches</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            IREM Para 226 validated 2-way, 3-way, and 4-way transfer cycles alongside matching directory requests.
          </p>
        </div>
        <button
          onClick={tab === 'chains' ? fetchMatches : fetchGroupMatches}
          disabled={loading || loadingGroup}
          className="flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl text-sm font-bold hover:opacity-90 transition-opacity"
        >
          <RefreshCw size={15} className={loading || loadingGroup ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap gap-2 glass-layer-1 p-2 rounded-2xl">
        <button
          onClick={() => setTab('chains')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            tab === 'chains' ? 'bg-[#0F4C4C] text-[#FAF6EF] shadow-sm' : 'text-[#6E655E] dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/5'
          }`}
        >
          <Network size={15} /> Direct &amp; Chain Cycles ({matches.length})
        </button>
        <button
          onClick={() => setTab('group')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            tab === 'group' ? 'bg-[#0F4C4C] text-[#FAF6EF] shadow-sm' : 'text-[#6E655E] dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/5'
          }`}
        >
          <Layers size={15} /> Directory Matches ({groupMatchesCount})
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/70 dark:bg-slate-800 border border-[#0A2E2E]/10 dark:border-slate-700 text-xs font-bold text-[#0A2E2E] dark:text-teal-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePool}
              onChange={(e) => setIncludePool(e.target.checked)}
              className="accent-[#0D6B5E]"
            />
            Include Directory Pool in Chains
          </label>
          <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/70 dark:bg-slate-800 border border-[#0A2E2E]/10 dark:border-slate-700 text-xs font-bold text-[#0A2E2E] dark:text-teal-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeNearby}
              onChange={(e) => setIncludeNearby(e.target.checked)}
              className="accent-[#0D6B5E]"
            />
            Include Nearby Divisions
          </label>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm font-semibold">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm font-semibold">
          {error}
        </div>
      )}

      {tab === 'chains' ? (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
            {(['all', '2-way', '3-way', '4-way'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  typeFilter === t
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {t === 'all' ? 'All Cycles' : t === '2-way' ? 'Direct (2-way)' : `${t.toUpperCase()} Chain`}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer px-2">
              <input type="checkbox" checked={onlyEligible} onChange={(e) => setOnlyEligible(e.target.checked)} />
              Only IREM-Eligible
            </label>
          </div>

          {loading ? (
            <div className="p-16 text-center text-slate-500">
              <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              Computing rule-validated transfer cycles...
            </div>
          ) : matches.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 text-center py-20 px-6 text-slate-400">
              <Network size={56} className="mx-auto mb-4 opacity-30" />
              <p className="font-bold text-lg text-slate-600 dark:text-slate-300">No matching cycles found yet</p>
              <p className="text-sm mt-1 max-w-md mx-auto">
                Check Directory Matches ({groupMatchesCount}), expand your wanted zones, or browse all active listings.
              </p>
              <div className="flex flex-wrap justify-center gap-3 mt-5">
                {groupMatchesCount > 0 && (
                  <button
                    onClick={() => setTab('group')}
                    className="px-5 py-2.5 bg-[#0A1628] text-white rounded-xl font-semibold text-sm hover:bg-[#162B4D] cursor-pointer"
                  >
                    View {groupMatchesCount} Directory Matches
                  </button>
                )}
                {onNavigate && (
                  <button
                    onClick={() => onNavigate('search')}
                    className="px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700"
                  >
                    Browse All Candidates
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {matches.map((match, idx) => (
                <MatchCard
                  key={match.id}
                  match={match}
                  currentUserHrmsId={user.hrmsId}
                  viewerInfo={{
                    name: user.name,
                    division: transferRequest?.division,
                    zone: transferRequest?.zone,
                    post: transferRequest?.post,
                    gradePay: transferRequest?.gradePay,
                  }}
                  defaultShowMap={idx === 0}
                  isSaved={savedIds.includes(match.id)}
                  isConnected={connectedIds.includes(match.id)}
                  onBookmark={handleBookmark}
                  onConnect={handleConnectCycle}
                  onViewRules={openRulesForMatch}
                  onDraftAnnexure={onDraftAnnexure}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {loadingGroup ? (
            <div className="p-16 text-center text-slate-500">
              <div className="w-8 h-8 border-2 border-slate-300 border-t-[#0A1628] rounded-full animate-spin mx-auto mb-3" />
              Checking directory for your route…
            </div>
          ) : groupPosts.length === 0 ? (
            <div className="bg-white dark:bg-[#111722] rounded-3xl border border-slate-200 dark:border-slate-800 text-center py-16 px-6 space-y-3">
              <Layers size={44} className="mx-auto text-slate-300" />
              <p className="font-bold text-slate-800 dark:text-slate-200">No direct route matches yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Use Explore to view nearby divisions and corridors around your preferred location.
              </p>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('explore')}
                  className="px-5 py-2.5 bg-[#0A1628] text-white rounded-xl font-semibold text-xs hover:bg-[#162B4D] cursor-pointer"
                >
                  Open Explore
                </button>
              )}
            </div>
          ) : (
            groupPosts.map((post) => {
              const mobile = !post.phoneLocked ? cleanIndianMobile(post.contactMobile) : null;
              const waUrl = mobile
                ? buildWhatsAppTransferUrl(
                    {
                      name: post.senderName,
                      division: post.division,
                      zone: post.zone,
                      post: post.post,
                      gradePay: post.gradePay,
                      contactMobile: mobile,
                      wantedDivisions: post.wantedDivisions,
                      wantedZones: post.wantedZones,
                    },
                    {
                      name: user.name,
                      division: transferRequest?.division,
                      zone: transferRequest?.zone,
                      post: transferRequest?.post,
                      gradePay: transferRequest?.gradePay,
                    }
                  )
                : null;
              const postCardData: TransferCardData = {
                id: String(post._id),
                listingType: 'pool',
                badgeLabel: 'Active',
                name: post.senderName || 'Railway Employee',
                zone: post.zone,
                division: post.division,
                station: post.station || 'Unspecified',
                department: post.department,
                post: post.post || 'Unspecified',
                gradePay: String(post.gradePay),
                category: post.category || 'UR',
                wantedZones: post.wantedZones || [],
                wantedDivisions: post.wantedDivisions || [],
                contactMobile: mobile || undefined,
              };
              return (
                <div
                  key={post._id}
                  className="bg-white dark:bg-[#111722] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rail-card"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white">{post.senderName}</span>
                      {post.matchReason && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            post.matchTier === 'exact-swap'
                              ? 'bg-[#E4F2ED] text-[#0A2E2E] border border-[#0D6B5E]/25 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : post.matchTier === 'nearby'
                                ? 'bg-[#FAEBE2] text-[#9A3F16] border border-[#C85A26]/20 dark:bg-amber-950/40 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {post.matchReason}
                        </span>
                      )}
                      {typeof post.matchScore === 'number' && (
                        <span className="font-mono text-[10px] font-bold text-[#0D6B5E] dark:text-teal-300">
                          {post.matchScore}%
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {post.zone} ({post.division}) → {(post.wantedZones || []).join(', ')} • {post.department} • GP ₹{post.gradePay} • {post.category}
                    </div>
                    {post.categoryWarning && (
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 mt-1 flex items-center gap-1">
                        <AlertTriangle size={12} /> {post.categoryWarning}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onDraftAnnexure && (
                      <button
                        type="button"
                        onClick={() => onDraftAnnexure(postCardData)}
                        className="px-2.5 py-2 rounded-xl border border-orange-200 dark:border-orange-800 text-[#C85A26] hover:bg-orange-50 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Draft Joint Annexure-A PDF"
                      >
                        <FileCheck2 size={13} /> PDF
                      </button>
                    )}
                    {mobile ? (
                      <>
                        <a
                          href={`tel:+91${mobile}`}
                          className="px-3.5 py-2 bg-[#0D6B5E] hover:bg-[#0A574D] text-white rounded-xl font-bold text-xs font-mono flex items-center gap-1.5"
                        >
                          <Phone size={13} /> {mobile}
                        </a>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1"
                          >
                            <MessageCircle size={13} /> WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => copyTextWithToast(mobile, 'Mobile number')}
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                          title="Copy mobile number"
                        >
                          <Copy size={13} />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-slate-400">
                        <Send size={12} className="inline mr-1" /> Contact N/A
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {selectedRuleMatch && (
        <EligibilityBreakdownModal
          match={selectedRuleMatch.req}
          evaluation={selectedRuleMatch.evaluation}
          onClose={() => setSelectedRuleMatch(null)}
          onConnect={() => {
            handleConnectCycle(selectedRuleMatch.match);
            setSelectedRuleMatch(null);
          }}
        />
      )}
    </div>
  );
}

const MatchCard: React.FC<{
  match: MatchCycle;
  currentUserHrmsId: string;
  viewerInfo: { name?: string; division?: string; zone?: string; post?: string; gradePay?: string };
  defaultShowMap?: boolean;
  isSaved: boolean;
  isConnected: boolean;
  onBookmark: (m: MatchCycle) => void;
  onConnect: (m: MatchCycle) => void;
  onViewRules: (m: MatchCycle) => void;
  onDraftAnnexure?: (item: TransferCardData) => void;
}> = ({ match, currentUserHrmsId, viewerInfo, defaultShowMap = false, isSaved, isConnected, onBookmark, onConnect, onViewRules, onDraftAnnexure }) => {
  const [showMap, setShowMap] = useState(defaultShowMap);
  const is3Way = match.type === '3-way';
  const is4Way = match.type === '4-way';
  const hrmsPartnersCount = match.cycle.filter((e) => e.hrmsId !== currentUserHrmsId && e.listingType !== 'pool').length;

  return (
    <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-lg transition-all relative overflow-hidden">
      <div
        className={`absolute top-0 right-0 px-4 py-1.5 rounded-bl-2xl font-bold text-[11px] uppercase tracking-wider ${
          is4Way
            ? 'bg-amber-600 text-white'
            : is3Way
              ? 'bg-blue-600 text-white'
              : 'bg-[#0A1628] text-white'
        }`}
      >
        {is4Way ? '4-Way Cycle' : is3Way ? '3-Way Cycle' : 'Direct Match'}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-5 mt-2">
        <div
          className={`font-bold px-3 py-1 rounded-full text-xs flex items-center gap-1 border ${
            match.isEligible === false || match.matchScore < 60
              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300'
              : match.matchScore >= 85
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300'
          }`}
        >
          <CheckCircle2 size={14} /> {match.matchScore}% Match Score
        </div>
        {match.locationMatchType && (
          <div
            className={`font-bold px-3 py-1 rounded-full text-xs flex items-center gap-1 ${
              match.locationMatchType === 'exact'
                ? 'bg-[#E4F2ED] text-[#0A2E2E] border border-[#0D6B5E]/25 dark:bg-emerald-950/60 dark:text-emerald-300'
                : match.locationMatchType === 'nearby'
                  ? 'bg-[#FAEBE2] text-[#9A3F16] border border-[#C85A26]/25 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {match.locationMatchType === 'exact'
              ? 'Exact Division Swap'
              : match.locationMatchType === 'nearby'
                ? 'Nearby Division'
                : 'Same Zone'}
          </div>
        )}
        {match.isEligible === false && (
          <div className="bg-rose-100 text-rose-700 font-bold px-3 py-1 rounded-full text-xs flex items-center gap-1">
            <ShieldAlert size={14} /> Has Rule Block
          </div>
        )}
        {match.requiresReversion && (
          <div className="bg-amber-100 text-amber-800 font-bold px-3 py-1 rounded-full text-xs flex items-center gap-1">
            <AlertTriangle size={14} /> Reversion Consent Required
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4">
        {match.cycle.map((emp, idx) => {
          const isSelf = emp.hrmsId === currentUserHrmsId;
          const isPool = emp.listingType === 'pool';
          const mob = !isSelf ? cleanIndianMobile(emp.contactMobile) : null;
          const waUrl = mob
            ? buildWhatsAppTransferUrl(
                {
                  name: emp.name,
                  division: emp.division,
                  zone: emp.zone,
                  post: emp.post,
                  gradePay: emp.gradePay,
                  contactMobile: mob,
                  wantedDivisions: emp.wantedDivisions,
                  wantedZones: emp.wantedZones,
                },
                viewerInfo
              )
            : null;
          const nodeCardData: TransferCardData = {
            id: String(emp.id).replace(/^(pool|reg)-/, ''),
            listingType: isPool ? 'pool' : 'hrms',
            badgeLabel: emp.isVerified ? 'Verified' : 'Active',
            name: emp.name,
            hrmsId: emp.hrmsId,
            zone: emp.zone,
            division: emp.division,
            station: emp.station || 'Unspecified',
            department: emp.department,
            post: emp.post || 'Unspecified',
            gradePay: String(emp.gradePay),
            category: emp.category || 'UR',
            wantedZones: emp.wantedZones || [],
            wantedDivisions: emp.wantedDivisions || [],
            contactMobile: mob || undefined,
          };
          return (
            <div key={emp.id} className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-black text-slate-700 dark:text-slate-200 shrink-0">
                {idx + 1}
              </div>
              <div className="flex-1 w-full bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-700 flex flex-col md:flex-row justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5 flex-wrap">
                    <span className="truncate">{emp.name}</span>
                    {emp.isVerified && <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />}
                    {isSelf ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0A2E2E] text-white">You</span>
                    ) : isPool ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Directory Listing
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Verified HRMS
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span className="text-slate-800 dark:text-slate-200">{emp.hrmsId}</span> • {emp.post && emp.post !== 'Unspecified' ? `${emp.post} • ` : ''}{emp.department} • GP ₹{emp.gradePay} • {emp.category}
                  </div>
                  {!isSelf && (mob || onDraftAnnexure) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {mob && (
                        <>
                          <a
                            href={`tel:+91${mob}`}
                            className="px-2.5 py-1 rounded-lg bg-[#0D6B5E] hover:bg-[#0A574D] text-white text-[11px] font-bold font-mono inline-flex items-center gap-1"
                          >
                            <Phone size={11} /> {mob}
                          </a>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <MessageCircle size={11} /> WhatsApp
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => copyTextWithToast(mob, 'Mobile number')}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title="Copy mobile number"
                          >
                            <Copy size={11} />
                          </button>
                        </>
                      )}
                      {onDraftAnnexure && (
                        <button
                          type="button"
                          onClick={() => onDraftAnnexure(nodeCardData)}
                          className="px-2.5 py-1 rounded-lg border border-orange-200 dark:border-orange-800 text-[#C85A26] hover:bg-orange-50 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileCheck2 size={11} /> PDF
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs font-medium bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-100 dark:border-slate-700 min-w-0 md:min-w-[260px] self-start md:self-center">
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] uppercase font-black text-slate-400">From</div>
                    <div className="font-bold text-slate-800 dark:text-white truncate">{emp.zone}</div>
                    <div className="text-slate-500 truncate">{emp.division}</div>
                  </div>
                  <ArrowRight className="text-slate-300 shrink-0" size={14} />
                  <div className="flex-1 text-right min-w-0">
                    <div className="text-[10px] uppercase font-black text-blue-500">To</div>
                    <div className="font-bold text-blue-700 dark:text-blue-400 truncate">
                      {match.cycle[(idx + 1) % match.cycle.length].zone}
                    </div>
                    <div className="text-blue-500/70 truncate">
                      {match.cycle[(idx + 1) % match.cycle.length].division}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {match.summary && (
        <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl">
          {match.summary}
        </p>
      )}

      {showMap && (
        <div className="mt-5">
          <ChainConnectionMap
            cycle={match.cycle}
            type={match.type}
            matchScore={match.matchScore}
            legQualities={match.edgeEvaluations?.map((e) =>
              e.isEligible === false
                ? 'low'
                : e.locationTier === 'exact_station' || e.locationTier === 'exact_division'
                  ? 'high'
                  : 'medium'
            )}
          />
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2.5">
        <button
          onClick={() => onConnect(match)}
          disabled={isConnected}
          className={`flex-1 min-w-[160px] py-3 rounded-xl font-bold shadow-sm transition-all flex justify-center items-center gap-2 text-sm cursor-pointer ${
            isConnected ? 'bg-emerald-600 text-white cursor-default' : 'bg-slate-900 dark:bg-blue-600 text-white hover:opacity-90'
          }`}
        >
          <MessageSquare size={16} />{' '}
          {isConnected
            ? 'Requests Sent'
            : hrmsPartnersCount === 0
              ? 'Use Direct Call / WhatsApp Above'
              : hrmsPartnersCount > 1
                ? `Connect HRMS (${hrmsPartnersCount})`
                : 'Request HRMS Connection'}
        </button>
        <button
          type="button"
          onClick={() => setShowMap((s) => !s)}
          className={`px-4 py-3 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
            showMap
              ? 'bg-[#0A2E2E] text-[#FBF8F3] border-[#0A2E2E]'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
          }`}
        >
          <MapIcon size={15} /> {showMap ? 'Hide Map' : 'Connection Map'}
        </button>
        <button
          onClick={() => onViewRules(match)}
          className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
        >
          <ShieldCheck size={15} /> View Rules
        </button>
        <button
          onClick={() => onBookmark(match)}
          disabled={isSaved}
          className={`w-12 flex items-center justify-center rounded-xl border transition-all ${
            isSaved
              ? 'bg-amber-50 border-amber-200 text-amber-500'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:border-amber-300 hover:text-amber-500'
          }`}
          title="Save Match"
        >
          {isSaved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
        </button>
      </div>
    </div>
  );
};
