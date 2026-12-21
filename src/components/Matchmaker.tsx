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
} from 'lucide-react';
import type { MatchCycle } from '../types';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';

export default function Matchmaker({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const { user } = useUser();
  const [matches, setMatches] = useState<MatchCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [connectedIds, setConnectedIds] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<'all' | '2-way' | '3-way' | '4-way'>('all');
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [feedback, setFeedback] = useState<string>('');

  const fetchMatches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (typeFilter !== 'all') params.set('type', typeFilter);
      if (onlyEligible) params.set('onlyEligible', 'true');
      const { ok, data } = await apiFetch(`/api/matches?${params.toString()}`);
      if (ok && Array.isArray(data?.matches)) {
        setMatches(data.matches);
      } else {
        setMatches([]);
        if (!ok) setError(data?.message || 'Unable to load matches.');
      }
    } catch {
      setError('Network error while computing match cycles.');
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, onlyEligible]);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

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

  const handleConnect = async (match: MatchCycle) => {
    if (!user) return;
    const myIdx = match.cycle.findIndex((e) => e.hrmsId === user.hrmsId);
    const partner = myIdx >= 0 ? match.cycle[(myIdx + 1) % match.cycle.length] : match.cycle[0];
    if (!partner || partner.hrmsId === user.hrmsId) return;

    const { ok, data } = await apiFetch('/api/connections', {
      method: 'POST',
      body: JSON.stringify({
        targetHrmsId: partner.hrmsId,
        matchType: match.type,
        matchId: match.id,
        reversionAccepted: Boolean(match.requiresReversion),
        message: `Interested in ${match.type} mutual transfer (${match.matchScore}% compatibility).`,
      }),
    });
    if (ok) {
      setConnectedIds((prev) => [...prev, match.id]);
      setFeedback(`Connection request sent to ${partner.name}! Check Messages & Requests.`);
    } else {
      setFeedback(data?.message || 'Could not send connection request.');
    }
    setTimeout(() => setFeedback(''), 4000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">AI Chain Matchmaker</h2>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
            Bucketed graph engine discovering rule-checked 2-way, 3-way, and 4-way mutual transfer cycles.
          </p>
        </div>
        <button
          onClick={fetchMatches}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-xl text-sm font-bold hover:opacity-90 transition-opacity"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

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
          <input
            type="checkbox"
            checked={onlyEligible}
            onChange={(e) => setOnlyEligible(e.target.checked)}
          />
          Only IREM-Eligible
        </label>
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
            Try disabling "Only IREM-Eligible", expanding your wanted zones in My Profile, or browsing manually in Search & Filter.
          </p>
          {onNavigate && (
            <button
              onClick={() => onNavigate('search')}
              className="mt-5 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700"
            >
              Browse All Candidates
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {matches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              isSaved={savedIds.includes(match.id)}
              isConnected={connectedIds.includes(match.id)}
              onBookmark={handleBookmark}
              onConnect={handleConnect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const MatchCard: React.FC<{
  match: MatchCycle;
  isSaved: boolean;
  isConnected: boolean;
  onBookmark: (m: MatchCycle) => void;
  onConnect: (m: MatchCycle) => void;
}> = ({ match, isSaved, isConnected, onBookmark, onConnect }) => {
  const is3Way = match.type === '3-way';
  const is4Way = match.type === '4-way';

  return (
    <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-lg transition-all relative overflow-hidden">
      <div
        className={`absolute top-0 right-0 px-4 py-1.5 rounded-bl-2xl font-bold text-xs shadow-sm ${
          is4Way
            ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white'
            : is3Way
              ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white'
              : 'bg-gradient-to-r from-blue-500 to-teal-500 text-white'
        }`}
      >
        {is4Way ? '4-Way Cycle' : is3Way ? '3-Way Cycle' : 'Direct Match'}
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-5 mt-2">
        <div className="bg-emerald-100 text-emerald-800 font-bold px-3 py-1 rounded-full text-xs flex items-center gap-1">
          <CheckCircle2 size={14} /> {match.matchScore}% Match Score
        </div>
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
        {match.cycle.map((emp, idx) => (
          <div key={emp.id} className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-black text-slate-700 dark:text-slate-200 shrink-0">
              {idx + 1}
            </div>
            <div className="flex-1 w-full bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-700 flex flex-col md:flex-row justify-between gap-3">
              <div className="min-w-0">
                <div className="font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                  <span className="truncate">{emp.name}</span>
                  {emp.isVerified && <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />}
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">
                  <span className="text-slate-800 dark:text-slate-200">{emp.hrmsId}</span> • {emp.department} • GP ₹{emp.gradePay} • {emp.category}
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs font-medium bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-100 dark:border-slate-700 min-w-0 md:min-w-[260px]">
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
        ))}
      </div>

      {match.summary && (
        <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl">
          {match.summary}
        </p>
      )}

      <div className="mt-6 flex gap-3">
        <button
          onClick={() => onConnect(match)}
          disabled={isConnected}
          className={`flex-1 py-3 rounded-xl font-bold shadow-sm transition-all flex justify-center items-center gap-2 text-sm ${
            isConnected
              ? 'bg-emerald-600 text-white cursor-default'
              : 'bg-slate-900 dark:bg-blue-600 text-white hover:opacity-90'
          }`}
        >
          <MessageSquare size={16} /> {isConnected ? 'Request Sent' : 'Request Connection'}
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
