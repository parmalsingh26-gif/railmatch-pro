import React, { useState, useEffect } from 'react';
import { BarChart3 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ZoneStat {
  zone: string;
  code: string;
  hq: string;
  demand: number;
  supply: number;
}

export default function ZoneDemandHeatmap() {
  const [zones, setZones] = useState<ZoneStat[]>([]);
  const [totalActive, setTotalActive] = useState(0);
  const [source, setSource] = useState('loading');
  const [view, setView] = useState<'both' | 'demand' | 'supply'>('both');

  useEffect(() => {
    apiFetch('/api/analytics/zones').then(({ ok, data }) => {
      if (ok && Array.isArray(data?.zones)) {
        setZones(data.zones);
        setTotalActive(Number(data.totalActive) || 0);
        setSource(data.source || 'live');
      } else {
        setSource('offline');
      }
    });
  }, []);

  const maxVal = Math.max(1, ...zones.map((z) => Math.max(z.demand, z.supply)));
  const topDemand = [...zones].sort((a, b) => b.demand - a.demand)[0];
  const topSupply = [...zones].sort((a, b) => b.supply - a.supply)[0];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center shrink-0">
          <BarChart3 size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-white">All 18 Zones Demand Analytics</h1>
          <p className="text-slate-500 text-sm">Live MongoDB aggregation of transfer demand vs supply across Indian Railways</p>
        </div>
        <div className="sm:ml-auto text-xs font-bold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          {totalActive.toLocaleString()} Active Requests ({source})
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ['both', 'Both'],
          ['demand', 'Demand (Want In)'],
          ['supply', 'Supply (Want Out)'],
        ] as const).map(([v, label]) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${view === v ? 'bg-slate-900 dark:bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <div className="text-[10px] font-black text-emerald-600 uppercase">Highest Demand</div>
          <div className="text-lg font-black text-slate-800 mt-1">{topDemand?.zone || '—'}</div>
          <div className="text-xs text-slate-600">{topDemand?.demand ?? 0} wanting to come</div>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
          <div className="text-[10px] font-black text-blue-600 uppercase">Highest Supply</div>
          <div className="text-lg font-black text-slate-800 mt-1">{topSupply?.zone || '—'}</div>
          <div className="text-xs text-slate-600">{topSupply?.supply ?? 0} wanting to leave</div>
        </div>
        <div className="bg-purple-50 border border-purple-200 rounded-2xl p-4">
          <div className="text-[10px] font-black text-purple-600 uppercase">Zones Tracked</div>
          <div className="text-lg font-black text-slate-800 mt-1">{zones.length}</div>
          <div className="text-xs text-slate-600">Including SCoR & Metro Kolkata</div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4">
        {zones.map((z) => (
          <div key={z.code} className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-800 dark:text-white">
                {z.zone} <span className="text-slate-400">({z.code})</span>
              </span>
              <span className="text-slate-500">
                In: {z.demand} • Out: {z.supply}
              </span>
            </div>
            {(view === 'both' || view === 'demand') && (
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                <div className="h-full bg-blue-600 rounded-full transition-all duration-500" style={{ width: `${(z.demand / maxVal) * 100}%` }} />
              </div>
            )}
            {(view === 'both' || view === 'supply') && (
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                <div className="h-full bg-emerald-500/80 rounded-full transition-all duration-500" style={{ width: `${(z.supply / maxVal) * 100}%` }} />
              </div>
            )}
          </div>
        ))}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex gap-6 text-xs font-semibold text-slate-500">
          <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded-full bg-blue-600 inline-block" /> Demand (Want In)</div>
          <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded-full bg-emerald-500 inline-block" /> Supply (Want Out)</div>
        </div>
      </div>
    </div>
  );
}
