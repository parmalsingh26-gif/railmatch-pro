import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles, TrendingUp, Zap, Target, RefreshCw, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function AISuggestions({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { ok, data: res } = await apiFetch('/api/analytics/insights');
    if (ok && res) setData(res);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const score = Number(data?.probabilityScore) || 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="rail-dot-grid p-6 sm:p-8 rounded-3xl text-white shadow-xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <Sparkles className="text-amber-400" /> Transfer Insights
          </h1>
          <p className="text-slate-300 text-sm mt-1 max-w-xl">
            Personalized route demand and recommendations based on your department, pay level, and preferred zones.
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="px-5 py-2.5 bg-white text-[#0A1628] rounded-xl font-bold text-sm flex items-center gap-2 self-start cursor-pointer"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center gap-2 mb-5">
              <Target className="text-violet-500" size={22} />
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">Match Probability Estimate</h2>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path strokeDasharray="100, 100" className="text-slate-100 dark:text-slate-800" strokeWidth="3.2" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                  <path strokeDasharray={`${score}, 100`} className="text-violet-500 transition-all duration-700" strokeWidth="3.2" stroke="currentColor" fill="none" strokeLinecap="round" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                </svg>
                <div className="absolute text-3xl font-black text-slate-800 dark:text-white">{score}%</div>
              </div>
              <div className="flex-1 grid grid-cols-3 gap-3 w-full text-center">
                <MiniMetric label="Direct Mutual" value={data?.directMutualCount ?? 0} color="text-emerald-600" />
                <MiniMetric label="Want Your Zone" value={data?.demandForMyZone ?? 0} color="text-blue-600" />
                <MiniMetric label="In Wanted Zones" value={data?.supplyInWantedZones ?? 0} color="text-purple-600" />
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h2 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Zap className="text-amber-500" size={20} /> Recommended Action Plan
            </h2>
            {(data?.recommendations || []).map((rec: string, i: number) => (
              <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200">
                {rec}
              </div>
            ))}
            {onNavigate && (
              <button
                onClick={() => onNavigate('matchmaker')}
                className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold text-sm"
              >
                Open Mutual Matches <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="bg-slate-900 rounded-3xl p-6 text-white shadow-xl space-y-5 h-fit">
          <h3 className="font-bold text-lg flex items-center gap-2">
            <TrendingUp className="text-emerald-400" /> Live Zone Flows
          </h3>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase mb-2">Top Origin Zones</div>
            {(data?.topOrigins || []).length === 0 ? (
              <div className="text-xs text-slate-500">No data yet</div>
            ) : (
              data.topOrigins.map((o: any) => (
                <div key={o.zone} className="flex justify-between text-xs py-1.5 border-b border-white/10">
                  <span className="truncate pr-2">{o.zone}</span>
                  <span className="font-bold text-blue-300">{o.count}</span>
                </div>
              ))
            )}
          </div>
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase mb-2">Top Destination Zones</div>
            {(data?.topDestinations || []).length === 0 ? (
              <div className="text-xs text-slate-500">No data yet</div>
            ) : (
              data.topDestinations.map((d: any) => (
                <div key={d.zone} className="flex justify-between text-xs py-1.5 border-b border-white/10">
                  <span className="truncate pr-2">{d.zone}</span>
                  <span className="font-bold text-emerald-300">{d.count}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniMetric({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700">
      <div className={`text-2xl font-black ${color}`}>{value}</div>
      <div className="text-[10px] font-bold text-slate-500 uppercase mt-0.5">{label}</div>
    </div>
  );
}
