import React, { useMemo, useState } from 'react';
import { Radio, ArrowUpRight } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard';
import { cn } from '../../lib/cn';

interface RailHub {
  code: string;
  name: string;
  zone: string;
  query: string;
  x: number;
  y: number;
  featured?: boolean;
}

interface RailCorridor {
  id: string;
  from: string;
  to: string;
  d: string;
  duration: number;
  delay: number;
  color: string;
  express?: boolean;
}

const HUBS: RailHub[] = [
  { code: 'NDLS', name: 'New Delhi', zone: 'NR', query: 'Delhi Division', x: 162, y: 122, featured: true },
  { code: 'JP', name: 'Jaipur', zone: 'NWR', query: 'Jaipur', x: 126, y: 158, featured: true },
  { code: 'LKO', name: 'Lucknow', zone: 'NR', query: 'Lucknow', x: 218, y: 156, featured: true },
  { code: 'KOTA', name: 'Kota', zone: 'WCR', query: 'Kota', x: 138, y: 194, featured: true },
  { code: 'ADI', name: 'Ahmedabad', zone: 'WR', query: 'Ahmedabad', x: 78, y: 218 },
  { code: 'BPL', name: 'Bhopal', zone: 'WCR', query: 'Bhopal', x: 168, y: 224 },
  { code: 'PNBE', name: 'Patna', zone: 'ECR', query: 'Patna', x: 276, y: 178, featured: true },
  { code: 'HWH', name: 'Howrah', zone: 'ER', query: 'Howrah', x: 318, y: 224 },
  { code: 'BCT', name: 'Mumbai', zone: 'CR / WR', query: 'Mumbai', x: 86, y: 282, featured: true },
  { code: 'PUNE', name: 'Pune', zone: 'CR', query: 'Pune', x: 108, y: 306 },
  { code: 'SBC', name: 'Bengaluru', zone: 'SWR', query: 'Bengaluru', x: 164, y: 368 },
  { code: 'MAS', name: 'Chennai', zone: 'SR', query: 'Chennai', x: 204, y: 362 },
];

// Graceful curved Bezier railway arteries; 5 flagship express routes carry live animated pulses for low CPU usage
const CORRIDORS: RailCorridor[] = [
  { id: 'NDLS-JP', from: 'NDLS', to: 'JP', d: 'M162,122 Q138,136 126,158', duration: 3.4, delay: 0, color: '#2DD4BF', express: true },
  { id: 'JP-KOTA', from: 'JP', to: 'KOTA', d: 'M126,158 Q122,178 138,194', duration: 2.9, delay: 0.4, color: '#F59E0B', express: true },
  { id: 'KOTA-BCT', from: 'KOTA', to: 'BCT', d: 'M138,194 Q108,228 86,282', duration: 4.5, delay: 0.9, color: '#F59E0B', express: true },
  { id: 'ADI-BCT', from: 'ADI', to: 'BCT', d: 'M78,218 Q74,250 86,282', duration: 3.6, delay: 1.2, color: '#2DD4BF' },
  { id: 'NDLS-LKO', from: 'NDLS', to: 'LKO', d: 'M162,122 Q196,132 218,156', duration: 3.3, delay: 0.2, color: '#2DD4BF', express: true },
  { id: 'LKO-PNBE', from: 'LKO', to: 'PNBE', d: 'M218,156 Q252,160 276,178', duration: 3.5, delay: 1.5, color: '#F59E0B' },
  { id: 'PNBE-HWH', from: 'PNBE', to: 'HWH', d: 'M276,178 Q304,194 318,224', duration: 3.2, delay: 0.6, color: '#2DD4BF', express: true },
  { id: 'BPL-NDLS', from: 'BPL', to: 'NDLS', d: 'M168,224 Q174,174 162,122', duration: 4.2, delay: 1.8, color: '#5EEAD4' },
  { id: 'BPL-KOTA', from: 'BPL', to: 'KOTA', d: 'M168,224 Q154,208 138,194', duration: 2.6, delay: 0.7, color: '#F59E0B' },
  { id: 'BCT-PUNE', from: 'BCT', to: 'PUNE', d: 'M86,282 Q96,296 108,306', duration: 2.4, delay: 0.1, color: '#2DD4BF' },
  { id: 'PUNE-SBC', from: 'PUNE', to: 'SBC', d: 'M108,306 Q126,342 164,368', duration: 4.0, delay: 1.1, color: '#F59E0B' },
  { id: 'SBC-MAS', from: 'SBC', to: 'MAS', d: 'M164,368 Q184,362 204,362', duration: 2.6, delay: 0.5, color: '#2DD4BF' },
  { id: 'HWH-MAS', from: 'HWH', to: 'MAS', d: 'M318,224 Q282,312 204,362', duration: 5.4, delay: 0.3, color: '#5EEAD4' },
];

