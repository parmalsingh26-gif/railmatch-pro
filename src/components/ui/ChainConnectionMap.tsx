import React, { useMemo, useState } from 'react';
import { GitBranch, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { Employee } from '../../types';
import { findZoneByDivision, RAILWAY_ZONES } from '../../data/railwayMasterData';
import { SpotlightCard } from './SpotlightCard';
import { cn } from '../../lib/cn';

const INDIA_OUTLINE =
  'M168,26 L204,32 L222,52 L210,76 L232,102 L272,126 L322,140 L376,136 L406,144 L394,166 L368,184 L374,210 L350,236 L324,256 L290,292 L252,332 L230,372 L198,418 L178,424 L156,398 L138,362 L114,322 L90,286 L76,252 L54,232 L48,208 L74,192 L96,164 L116,134 L140,100 L156,66 Z';

const DIV_COORDS: Record<string, { x: number; y: number; code: string }> = {
  firozpur: { x: 148, y: 78, code: 'FZR' },
  ambala: { x: 168, y: 92, code: 'UMB' },
  delhi: { x: 176, y: 122, code: 'NDLS' },
  moradabad: { x: 204, y: 128, code: 'MB' },
  bikaner: { x: 112, y: 128, code: 'BKN' },
  jodhpur: { x: 102, y: 160, code: 'JU' },
  jaipur: { x: 140, y: 156, code: 'JP' },
  ajmer: { x: 126, y: 172, code: 'AII' },
  agra: { x: 184, y: 148, code: 'AGC' },
  izzatnagar: { x: 214, y: 140, code: 'IZN' },
  lucknow: { x: 234, y: 154, code: 'LKO' },
  prayagraj: { x: 244, y: 174, code: 'PRYJ' },
  varanasi: { x: 266, y: 170, code: 'BSB' },
  'pt. deen dayal upadhyaya': { x: 274, y: 180, code: 'DDU' },
  jhansi: { x: 188, y: 186, code: 'VGLJ' },
  kota: { x: 152, y: 192, code: 'KOTA' },
  danapur: { x: 298, y: 172, code: 'PNBE' },
  sonpur: { x: 304, y: 164, code: 'SEE' },
  samastipur: { x: 318, y: 160, code: 'SPJ' },
  katihar: { x: 334, y: 164, code: 'KIR' },
  alipurduar: { x: 356, y: 154, code: 'APDJ' },
  rangiya: { x: 374, y: 154, code: 'RNY' },
  lumding: { x: 388, y: 164, code: 'LMG' },
  tinsukia: { x: 404, y: 148, code: 'TSK' },
  malda: { x: 332, y: 186, code: 'MLDT' },
  dhanbad: { x: 304, y: 198, code: 'DHN' },
  asansol: { x: 320, y: 204, code: 'ASN' },
  ranchi: { x: 294, y: 218, code: 'RNC' },
  adra: { x: 314, y: 216, code: 'ADRA' },
  howrah: { x: 342, y: 222, code: 'HWH' },
  sealdah: { x: 350, y: 220, code: 'SDAH' },
  'kolkata metro': { x: 346, y: 228, code: 'MRK' },
  kharagpur: { x: 328, y: 234, code: 'KGP' },
  chakradharpur: { x: 298, y: 234, code: 'CKP' },
  'khurda road': { x: 308, y: 266, code: 'KUR' },
  sambalpur: { x: 280, y: 248, code: 'SBP' },
  bilaspur: { x: 256, y: 234, code: 'BSP' },
  raipur: { x: 244, y: 248, code: 'R' },
  jabalpur: { x: 216, y: 214, code: 'JBP' },
  bhopal: { x: 184, y: 220, code: 'BPL' },
  ratlam: { x: 138, y: 216, code: 'RTM' },
  ahmedabad: { x: 86, y: 214, code: 'ADI' },
  rajkot: { x: 64, y: 222, code: 'RJT' },
  bhavnagar: { x: 74, y: 240, code: 'BVP' },
  vadodara: { x: 96, y: 234, code: 'BRC' },
  bhusaval: { x: 134, y: 256, code: 'BSL' },
  nagpur: { x: 204, y: 256, code: 'NGP' },
  nanded: { x: 170, y: 278, code: 'NED' },
  mumbai: { x: 92, y: 282, code: 'CSMT' },
  'mumbai central': { x: 88, y: 286, code: 'BCT' },
  pune: { x: 112, y: 302, code: 'PUNE' },
  solapur: { x: 140, y: 310, code: 'SUR' },
  secunderabad: { x: 194, y: 302, code: 'SC' },
  hyderabad: { x: 188, y: 308, code: 'HYB' },
  waltair: { x: 268, y: 296, code: 'WAT' },
  visakhapatnam: { x: 264, y: 302, code: 'VSKP' },
  vijayawada: { x: 234, y: 324, code: 'BZA' },
  guntur: { x: 224, y: 328, code: 'GNT' },
  guntakal: { x: 176, y: 342, code: 'GTL' },
  hubballi: { x: 136, y: 346, code: 'UBL' },
  bengaluru: { x: 172, y: 368, code: 'SBC' },
  mysuru: { x: 158, y: 378, code: 'MYS' },
  chennai: { x: 222, y: 362, code: 'MAS' },
  salem: { x: 186, y: 386, code: 'SA' },
  palakkad: { x: 154, y: 396, code: 'PGT' },
  tiruchirappalli: { x: 198, y: 400, code: 'TPJ' },
  madurai: { x: 186, y: 412, code: 'MDU' },
  thiruvananthapuram: { x: 162, y: 422, code: 'TVC' },
};

const ZONE_HQ_FALLBACK: Record<string, string> = {
  'Central Railway': 'mumbai',
  'Eastern Railway': 'howrah',
  'East Central Railway': 'danapur',
  'East Coast Railway': 'khurda road',
  'Northern Railway': 'delhi',
  'North Central Railway': 'prayagraj',
  'North Eastern Railway': 'lucknow',
  'Northeast Frontier Railway': 'lumding',
  'North Western Railway': 'jaipur',
  'Southern Railway': 'chennai',
  'South Central Railway': 'secunderabad',
  'South Coast Railway': 'visakhapatnam',
  'South Eastern Railway': 'howrah',
  'South East Central Railway': 'bilaspur',
  'South Western Railway': 'hubballi',
  'Western Railway': 'mumbai central',
  'West Central Railway': 'jabalpur',
  'Metro Railway Kolkata': 'kolkata metro',
};

const QUALITY_COLORS = {
  high: '#10B981', // Emerald Green — Exact / Strong
  medium: '#F59E0B', // Warm Yellow / Amber — Nearby / Zone
  low: '#F43F5E', // Coral / Rose — Rule Check / Low
} as const;

const QUALITY_LABELS = {
  high: 'Exact',
  medium: 'Nearby / Zone',
  low: 'Check Rules',
} as const;

const DEFAULT_LEG_COLORS = ['#10B981', '#F59E0B', '#38BDF8', '#A78BFA'];

function getCoordForEmployee(
  emp: Pick<Employee, 'division' | 'zone'>,
  idx: number
): { x: number; y: number; code: string } {
  const canonDiv = (findZoneByDivision(emp.division)?.division || emp.division || '').toLowerCase();
  if (DIV_COORDS[canonDiv]) return DIV_COORDS[canonDiv];
  const fallbackKey = ZONE_HQ_FALLBACK[emp.zone] || 'delhi';
  const base = DIV_COORDS[fallbackKey] || { x: 200, y: 210, code: 'IR' };
  const zCode = RAILWAY_ZONES.find((z) => z.name === emp.zone)?.code || base.code;
  return {
    x: base.x + ((idx % 2) * 8 - 4),
    y: base.y + (idx > 1 ? 8 : 0),
    code: zCode,
  };
}

function makeCurvedArc(x1: number, y1: number, x2: number, y2: number, bend: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = mx + nx * bend;
  const cy = my + ny * bend;
  return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

export interface ChainMapEmployee {
  id: string;
  hrmsId: string;
  name: string;
  zone: string;
  division: string;
  listingType?: 'you' | 'hrms' | 'pool';
}

interface ChainConnectionMapProps {
  cycle: ChainMapEmployee[];
  type: '2-way' | '3-way' | '4-way';
  matchScore?: number;
  legQualities?: Array<'high' | 'medium' | 'low'>;
  className?: string;
}

export const ChainConnectionMap: React.FC<ChainConnectionMapProps> = React.memo(({
  cycle,
  type,
  matchScore,
  legQualities,
  className,
}) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const nodes = useMemo(
    () => cycle.map((emp, idx) => ({ emp, idx, ...getCoordForEmployee(emp, idx) })),
    [cycle]
  );

  const legs = useMemo(() => {
    return nodes.map((from, i) => {
      const to = nodes[(i + 1) % nodes.length];
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const bend = type === '2-way' ? (i === 0 ? -36 : 36) : Math.max(20, Math.min(44, dist * 0.24));
      const quality = legQualities?.[i];
      const color = quality ? QUALITY_COLORS[quality] : DEFAULT_LEG_COLORS[i % DEFAULT_LEG_COLORS.length];
      return {
        idx: i,
        from,
        to,
        quality,
        color,
        path: makeCurvedArc(from.x, from.y, to.x, to.y, bend),
      };
    });
  }, [nodes, type, legQualities]);

  const badgeTone =
    typeof matchScore === 'number'
      ? matchScore >= 85
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
        : matchScore >= 60
          ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
          : 'bg-rose-500/20 text-rose-300 border-rose-400/35'
      : 'bg-white/10 text-amber-300 border-white/15';

  return (
    <SpotlightCard
      variant="obsidian"
      className={cn('rounded-2xl p-4 sm:p-5 text-[#F4F1EA]', className)}
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        {/* SVG Loop Map (zero blur filters -> razor fast) */}
        <div className="md:col-span-6 relative flex items-center justify-center">
          <svg
            viewBox="0 0 460 440"
            className="w-full max-w-[300px] h-auto overflow-visible"
            role="img"
            aria-label={`${type} mutual transfer connection loop map`}
          >
            <path
              d={INDIA_OUTLINE}
              fill="rgba(45, 212, 191, 0.08)"
              stroke="rgba(153, 246, 228, 0.22)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {legs.map((leg) => {
              const isHighlighted = activeIdx === null || activeIdx === leg.idx;
              return (
                <g
                  key={`${leg.from.emp.id}-${leg.to.emp.id}`}
                  onMouseEnter={() => setActiveIdx(leg.idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                  className="cursor-pointer"
                >
                  <path
                    d={leg.path}
                    fill="none"
                    stroke={leg.color}
                    strokeWidth={activeIdx === leg.idx ? 3.5 : 2.4}
                    strokeLinecap="round"
                    strokeDasharray={leg.quality === 'medium' ? '6 4' : undefined}
                    opacity={isHighlighted ? 0.92 : 0.22}
                    style={{ transition: 'opacity 0.18s ease, stroke-width 0.18s ease' }}
                  />
                  {/* Lightweight dual-circle pulse */}
                  <g opacity={isHighlighted ? 1 : 0.25}>
                    <circle r="6" fill={leg.color} opacity="0.28">
                      <animateMotion
                        dur="2.8s"
                        begin={`${leg.idx * 0.45}s`}
                        repeatCount="indefinite"
                        path={leg.path}
                      />
                    </circle>
                    <circle r={activeIdx === leg.idx ? 4.2 : 3.2} fill="#FBF8F3" stroke={leg.color} strokeWidth="2">
                      <animateMotion
                        dur="2.8s"
                        begin={`${leg.idx * 0.45}s`}
                        repeatCount="indefinite"
                        path={leg.path}
                      />
                    </circle>
                  </g>
                </g>
              );
            })}

            {nodes.map((node) => {
              const legColor = legs[node.idx]?.color || DEFAULT_LEG_COLORS[node.idx % DEFAULT_LEG_COLORS.length];
              const isFocused = activeIdx === node.idx;
              return (
                <g
                  key={node.emp.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onMouseEnter={() => setActiveIdx(node.idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                  className="cursor-pointer"
                >
                  <circle r={isFocused ? 14 : 11} fill="#072222" stroke={legColor} strokeWidth="2.4" />
                  <text
                    y="3.5"
                    textAnchor="middle"
                    className="font-mono text-[10px] font-bold"
                    fill="#FBF8F3"
                  >
                    {node.idx + 1}
                  </text>
                  <text
                    x={node.x > 290 ? -16 : 16}
                    y="3"
                    textAnchor={node.x > 290 ? 'end' : 'start'}
                    className="font-mono text-[10px] font-bold"
                    fill={legColor}
                  >
                    {node.code}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Interactive Legend */}
        <div className="md:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-teal-200 uppercase tracking-wider font-mono">
              <GitBranch size={14} className="text-amber-300" />
              {type} Transfer Loop
            </div>
            {typeof matchScore === 'number' && (
              <span className={cn('font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full border', badgeTone)}>
                {matchScore}% Fit
              </span>
            )}
          </div>

          <div className="space-y-2">
            {legs.map((leg) => (
              <button
                key={leg.idx}
                type="button"
                onMouseEnter={() => setActiveIdx(leg.idx)}
                onMouseLeave={() => setActiveIdx(null)}
                onClick={() => setActiveIdx(activeIdx === leg.idx ? null : leg.idx)}
                className={cn(
                  'w-full text-left rounded-xl px-3 py-2 border transition-colors flex items-center gap-2.5 cursor-pointer',
                  activeIdx === leg.idx
                    ? 'bg-white/14 border-white/30'
                    : 'bg-white/6 border-white/10 hover:bg-white/10'
                )}
              >
                <span
                  className="w-6 h-6 rounded-lg font-mono text-[11px] font-extrabold text-[#061D1D] flex items-center justify-center shrink-0"
                  style={{ backgroundColor: leg.color }}
                >
                  {leg.idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#F4F1EA] truncate flex items-center gap-1.5">
                    <span className="truncate">{leg.from.emp.name}</span>
                    {leg.from.emp.listingType === 'pool' && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200">
                        POOL
                      </span>
                    )}
                    {leg.from.emp.listingType === 'you' && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-400/25 text-emerald-200">
                        YOU
                      </span>
                    )}
                    {leg.quality && (
                      <span
                        className="ml-auto text-[9px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
                        style={{ backgroundColor: `${leg.color}28`, color: leg.color }}
                      >
                        {QUALITY_LABELS[leg.quality]}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-teal-100/75 flex items-center gap-1 truncate">
                    <span>{leg.from.emp.division || leg.from.code}</span>
                    <ArrowRight size={11} style={{ color: leg.color }} className="shrink-0" />
                    <span className="font-semibold text-white">
                      {leg.to.emp.division || leg.to.code}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] pt-1">
            <span className="flex items-center gap-1.5 text-emerald-300 font-semibold">
              <CheckCircle2 size={13} />
              All {cycle.length} reach their target!
            </span>
            <span className="flex items-center gap-2 font-mono text-teal-100/70">
              <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-emerald-500" />Exact</span>
              <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-amber-400" />Nearby</span>
            </span>
          </div>
        </div>
      </div>
    </SpotlightCard>
  );
});
ChainConnectionMap.displayName = 'ChainConnectionMap';
