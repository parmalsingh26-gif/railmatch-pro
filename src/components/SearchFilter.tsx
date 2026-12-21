import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Filter,
  MapPin,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import EligibilityBreakdownModal from './EligibilityBreakdownModal';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';
import { RAILWAY_ZONES, RAILWAY_DEPARTMENTS, PAY_LEVELS, SOCIAL_CATEGORIES, normalizeDepartment } from '../data/railwayMasterData';
import { RailwayRuleEngine, type MasterProfile } from '../railwayRuleEngine';

export default function SearchFilter({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const { user, transferRequest } = useUser();
  const [results, setResults] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<any>(null);
  const [feedback, setFeedback] = useState('');
  const [filters, setFilters] = useState({
    zone: '',
    wantedZone: '',
    department: '',
    gradePay: '',
    category: '',
    station: '',
  });

  const handleSearch = useCallback(async (pageNum: number = 1) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filters.zone) qs.set('zone', filters.zone);
      if (filters.wantedZone) qs.set('wantedZone', filters.wantedZone);
      if (filters.department) qs.set('department', filters.department);
      if (filters.gradePay) qs.set('gradePay', filters.gradePay);
      if (filters.category) qs.set('category', filters.category);
      if (filters.station.trim()) qs.set('station', filters.station.trim());
      qs.set('page', String(pageNum));
      qs.set('limit', '15');

      const { ok, data } = await apiFetch(`/api/search?${qs.toString()}`);
      if (ok && data) {
        setResults(Array.isArray(data.items) ? data.items : []);
        setTotal(Number(data.total) || 0);
        setPage(Number(data.page) || pageNum);
        setHasMore(Boolean(data.hasMore));
      }
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    handleSearch(1);
  }, [filters.zone, filters.wantedZone, filters.department, filters.gradePay, filters.category]);

  const evaluateCandidate = (req: any) => {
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

    const pUser = req.userId || {};
    const uB: MasterProfile = {
      id: req._id,
      hrmsId: pUser.hrmsId,
      name: pUser.name,
      category: (req.category || 'UR') as any,
      appointedAgainstCategory: pUser.appointedAgainstCategory || (req.category as any),
      isPwBD: Boolean(pUser.isPwBD),
      spouseGround: Boolean(pUser.spouseGround),
      medicalCategory: (pUser.medicalCategory || 'B1') as any,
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
    setFeedback(ok ? `Connection request sent to ${req.userId?.name}!` : data?.message || 'Failed to connect.');
    if (ok) setSelectedMatch(null);
    setTimeout(() => setFeedback(''), 3500);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">Search Transfer Partners</h2>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
            Filter across all 18 zones, divisions, departments, pay levels & community rosters. ({total.toLocaleString()} found)
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm font-semibold">
          {feedback}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3.5 top-3 text-slate-400" size={18} />
            <input
              type="text"
              value={filters.station}
              onChange={(e) => setFilters((f) => ({ ...f, station: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch(1)}
              placeholder="Station code, division, or post (e.g. NDLS, Jaipur, SM)..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            />
          </div>
          <button
            onClick={() => handleSearch(1)}
            className="bg-slate-900 dark:bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 hover:opacity-90 text-sm"
          >
            <Filter size={16} /> Search
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select value={filters.zone} onChange={(e) => setFilters((f) => ({ ...f, zone: e.target.value }))} className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none">
            <option value="">Any Current Zone</option>
            {RAILWAY_ZONES.map((z) => <option key={z.code} value={z.name}>{z.name} ({z.code})</option>)}
          </select>
          <select value={filters.wantedZone} onChange={(e) => setFilters((f) => ({ ...f, wantedZone: e.target.value }))} className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none">
            <option value="">Any Wanted Zone</option>
            {RAILWAY_ZONES.map((z) => <option key={z.code} value={z.name}>{z.name} ({z.code})</option>)}
          </select>
          <select value={filters.department} onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))} className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none">
            <option value="">All Departments</option>
            {RAILWAY_DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={filters.gradePay} onChange={(e) => setFilters((f) => ({ ...f, gradePay: e.target.value }))} className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none">
            <option value="">All Pay Levels</option>
            {PAY_LEVELS.map((p) => <option key={p.gradePay} value={p.gradePay}>{p.label}</option>)}
          </select>
          <select value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} className="border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 bg-white dark:bg-slate-800 text-xs font-medium outline-none">
            <option value="">All Categories</option>
            {SOCIAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="text-center p-12 text-slate-500">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Searching directory...
          </div>
        ) : results.length > 0 ? (
          results.map((req: any) => {
            const ev = evaluateCandidate(req);
            const isSelf = req.userId?.hrmsId === user?.hrmsId;
            return (
              <div
                key={req._id}
                className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-700 flex items-center justify-center font-black shrink-0">
                    {(req.userId?.name || 'U').substring(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <span className="truncate">{req.userId?.name || 'Employee'}</span>
                      {req.userId?.isVerified && <ShieldCheck size={16} className="text-emerald-500 shrink-0" />}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                      {req.userId?.hrmsId} • {req.department} • {req.post} • GP ₹{req.gradePay} • {req.category}
                    </div>
                  </div>
                </div>

                <div className="flex-1 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-700 grid sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-black flex items-center gap-1 mb-0.5">
                      <MapPin size={11} /> Current Posting
                    </div>
                    <div className="font-bold text-slate-800 dark:text-white">{req.zone}</div>
                    <div className="text-slate-500">{req.division} Div • {req.station}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-blue-500 uppercase font-black flex items-center gap-1 mb-0.5">
                      <Sparkles size={11} /> Wanted Zones
                    </div>
                    <div className="font-bold text-blue-700 dark:text-blue-400 truncate">
                      {(req.wantedZones || []).join(', ') || 'Any'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0 items-stretch lg:items-end">
                  {ev && (
                    <div
                      className={`px-3 py-1 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 ${
                        !ev.isEligible
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : ev.requiresReversion
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {!ev.isEligible ? <ShieldAlert size={13} /> : ev.requiresReversion ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
                      {ev.compatibilityScore}% {ev.isEligible ? (ev.requiresReversion ? 'Reversion' : 'Compatible') : 'Blocked'}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={() => setSelectedMatch({ req, evaluation: ev })}
                      className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs hover:bg-slate-50"
                    >
                      View Rules
                    </button>
                    {!isSelf && (
                      <button
                        onClick={() => handleConnect(req, Boolean(ev?.requiresReversion))}
                        className="px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold text-xs hover:opacity-90"
                      >
                        Connect
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl py-16 text-center text-slate-400">
            <Search size={42} className="mx-auto mb-3 opacity-40" />
            <p className="font-bold text-slate-600 dark:text-slate-300">No matching candidates found</p>
            <p className="text-xs mt-1">Adjust your filters to broaden the search.</p>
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