const INDIA_OUTLINE =
  'M154,26 L186,32 L202,52 L192,76 L212,102 L248,128 L294,142 L344,138 L372,144 L362,168 L338,184 L344,212 L322,238 L298,258 L266,294 L232,334 L212,374 L182,422 L162,430 L142,404 L126,368 L104,328 L82,292 L70,256 L50,236 L44,212 L68,196 L88,168 L106,138 L128,104 L142,68 Z';

const QUICK_HUBS = ['JP', 'KOTA', 'NDLS', 'LKO', 'BCT', 'PNBE'];

interface RailCorridorMapProps {
  activeLocation?: string;
  onSelectHub: (query: string) => void;
  className?: string;
}

export const RailCorridorMap: React.FC<RailCorridorMapProps> = React.memo(({
  activeLocation = '',
  onSelectHub,
  className,
}) => {
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const normalizedActive = activeLocation.trim().toLowerCase();

  const activeHubCode = useMemo(() => {
    if (!normalizedActive) return null;
    const match = HUBS.find(
      (h) =>
        normalizedActive.includes(h.name.toLowerCase()) ||
        normalizedActive === h.code.toLowerCase() ||
        normalizedActive.includes(h.query.toLowerCase().split(' ')[0])
    );
    return match ? match.code : null;
  }, [normalizedActive]);

  const focusedCode = hoveredCode || activeHubCode;
  const focusedHub = useMemo(
    () => HUBS.find((h) => h.code === focusedCode) || null,
    [focusedCode]
  );

  const isCorridorHighlighted = (c: RailCorridor) => {
    if (!focusedCode) return false;
    return c.from === focusedCode || c.to === focusedCode;
  };

  return (
    <SpotlightCard
      variant="obsidian"
      className={cn('rounded-[28px] p-5 sm:p-6 flex flex-col justify-between select-none', className)}
    >
      {/* Subtle Blueprint Dot Matrix */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(rgba(212, 240, 234, 0.25) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      {/* Top Telemetry Strip */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex rounded-full h-2.5 w-2.5 bg-teal-400" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-teal-200/90">
            All-India Rail Matrix
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
          <Radio size={10} /> 18 Zones
        </span>
      </div>

      {/* Interactive SVG Map (No feGaussianBlur filters -> razor fast) */}
      <div className="relative z-10 my-2 flex items-center justify-center">
        <svg
          viewBox="0 0 420 450"
          className="w-full max-w-[360px] h-auto overflow-visible"
          role="img"
          aria-label="Interactive Indian Railways corridor network map"
        >
          <defs>
            <linearGradient id="indiaFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(45, 212, 191, 0.12)" />
              <stop offset="55%" stopColor="rgba(16, 62, 60, 0.42)" />
              <stop offset="100%" stopColor="rgba(200, 90, 38, 0.12)" />
            </linearGradient>
          </defs>

          <path
            d={INDIA_OUTLINE}
            fill="url(#indiaFill)"
            stroke="rgba(153, 246, 228, 0.22)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          <ellipse
            cx="195"
            cy="240"
            rx="168"
            ry="178"
            fill="none"
            stroke="rgba(255,248,235,0.06)"
            strokeWidth="1"
            strokeDasharray="3 6"
          />

          {/* Rail Corridor Paths */}
          {CORRIDORS.map((corridor) => {
            const active = isCorridorHighlighted(corridor);
            const dimmed = Boolean(focusedCode) && !active;
            return (
              <g key={corridor.id}>
                <path
                  d={corridor.d}
                  fill="none"
                  stroke={active ? '#F59E0B' : 'rgba(94, 234, 212, 0.32)'}
                  strokeWidth={active ? 2.4 : 1.3}
                  strokeLinecap="round"
                  opacity={dimmed ? 0.25 : active ? 1 : 0.78}
                  style={{ transition: 'stroke 0.2s ease, opacity 0.2s ease' }}
                />

                {/* Express corridor pulse using lightweight concentric dot (zero SVG blur filter) */}
                {(corridor.express || active) && (
                  <g opacity={dimmed ? 0.2 : 0.95}>
                    <circle r={active ? 6.5 : 5} fill={active ? '#F59E0B' : corridor.color} opacity="0.26">
                      <animateMotion
                        dur={`${corridor.duration}s`}
                        begin={`${corridor.delay}s`}
                        repeatCount="indefinite"
                        path={corridor.d}
                      />
                    </circle>
                    <circle r={active ? 3.2 : 2.3} fill={active ? '#FEF3C7' : corridor.color}>
                      <animateMotion
                        dur={`${corridor.duration}s`}
                        begin={`${corridor.delay}s`}
                        repeatCount="indefinite"
                        path={corridor.d}
                      />
                    </circle>
                  </g>
                )}
              </g>
            );
          })}

          {/* Interactive Station Hub Nodes */}
          {HUBS.map((hub) => {
            const isSelected = focusedCode === hub.code;
            return (
              <g
                key={hub.code}
                transform={`translate(${hub.x}, ${hub.y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredCode(hub.code)}
                onMouseLeave={() => setHoveredCode(null)}
                onClick={() => onSelectHub(hub.query)}
              >
                <circle r="15" fill="transparent" />

                {(isSelected || hub.featured) && (
                  <circle
                    r={isSelected ? 10 : 7}
                    fill={isSelected ? 'rgba(245,158,11,0.18)' : 'rgba(45,212,191,0.14)'}
                    stroke={isSelected ? '#F59E0B' : '#2DD4BF'}
                    strokeWidth={isSelected ? 1.4 : 0.85}
                    opacity={isSelected ? 0.9 : 0.5}
                  />
                )}

                <circle
                  r={isSelected ? 5.2 : 3.8}
                  fill={isSelected ? '#F59E0B' : '#F4F1EA'}
                  stroke={isSelected ? '#FEF3C7' : '#0D6B5E'}
                  strokeWidth={isSelected ? 2 : 1.8}
                />

                <text
                  x={hub.x > 250 ? 9 : hub.x < 110 ? -9 : 8}
                  y={hub.code === 'PUNE' ? 12 : hub.code === 'MAS' ? 13 : hub.code === 'SBC' ? 13 : -7}
                  textAnchor={hub.x < 110 ? 'end' : 'start'}
                  className="font-mono text-[9.5px] font-bold pointer-events-none"
                  fill={isSelected ? '#FDE68A' : 'rgba(244, 241, 234, 0.86)'}
                >
                  {hub.code}
                </text>
              </g>
            );
          })}
        </svg>

        {focusedHub && (
          <div className="pointer-events-none absolute top-2 left-2 rounded-xl border border-white/20 bg-[#061D1D]/95 px-3 py-2 shadow-xl">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-amber-300">{focusedHub.code}</span>
              <span className="text-xs font-bold text-[#F4F1EA]">{focusedHub.name}</span>
              <span className="font-mono text-[10px] text-teal-300/80">({focusedHub.zone})</span>
            </div>
            <div className="text-[10px] text-teal-100/75 mt-0.5 flex items-center gap-1">
              Click junction to filter transfers <ArrowUpRight size={10} />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Interactive Quick-Hub Strip */}
      <div className="relative z-10 pt-3 border-t border-white/10 space-y-2.5">
        <div className="flex items-center justify-between text-[10px] text-teal-100/65 font-medium">
          <span>Active Network</span>
          <span className="font-mono text-teal-200/90">Click any junction to filter</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_HUBS.map((code) => {
            const hub = HUBS.find((h) => h.code === code)!;
            const isSelected = focusedCode === code;
            return (
              <button
                key={code}
                type="button"
                onMouseEnter={() => setHoveredCode(code)}
                onMouseLeave={() => setHoveredCode(null)}
                onClick={() => onSelectHub(hub.query)}
                className={cn(
                  'px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer border',
                  isSelected
                    ? 'bg-amber-400 text-[#0A2E2E] border-amber-300 shadow-sm'
                    : 'bg-white/8 text-[#F4F1EA] border-white/12 hover:bg-white/16 hover:border-teal-300/40'
                )}
              >
                {code}
              </button>
            );
          })}
        </div>
      </div>
    </SpotlightCard>
  );
});
RailCorridorMap.displayName = 'RailCorridorMap';
