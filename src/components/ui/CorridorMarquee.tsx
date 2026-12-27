import React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { cn } from '../../lib/cn';

const MARQUEE_CORRIDORS = [
  { label: 'JP ⇄ KOTA', query: 'Jaipur to Kota', tag: 'NWR / WCR' },
  { label: 'NDLS ⇄ LKO', query: 'Delhi to Lucknow', tag: 'NR' },
  { label: 'CSMT ⇄ PNBE', query: 'Mumbai to Patna', tag: 'CR / ECR' },
  { label: 'ADI ⇄ RTM', query: 'Ahmedabad to Ratlam', tag: 'WR' },
  { label: 'HWH ⇄ BSB', query: 'Howrah to Varanasi', tag: 'ER / NR' },
  { label: 'PUNE ⇄ SBC', query: 'Pune to Bengaluru', tag: 'CR / SWR' },
  { label: 'BPL ⇄ JBP', query: 'Bhopal to Jabalpur', tag: 'WCR' },
  { label: 'NGP ⇄ SC', query: 'Nagpur to Secunderabad', tag: 'CR / SCR' },
  { label: 'AII ⇄ JP', query: 'Ajmer to Jaipur', tag: 'NWR' },
  { label: 'DLI ⇄ MB', query: 'Delhi to Moradabad', tag: 'NR' },
];

interface CorridorItem {
  label: string;
  query: string;
  tag: string;
}

interface CorridorMarqueeProps {
  activeQuery?: string;
  corridors?: CorridorItem[];
  onSelect: (query: string, label: string) => void;
  className?: string;
}

export const CorridorMarquee: React.FC<CorridorMarqueeProps> = React.memo(({
  activeQuery = '',
  corridors,
  onSelect,
  className,
}) => {
  const normalized = activeQuery.trim().toLowerCase();
  const list = corridors && corridors.length > 0 ? corridors : MARQUEE_CORRIDORS;
  const doubled = [...list, ...list];

  return (
    <div className={cn('relative w-full overflow-hidden py-1', className)}>
      <div className="marquee-mask w-full overflow-hidden">
        <div className="marquee-track flex items-center gap-3 pr-3">
          {doubled.map((item, idx) => {
            const isActive = normalized === item.query.toLowerCase();
            return (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                onClick={() => onSelect(item.query, item.label)}
                className={cn(
                  'group flex items-center gap-2.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer shrink-0 border',
                  isActive
                    ? 'bg-[#0A2E2E] text-[#FBF8F3] border-[#0A2E2E] shadow-md dark:bg-teal-500 dark:text-[#061D1D]'
                    : 'glass-porcelain text-[#141C1B] dark:text-[#F4F1EA] hover:border-[#0D6B5E]/40'
                )}
              >
                <span
                  className={cn(
                    'w-2 h-2 rounded-full shrink-0',
                    isActive
                      ? 'bg-amber-400'
                      : 'bg-emerald-500 dark:bg-teal-400'
                  )}
                />
                <span className="font-mono font-bold tracking-tight">{item.label}</span>
                <ArrowLeftRight
                  size={12}
                  className={cn(
                    'opacity-50 transition-transform group-hover:rotate-180',
                    isActive ? 'text-amber-300 opacity-100' : 'text-[#C85A26]'
                  )}
                />
                <span
                  className={cn(
                    'font-mono text-[10px] tracking-wide',
                    isActive ? 'text-teal-200 dark:text-[#0A2E2E]/80' : 'text-[#5C625F] dark:text-[#98A29E]'
                  )}
                >
                  {item.tag}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
CorridorMarquee.displayName = 'CorridorMarquee';
