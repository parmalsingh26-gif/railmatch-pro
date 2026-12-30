import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  CheckCircle2,
  Clock,
  Train,
  Plus,
} from 'lucide-react';
import { cn } from '../../lib/cn';

interface CalendarDayEvent {
  source: 'draft' | 'saved';
  billMonth?: string;
  date: string;
  trainNo?: string;
  from?: string;
  to?: string;
  taPercentage?: string;
  absenceHours?: number;
  amount: number;
}

interface HistoryBillLike {
  _id: string;
  monthYear: string;
  billStatus?: string;
  taAmount: number;
  contingencyAmount: number;
  totalAmount: number;
  journeyCount: number;
  taDatesSummary?: Array<{
    date: string;
    taPercentage: string;
    amount: number;
    from: string;
    to: string;
    trainNo: string;
    absenceHours: number;
  }>;
}

interface TAMonthlyCalendarProps {
  monthYear: string;
  draftRows: Array<any>;
  history: HistoryBillLike[];
  baseRate: number;
  onJumpToBuilder: () => void;
}

function parseRowDateToKey(raw: string): string | null {
  const s = String(raw || '').trim();
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return null;
}

function parsePct(pct?: string): number {
  const m = String(pct || '').match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

function getMonthBounds(ym: string): { year: number; monthIdx: number } {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (m) return { year: parseInt(m[1], 10), monthIdx: Math.max(0, Math.min(11, parseInt(m[2], 10) - 1)) };
  const now = new Date();
  return { year: now.getFullYear(), monthIdx: now.getMonth() };
}

function shiftMonth(ym: string, delta: number): string {
  const { year, monthIdx } = getMonthBounds(ym);
  const d = new Date(year, monthIdx + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const TAMonthlyCalendar: React.FC<TAMonthlyCalendarProps> = ({
  monthYear,
  draftRows,
  history,
  baseRate,
  onJumpToBuilder,
}) => {
  const [viewMonth, setViewMonth] = useState(monthYear || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const kpis = useMemo(() => {
    let grossClaimed = 0;
    let credited = 0;
    let pending = 0;
    let totalTours = 0;
    for (const b of history) {
      const amt = Number(b.totalAmount || 0);
      grossClaimed += amt;
      totalTours += Number(b.journeyCount || 0);
      if (b.billStatus === 'Credited') credited += amt;
      else pending += amt;
    }
    return { totalBills: history.length, grossClaimed, credited, pending, totalTours };
  }, [history]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarDayEvent[]>();
    const pushEvent = (key: string, ev: CalendarDayEvent) => {
      const existing = map.get(key) || [];
      existing.push(ev);
      map.set(key, existing);
    };

    for (const r of draftRows || []) {
      const key = parseRowDateToKey(r.date);
      if (!key) continue;
      pushEvent(key, {
        source: 'draft',
        date: r.date,
        trainNo: r.trainNo,
        from: r.from,
        to: r.to,
        taPercentage: r.taPercentage,
        absenceHours: Number(r.absenceHours || 0),
        amount: Number(r.amount || 0),
      });
    }

    for (const b of history || []) {
      for (const r of b.taDatesSummary || []) {
        const key = parseRowDateToKey(r.date);
        if (!key) continue;
        pushEvent(key, {
          source: 'saved',
          billMonth: b.monthYear,
          date: r.date,
          trainNo: r.trainNo,
          from: r.from,
          to: r.to,
          taPercentage: r.taPercentage,
          absenceHours: Number(r.absenceHours || 0),
          amount: Number(r.amount || 0),
        });
      }
    }

    return map;
  }, [draftRows, history]);

  const { year, monthIdx } = getMonthBounds(viewMonth);
  const firstDayOfWeek = new Date(year, monthIdx, 1).getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const monthLabel = new Date(year, monthIdx, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  const monthSummary = useMemo(() => {
    let claimDays = 0;
    let totalMonthAmount = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const evs = eventsByDay.get(key) || [];
      if (evs.length > 0) {
        claimDays++;
        totalMonthAmount += evs.reduce((s, e) => s + e.amount, 0);
      }
    }
    return { claimDays, totalMonthAmount };
  }, [daysInMonth, eventsByDay, monthIdx, year]);

  const selectedEvents = selectedDayKey ? eventsByDay.get(selectedDayKey) || [] : [];

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Total Saved Bills', value: String(kpis.totalBills), icon: CalendarDays, tone: 'text-[#0A2E2E] dark:text-white' },
          { label: 'Gross Claimed', value: `₹${Math.round(kpis.grossClaimed).toLocaleString('en-IN')}`, icon: IndianRupee, tone: 'text-[#C85A26] dark:text-amber-300' },
          { label: 'Credited', value: `₹${Math.round(kpis.credited).toLocaleString('en-IN')}`, icon: CheckCircle2, tone: 'text-emerald-700 dark:text-emerald-300' },
          { label: 'Pending / Draft', value: `₹${Math.round(kpis.pending).toLocaleString('en-IN')}`, icon: Clock, tone: 'text-amber-700 dark:text-amber-300' },
          { label: 'Total Tour Legs', value: String(kpis.totalTours), icon: Train, tone: 'text-[#0D6B5E] dark:text-teal-300' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-layer-1 rounded-2xl p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#5C625F] dark:text-[#98A29E]">
                <span className="truncate">{card.label}</span>
                <Icon size={14} className={cn('shrink-0', card.tone)} />
              </div>
              <div className={cn('font-mono text-xl font-extrabold', card.tone)}>{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Interactive Monthly Grid */}
      <div className="glass-layer-1 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#0A2E2E] dark:text-white flex items-center gap-2">
              <CalendarDays size={20} className="text-[#C85A26]" /> Monthly TA Calendar
            </h2>
            <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-0.5">
              Base Rate: ₹{baseRate}/day • {monthSummary.claimDays} active tour day(s) • ₹{Math.round(monthSummary.totalMonthAmount).toLocaleString('en-IN')} in {monthLabel}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonth(m, -1))}
              className="w-8 h-8 rounded-xl glass-chip flex items-center justify-center cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="font-bold text-xs min-w-[126px] text-center text-[#0A2E2E] dark:text-white">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonth(m, 1))}
              className="w-8 h-8 rounded-xl glass-chip flex items-center justify-center cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight size={15} />
            </button>
            <button
              type="button"
              onClick={onJumpToBuilder}
              className="ml-1 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#C85A26] text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={13} /> Add Tour
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[10.5px] font-bold">
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> 100%+ DA
          </span>
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> 70% DA
          </span>
          <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> 30% DA
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> 0% / Intermediate Leg
          </span>
        </div>

        {/* Day Headers */}
        <div className="grid grid-cols-7 gap-1.5 text-center text-[10.5px] font-extrabold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>

        {/* Calendar Cells */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({ length: firstDayOfWeek }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[68px] sm:min-h-[82px] rounded-xl bg-black/[0.02] dark:bg-white/[0.02]" />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const key = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const evs = eventsByDay.get(key) || [];
            const maxPct = evs.reduce((m, e) => Math.max(m, parsePct(e.taPercentage)), 0);
            const dayAmt = evs.reduce((s, e) => s + e.amount, 0);
            const isSelected = selectedDayKey === key;

            const badgeTone =
              maxPct >= 100
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                : maxPct >= 70
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                  : maxPct >= 30
                    ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                    : 'bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-slate-300';

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDayKey(isSelected ? null : key)}
                className={cn(
                  'min-h-[68px] sm:min-h-[82px] rounded-xl p-1.5 sm:p-2 border text-left flex flex-col justify-between transition-all cursor-pointer',
                  isSelected
                    ? 'border-[#C85A26] bg-[#FAEBE2]/60 dark:bg-amber-950/30 shadow-sm'
                    : evs.length > 0
                      ? 'border-[#0D6B5E]/25 bg-white dark:bg-white/[0.06] hover:border-[#C85A26]/60'
                      : 'border-[#0A2E2E]/8 bg-white/50 dark:bg-white/[0.02] hover:bg-white dark:hover:bg-white/[0.05]'
                )}
              >
                <span className="text-[11px] font-bold text-[#141C1B] dark:text-[#F4F1EA]">{day}</span>
                {evs.length > 0 ? (
                  <div className="space-y-0.5 w-full">
                    <span className={cn('inline-block px-1.5 py-0.5 rounded-md font-mono text-[9.5px] font-extrabold', badgeTone)}>
                      {maxPct > 0 ? `${maxPct}%` : 'LEG'}
                    </span>
                    <div className="font-mono text-[9.5px] font-bold text-[#0A2E2E] dark:text-white truncate">
                      ₹{Math.round(dayAmt).toLocaleString('en-IN')}
                    </div>
                  </div>
                ) : (
                  <span className="text-[9px] text-slate-300 dark:text-slate-600">—</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Day Details */}
        {selectedDayKey && (
          <div className="mt-3 p-4 rounded-2xl bg-[#F7F3EC] dark:bg-white/[0.05] border border-[#0A2E2E]/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-[#0A2E2E] dark:text-white">
                Tour Details — {selectedDayKey.split('-').reverse().join('/')}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDayKey(null)}
                className="text-[11px] font-bold text-[#5C625F] hover:text-[#0A2E2E] cursor-pointer"
              >
                Close
              </button>
            </div>
            {selectedEvents.length === 0 ? (
              <p className="text-xs text-[#5C625F]">No TA journey recorded on this date yet.</p>
            ) : (
              <div className="space-y-2">
                {selectedEvents.map((ev, i) => (
                  <div key={i} className="p-3 rounded-xl bg-white dark:bg-[#101818] border border-[#0A2E2E]/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-bold text-[#0A2E2E] dark:text-white">
                        {ev.from || '—'} → {ev.to || '—'}
                        {ev.trainNo && ev.trainNo !== '-' ? ` • Train ${ev.trainNo}` : ''}
                      </div>
                      <div className="text-[11px] text-[#5C625F]">
                        {ev.source === 'draft' ? 'Current Draft' : `Saved Bill (${ev.billMonth || ''})`} • {(ev.absenceHours || 0).toFixed(1)} hrs
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-[11px] font-extrabold text-[#C85A26]">{ev.taPercentage || '0%'}</div>
                      <div className="text-xs font-extrabold text-[#0A2E2E] dark:text-white">₹{ev.amount.toFixed(2)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
