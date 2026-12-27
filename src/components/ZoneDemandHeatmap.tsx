import React, { useState, useEffect, useCallback } from 'react';
import { BarChart3, RefreshCw, ArrowRight, Layers, MapPin, Briefcase } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { RAILWAY_DEPARTMENTS, PAY_LEVELS, RAILWAY_ZONES } from '../data/railwayMasterData';

interface ZoneStat {
  zone: string;
  code: string;
  hq: string;
  demand: number;
  supply: number;
  netPressure?: number;
  pressureRatio?: number;
}

interface DivisionStat {
  division: string;
  supply: number;
  demand: number;
  total: number;
}

interface CorridorStat {
  fromZone: string;
  toZone: string;
  count: number;
}

function zoneCode(name: string): string {
  return RAILWAY_ZONES.find((z) => z.name === name)?.code || name.slice(0, 3).toUpperCase();
}

export default function ZoneDemandHeatmap({
  onExploreQuery,
}: {
  onExploreQuery?: (query: string) => void;
}) {
  const [zones, setZones] = useState<ZoneStat[]>([]);
  const [topDivisions, setTopDivisions] = useState<DivisionStat[]>([]);
  const [topCorridors, setTopCorridors] = useState<CorridorStat[]>([]);
  const [deptBreakdown, setDeptBreakdown] = useState<Array<{ department: string; count: number }>>([]);
  const [gpBreakdown, setGpBreakdown] = useState<Array<{ gradePay: string; count: number }>>([]);
  const [hrmsCount, setHrmsCount] = useState(0);
  const [poolCount, setPoolCount] = useState(0);
  const [totalActive, setTotalActive] = useState(0);
  const [department, setDepartment] = useState('');
  const [gradePay, setGradePay] = useState('');
  const [view, setView] = useState<'both' | 'demand' | 'supply'>('both');
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'live' | 'offline'>('live');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (department) qs.set('department', department);
      if (gradePay) qs.set('gradePay', gradePay);
      const { ok, data } = await apiFetch(`/api/analytics/zones${qs.toString() ? `?${qs.toString()}` : ''}`);
      if (ok && data) {
        setZones(Array.isArray(data.zones) ? data.zones : []);
        setTopDivisions(Array.isArray(data.topDivisions) ? data.topDivisions : []);
        setTopCorridors(Array.isArray(data.topCorridors) ? data.topCorridors : []);
        setDeptBreakdown(Array.isArray(data.departmentBreakdown) ? data.departmentBreakdown : []);
        setGpBreakdown(Array.isArray(data.gradePayBreakdown) ? data.gradePayBreakdown : []);
        setHrmsCount(Number(data.hrmsCount) || 0);
        setPoolCount(Number(data.poolCount) || 0);
        setTotalActive(Number(data.totalActive) || 0);
        setSource(data.source === 'offline' ? 'offline' : 'live');
      }
    } finally {
      setLoading(false);
    }
  }, [department, gradePay]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const maxVal = Math.max(1, ...zones.map((z) => Math.max(z.demand, z.supply)));
  const topDemand = [...zones].sort((a, b) => b.demand - a.demand)[0];
  const topSupply = [...zones].sort((a, b) => b.supply - a.supply)[0];
  const topCorridor = topCorridors[0];

  const handleClickExplore = (q: string) => {
    if (onExploreQuery) onExploreQuery(q);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-4 glass-layer-1 p-6 rounded-3xl">
        <div className="w-12 h-12 bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-300 rounded-2xl flex items-center justify-center shrink-0">
          <BarChart3 size={24} />
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0A2E2E] dark:text-[#F4F1EA]">
            All 18 Zones Live Demand Analytics
          </h1>
          <p className="text-[#5C625F] dark:text-[#98A29E] text-sm mt-0.5">
            Real-time transfer demand &amp; supply aggregated across all {totalActive.toLocaleString('en-IN')} active listings ({hrmsCount.toLocaleString('en-IN')} verified profiles + {poolCount.toLocaleString('en-IN')} directory listings)
          </p>
        </div>
        <div className="lg:ml-auto flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full ${
              source === 'live'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${source === 'live' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {source === 'live' ? 'Live Database' : 'Syncing / Offline'}
          </span>
          <button
            onClick={fetchAnalytics}
            disabled={loading}
            className="glass-chip p-2 rounded-xl text-[#0A2E2E] dark:text-teal-300 hover:bg-white cursor-pointer disabled:opacity-50"
            title="Refresh live analytics"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Filters & View Mode */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {([
            ['both', 'Both'],
            ['demand', 'Demand (Want In)'],
            ['supply', 'Supply (Want Out)'],
          ] as const).map(([v, label]) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                view === v
                  ? 'bg-[#0A2E2E] dark:bg-teal-500 text-[#FBF8F3] dark:text-[#061D1D]'
                  : 'glass-chip text-[#2A3331] dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="glass-chip rounded-xl px-3 py-2 text-xs font-semibold text-[#141C1B] dark:text-[#F4F1EA] outline-none cursor-pointer"
          >
            <option value="">All Departments</option>
            {RAILWAY_DEPARTMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={gradePay}
            onChange={(e) => setGradePay(e.target.value)}
            className="glass-chip rounded-xl px-3 py-2 text-xs font-semibold text-[#141C1B] dark:text-[#F4F1EA] outline-none cursor-pointer"
          >
            <option value="">All Pay Levels</option>
            {PAY_LEVELS.map((p) => (
              <option key={p.gradePay} value={p.gradePay}>{p.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-porcelain rounded-2xl p-4">
          <div className="font-mono text-[10px] font-bold text-[#5C625F] uppercase tracking-wider">Live Listings</div>
          <div className="text-2xl font-extrabold text-[#0A2E2E] dark:text-teal-300 tabular-nums mt-1">
            {totalActive.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-[#5C625F] dark:text-[#98A29E] mt-0.5">
            {hrmsCount.toLocaleString('en-IN')} verified • {poolCount.toLocaleString('en-IN')} directory
          </div>
        </div>

        <button
          type="button"
          onClick={() => topDemand?.zone && handleClickExplore(topDemand.zone)}
          className="glass-porcelain rounded-2xl p-4 text-left cursor-pointer hover:border-emerald-400"
        >
          <div className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Highest Demand (Want In)</div>
          <div className="text-lg font-extrabold text-[#0A2E2E] dark:text-white mt-1 truncate">{topDemand?.zone || '—'}</div>
          <div className="text-[11px] text-[#5C625F] dark:text-[#98A29E] tabular-nums">
            {(topDemand?.demand || 0).toLocaleString('en-IN')} wanting to transfer in
          </div>
        </button>

        <button
          type="button"
          onClick={() => topSupply?.zone && handleClickExplore(topSupply.zone)}
          className="glass-porcelain rounded-2xl p-4 text-left cursor-pointer hover:border-amber-400"
        >
          <div className="font-mono text-[10px] font-bold text-[#C85A26] dark:text-amber-400 uppercase tracking-wider">Highest Supply (Want Out)</div>
          <div className="text-lg font-extrabold text-[#0A2E2E] dark:text-white mt-1 truncate">{topSupply?.zone || '—'}</div>
          <div className="text-[11px] text-[#5C625F] dark:text-[#98A29E] tabular-nums">
            {(topSupply?.supply || 0).toLocaleString('en-IN')} posted &amp; open to swap
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            topCorridor &&
            handleClickExplore(`${zoneCode(topCorridor.fromZone)} to ${zoneCode(topCorridor.toZone)}`)
          }
          className="obsidian-vault rounded-2xl p-4 text-left cursor-pointer text-[#F4F1EA]"
        >
          <div className="font-mono text-[10px] font-bold text-amber-300 uppercase tracking-wider">Busiest Corridor</div>
          <div className="text-lg font-extrabold mt-1 font-mono truncate">
            {topCorridor ? `${zoneCode(topCorridor.fromZone)} → ${zoneCode(topCorridor.toZone)}` : '—'}
          </div>
          <div className="text-[11px] text-teal-100/75 tabular-nums">
            {topCorridor ? `${topCorridor.count.toLocaleString('en-IN')} active requests` : 'No corridor data yet'}
          </div>
        </button>
      </div>

      {/* 18-Zone Demand vs Supply Bars */}
      <div className="glass-porcelain rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#0A2E2E]/8 dark:border-white/10">
          <h2 className="font-bold text-sm text-[#0A2E2E] dark:text-[#F4F1EA]">
            Zone-by-Zone Demand &amp; Supply (Click any zone to explore listings)
          </h2>
          <div className="flex gap-5 text-xs font-semibold text-[#5C625F] dark:text-[#98A29E]">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Demand (Want In)</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#C85A26] inline-block" /> Supply (Want Out)</span>
          </div>
        </div>

        {loading && zones.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#5C625F]">Loading real zone analytics…</div>
        ) : (
          <div className="space-y-3.5">
            {[...zones]
              .sort((a, b) => b.demand + b.supply - (a.demand + a.supply))
              .map((z) => (
                <button
                  key={z.code}
                  type="button"
                  onClick={() => handleClickExplore(z.zone)}
                  className="w-full text-left space-y-1.5 group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs font-bold gap-2">
                    <span className="text-[#0A2E2E] dark:text-[#F4F1EA] group-hover:text-[#0D6B5E] dark:group-hover:text-teal-300 truncate">
                      {z.zone} <span className="font-mono text-[#5C625F] dark:text-[#98A29E]">({z.code})</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#5C625F] dark:text-[#98A29E] shrink-0">
                      In: <strong className="text-emerald-700 dark:text-emerald-400">{z.demand.toLocaleString('en-IN')}</strong>
                      {' • '}
                      Out: <strong className="text-[#C85A26] dark:text-amber-400">{z.supply.toLocaleString('en-IN')}</strong>
                      {z.supply > 0 && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/8 text-[10px]">
                          {z.pressureRatio}x
                        </span>
                      )}
                    </span>
                  </div>
                  {(view === 'both' || view === 'demand') && (
                    <div className="w-full bg-[#EFE9DF] dark:bg-white/8 rounded-full h-2.5 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 dark:bg-teal-400 rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(z.demand > 0 ? 1.5 : 0, (z.demand / maxVal) * 100)}%` }}
                      />
                    </div>
                  )}
                  {(view === 'both' || view === 'supply') && (
                    <div className="w-full bg-[#EFE9DF] dark:bg-white/8 rounded-full h-2.5 overflow-hidden">
                      <div
                        className="h-full bg-[#C85A26] dark:bg-amber-400 rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(z.supply > 0 ? 1.5 : 0, (z.supply / maxVal) * 100)}%` }}
                      />
                    </div>
                  )}
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Bottom Real Breakdown Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Top 10 Corridors */}
        <div className="glass-porcelain rounded-3xl p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#0A2E2E] dark:text-[#F4F1EA] flex items-center gap-2">
            <Layers size={15} className="text-[#C85A26]" /> Top Active Corridors
          </h3>
          {topCorridors.length === 0 ? (
            <p className="text-xs text-[#5C625F] py-4">Corridor insights populate as active listings are added.</p>
          ) : (
            <div className="space-y-2">
              {topCorridors.map((c) => (
                <button
                  key={`${c.fromZone}-${c.toZone}`}
                  type="button"
                  onClick={() => handleClickExplore(`${zoneCode(c.fromZone)} to ${zoneCode(c.toZone)}`)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F7F2EA]/75 dark:bg-white/[0.04] hover:bg-[#E4F2ED]/75 dark:hover:bg-white/10 text-xs transition-colors cursor-pointer"
                >
                  <span className="font-mono font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-1.5 truncate">
                    {zoneCode(c.fromZone)} <ArrowRight size={12} className="text-[#C85A26]" /> {zoneCode(c.toZone)}
                  </span>
                  <span className="font-mono font-bold text-[#5C625F] dark:text-[#98A29E] tabular-nums shrink-0">
                    {c.count.toLocaleString('en-IN')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Top 12 Divisions */}
        <div className="glass-porcelain rounded-3xl p-5 space-y-3">
          <h3 className="font-bold text-sm text-[#0A2E2E] dark:text-[#F4F1EA] flex items-center gap-2">
            <MapPin size={15} className="text-emerald-600" /> Busiest Divisions
          </h3>
          {topDivisions.length === 0 ? (
            <p className="text-xs text-[#5C625F] py-4">Division activity populates as listings are added.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {topDivisions.map((d) => (
                <button
                  key={d.division}
                  type="button"
                  onClick={() => handleClickExplore(d.division)}
                  className="px-3 py-1.5 rounded-xl bg-[#F7F2EA]/80 dark:bg-white/[0.05] hover:bg-[#E4F2ED] dark:hover:bg-teal-950/50 border border-[#0A2E2E]/8 dark:border-white/10 text-xs font-semibold text-[#0A2E2E] dark:text-[#F4F1EA] cursor-pointer transition-colors"
                >
                  {d.division} <span className="font-mono text-[10px] text-[#0D6B5E] dark:text-teal-300 ml-1">{d.total}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Department & Pay Level Breakdown */}
        <div className="glass-porcelain rounded-3xl p-5 space-y-4">
          <div className="space-y-2">
            <h3 className="font-bold text-sm text-[#0A2E2E] dark:text-[#F4F1EA] flex items-center gap-2">
              <Briefcase size={15} className="text-[#0D6B5E]" /> Top Departments
            </h3>
            {deptBreakdown.length === 0 ? (
              <p className="text-xs text-[#5C625F]">No data yet.</p>
            ) : (
              <div className="space-y-1.5">
                {deptBreakdown.slice(0, 6).map((d) => (
                  <div key={d.department} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-[#141C1B] dark:text-slate-200 truncate">{d.department}</span>
                    <span className="font-mono font-bold text-[#0A2E2E] dark:text-teal-300 tabular-nums">{d.count.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {gpBreakdown.length > 0 && (
            <div className="pt-3 border-t border-[#0A2E2E]/8 dark:border-white/10 space-y-2">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#5C625F]">By Grade Pay</div>
              <div className="flex flex-wrap gap-1.5">
                {gpBreakdown.map((g) => (
                  <span key={g.gradePay} className="px-2.5 py-1 rounded-lg bg-[#E4F2ED]/80 dark:bg-teal-950/50 font-mono text-[11px] font-bold text-[#0A2E2E] dark:text-teal-300 tabular-nums">
                    ₹{g.gradePay}: {g.count.toLocaleString('en-IN')}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
