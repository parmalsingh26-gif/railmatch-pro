/**
 * Authoritative Indian Railways TA & Contingency Calculation and Validation Engine.
 * - Uses Asia/Kolkata (IST, UTC+05:30, no DST) explicitly for all timestamp arithmetic.
 * - Primary elapsed-time unit is exact integer minutes (never rounded decimal hours).
 * - Never writes synthetic `23:59` into actual arrival/departure fields.
 * - Rule-driven Daily Allowance with explicit circular IDs, effective dates &
 *   "RULE VERIFICATION REQUIRED" fallback when an official rule is unavailable.
 * - Zero dependency on system clock.
 */

export const IST_OFFSET_MINUTES = 330; // +05:30
export const MINUTES_PER_DAY = 1440;

export interface ParsedDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  iso: string; // YYYY-MM-DD
  display: string; // DD/MM/YYYY
}

export interface DurationBreakdown {
  totalMinutes: number;
  hours: number;
  minutes: number;
  formatted: string; // e.g. "14 hours 30 minutes"
}

export interface CalendarDaySegment {
  dateIso: string;
  displayDate: string;
  startMinuteOfDay: number; // 0..1439
  endMinuteOfDay: number; // 1..1440 (1440 = midnight boundary, internal only)
  durationMinutes: number;
  crossesStartBoundary: boolean;
  crossesEndBoundary: boolean;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  field?: string;
  rowIndex?: number;
  resolution?: string;
}

export type AccommodationType = 'hotel' | 'railway_rest_house' | 'free_departmental' | 'station_wait' | 'none';

export interface JourneyStageInput {
  id?: string;
  tripOrderId?: string;
  stageType?: 'travel' | 'wait' | 'work' | 'halt' | 'private';
  trainNo?: string;
  from: string;
  to: string;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  alternateArrivalTime?: string;
  scheduledDepartureDate?: string;
  scheduledDepartureTime?: string;
  scheduledArrivalDate?: string;
  scheduledArrivalTime?: string;
  orderDestination?: string;
  ticketDestination?: string;
  ticketNo?: string;
  ticketAmount?: number;
  objectOfJourney?: string;
  isCancelled?: boolean;
  orderCancelled?: boolean;
  isPrivate?: boolean;
  within8Km?: boolean;
  onLeave?: boolean;
  freeBoarding?: boolean;
  freeLodging?: boolean;
  accommodationType?: AccommodationType;
  hotelAmount?: number;
  hotelBillAttached?: boolean;
}

export interface EvaluatedStage {
  index: number;
  id?: string;
  tripOrderId?: string;
  stageType: 'travel' | 'wait' | 'work' | 'halt' | 'private';
  trainNo?: string;
  from: string;
  to: string;
  actualDepartureIso: string | null;
  actualArrivalIso: string | null;
  scheduledDepartureIso: string | null;
  scheduledArrivalIso: string | null;
  delayDepartureMinutes: number | null;
  duration: DurationBreakdown | null;
  segments: CalendarDaySegment[];
  objectOfJourney?: string;
  isCancelled: boolean;
  orderCancelled: boolean;
  isPrivate: boolean;
  accommodationType?: AccommodationType;
  issues: ValidationIssue[];
}

export interface TimelineEvaluationResult {
  valid: boolean;
  stages: EvaluatedStage[];
  waitingIntervals: Array<{
    afterStageIndex: number;
    beforeStageIndex: number;
    station: string;
    startIso: string;
    endIso: string;
    duration: DurationBreakdown;
    classification: 'waiting' | 'destination_interval' | 'hq_return_gap' | 'unclassified_gap';
  }>;
  trips: Array<{
    tripIndex: number;
    tripOrderId?: string;
    stageIndices: number[];
    startIso: string | null;
    endIso: string | null;
    totalElapsed: DurationBreakdown;
  }>;
  calendarDayCount: number;
  overnightStayCount: number;
  totalTravelDuration: DurationBreakdown;
  totalWaitingDuration: DurationBreakdown;
  totalPrivateDuration: DurationBreakdown;
  totalOfficialWorkDuration: DurationBreakdown;
  totalElapsedDuration: DurationBreakdown;
  calendarDayTotals: Array<{
    dateIso: string;
    displayDate: string;
    eligibleMinutes: number;
    eligibleDuration: DurationBreakdown;
    segmentCount: number;
    isLeapDay: boolean;
    within8Km: boolean;
    onLeave: boolean;
    freeBoarding: boolean;
    freeLodging: boolean;
  }>;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface TaRuleSlab {
  minMinutesExclusive: number | null; // null means 0 inclusive
  maxMinutesInclusive: number | null; // null means unbounded
  percentage: number;
  label: string;
}

export interface TaRuleTable {
  ruleId: string;
  source: string;
  effectiveFrom: string; // YYYY-MM-DD inclusive
  effectiveTo: string | null; // YYYY-MM-DD inclusive or null if open
  payLevelDailyRates: Record<string, number>;
  absenceSlabs: TaRuleSlab[];
  slabSource: string;
}

/**
 * Explicitly sourced Indian Railways 7th CPC Daily Allowance rule tables.
 * Keep every rate, slab, effective date, and source transparent and auditable.
 */
export const OFFICIAL_TA_RULE_TABLES: TaRuleTable[] = [
  {
    ruleId: 'RBE-35-2024-DA50',
    source: '7th CPC Daily Allowance +25% revision w.e.f. 01.01.2024 (DA >= 50%; MoF/DoE & Railway Board RBE 35/2024)',
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
    payLevelDailyRates: {
      '1': 625,
      '2': 625,
      '3': 625,
      '4': 625,
      '5': 625,
      '6': 1000,
      '7': 1000,
      '8': 1000,
      '9': 1125,
      '10': 1125,
      '11': 1125,
      '12': 1250,
      '13': 1250,
      '14': 1500,
      '15': 1500,
      '16': 1500,
      '17': 1500,
      '18': 1500,
    },
    absenceSlabs: [
      { minMinutesExclusive: null, maxMinutesInclusive: 359, percentage: 30, label: 'Absence < 6 hours (30%)' },
      { minMinutesExclusive: 359, maxMinutesInclusive: 720, percentage: 70, label: 'Absence 6 to 12 hours (70%)' },
      { minMinutesExclusive: 720, maxMinutesInclusive: null, percentage: 100, label: 'Absence > 12 hours (100%)' },
    ],
    slabSource: 'IREC Vol-II Rule 1617 / Railway Board RBE 103/2017 (calendar-day absence slabs)',
  },
  {
    ruleId: 'RBE-103-2017-7CPC',
    source: '7th CPC Daily Allowance initial implementation w.e.f. 01.07.2017 (Railway Board RBE 103/2017)',
    effectiveFrom: '2017-07-01',
    effectiveTo: '2023-12-31',
    payLevelDailyRates: {
      '1': 500,
      '2': 500,
      '3': 500,
      '4': 500,
      '5': 500,
      '6': 800,
      '7': 800,
      '8': 800,
      '9': 900,
      '10': 900,
      '11': 900,
      '12': 1000,
      '13': 1000,
      '14': 1200,
      '15': 1200,
      '16': 1200,
      '17': 1200,
      '18': 1200,
    },
    absenceSlabs: [
      { minMinutesExclusive: null, maxMinutesInclusive: 359, percentage: 30, label: 'Absence < 6 hours (30%)' },
      { minMinutesExclusive: 359, maxMinutesInclusive: 720, percentage: 70, label: 'Absence 6 to 12 hours (70%)' },
      { minMinutesExclusive: 720, maxMinutesInclusive: null, percentage: 100, label: 'Absence > 12 hours (100%)' },
    ],
    slabSource: 'IREC Vol-II Rule 1617 / Railway Board RBE 103/2017 (calendar-day absence slabs)',
  },
];

export interface DailyAllowanceResult {
  status: 'VERIFIED' | 'RULE_VERIFICATION_REQUIRED';
  message: string;
  ruleId: string | null;
  ruleSource: string | null;
  effectiveFrom: string | null;
  slabSource: string | null;
  travelDateIso: string | null;
  payLevel: string | null;
  baseRate: number | null;
  eligibleMinutes: number;
  eligibleDuration: DurationBreakdown;
  percentage: number | null;
  hospitalityFactor: number;
  formula: string;
  amount: number | null;
}

export type ContingencyCategory = 'local_conveyance' | 'fixed_office' | 'lodging' | 'other';

export interface AuditLogEntry {
  timestampIso?: string;
  source: 'ta' | 'contingency' | 'timeline';
  rowIndex: number;
  code: string;
  originalValue?: string | number;
  detectedValue?: string | number;
  difference?: number;
  reason: string;
  status: 'pending_review' | 'flagged' | 'excluded_from_approved';
}

export interface ValidatableContingencyRow {
  date?: string;
  particulars?: string;
  category?: ContingencyCategory | string;
  km?: string | number;
  rate?: string | number;
  amount?: number | string;
  receiptAmount?: number | string;
  receiptNo?: string;
  attachmentName?: string;
  approvalStatus?: 'approved' | 'pending' | 'unverified' | string;
  budgetHead?: string;
  budgetLimit?: number;
}

export interface ContingencyValidationResult {
  rows: Array<ValidatableContingencyRow & {
    parsedDateIso: string | null;
    inferredCategory: ContingencyCategory;
    numericAmount: number;
    disputedAmount: number;
    isSuspectedDuplicate: boolean;
    duplicateOfIndex: number | null;
    issues: ValidationIssue[];
  }>;
  rawTotal: number;
  uniqueVerifiedTotal: number;
  approvedTotal: number;
  pendingApprovalTotal: number;
  disputedTotal: number;
  duplicateTotal: number;
  duplicateCount: number;
  auditLog: AuditLogEntry[];
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface BillMonthCheckResult {
  selectedMonthYear: string;
  parsedYear: number | null;
  parsedMonth: number | null;
  mismatches: Array<{
    source: 'ta' | 'contingency';
    rowIndex: number;
    dateRaw: string;
    dateIso: string;
    message: string;
  }>;
  warnings: ValidationIssue[];
}

export interface AuthoritativeBillSummary {
  taTotal: number;
  taAmountInWords: string;
  contingencyTotal: number;
  contingencyUniqueTotal: number;
  approvedContingencyTotal: number;
  pendingContingencyTotal: number;
  disputedContingencyTotal: number;
  contingencyAmountInWords: string;
  auditLog: AuditLogEntry[];
  eligibleJourneyExpenses: number;
  grossEligibleTotal: number;
  grossTotalInWords: string;
  taAdvance: number;
  previousPayments: number;
  otherAdjustments: number;
  totalDeductions: number;
  netPayable: number;
  netPayableInWords: string;
  recoveryAmount: number;
  recoveryAmountInWords: string;
  ruleMetadata: {
    status: 'VERIFIED' | 'RULE_VERIFICATION_REQUIRED';
    ruleId: string | null;
    ruleSource: string | null;
    effectiveFrom: string | null;
    payLevel: string | null;
    baseRate: number | null;
  };
  validation: {
    valid: boolean;
    hasErrors: boolean;
    hasWarnings: boolean;
    requiresConfirmation: boolean;
    errors: ValidationIssue[];
    warnings: ValidationIssue[];
    periodMismatches: BillMonthCheckResult['mismatches'];
    duplicateReceipts: Array<{
      rowIndex: number;
      duplicateOfIndex: number;
      date: string;
      particulars: string;
      receiptNo?: string;
      amount: number;
    }>;
  };
  rowBreakdowns: Array<{
    rowIndex: number;
    date: string;
    parsedDateIso: string | null;
    departureTime: string;
    arrivalTime: string;
    amount: number;
    taPercentage: string;
    absenceHours: number;
    ruleStatus: 'VERIFIED' | 'RULE_VERIFICATION_REQUIRED';
    formula: string;
  }>;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

export function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

function makeParsedDate(year: number, month: number, day: number): ParsedDate | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > 2200) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  const yy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return { year, month, day, iso: `${yy}-${mm}-${dd}`, display: `${dd}/${mm}/${yy}` };
}

/**
 * Parse a calendar date strictly without rollover (e.g. 2027-02-29 returns null).
 */
export function parseIndiaDate(raw?: string | null): ParsedDate | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s || s === '-' || /^n\/?a$/i.test(s)) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    return makeParsedDate(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) {
    return makeParsedDate(parseInt(m[3], 10), parseInt(m[2], 10), parseInt(m[1], 10));
  }

  // DD/MM/YY
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/);
  if (m) {
    const yy = parseInt(m[3], 10);
    return makeParsedDate(yy >= 70 ? 1900 + yy : 2000 + yy, parseInt(m[2], 10), parseInt(m[1], 10));
  }

  // "5 January 2027" or "28 Feb 2028"
  m = s.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (m) {
    const mon = MONTH_NAMES[m[2].toLowerCase()];
    if (mon) return makeParsedDate(parseInt(m[3], 10), mon, parseInt(m[1], 10));
  }

  // "January 5, 2027"
  m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const mon = MONTH_NAMES[m[1].toLowerCase()];
    if (mon) return makeParsedDate(parseInt(m[3], 10), mon, parseInt(m[2], 10));
  }

  return null;
}

/**
 * Parse strict 24-hour HH:MM time (00:00 through 23:59) to integer minutes since midnight.
 */
export function parseIndiaTime(raw?: string | null): number | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s || s === '-' || /^n\/?a$/i.test(s)) return null;

  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Convert a calendar date + time in Asia/Kolkata (UTC+05:30) to absolute epoch minutes.
 */
export function toIstEpochMinutes(dateStr: string, timeStr: string): number | null {
  const d = parseIndiaDate(dateStr);
  const t = parseIndiaTime(timeStr);
  if (!d || t === null) return null;
  // Date.UTC treats fields deterministically with zero local-timezone interference
  const utcMs = Date.UTC(d.year, d.month - 1, d.day, 0, t, 0) - IST_OFFSET_MINUTES * 60_000;
  return Math.round(utcMs / 60_000);
}

/**
 * Convert IST epoch minutes back to ISO timestamp string with explicit +05:30 offset.
 */
export function istEpochMinutesToIso(epochMin: number): string {
  const shiftedMs = (epochMin + IST_OFFSET_MINUTES) * 60_000;
  const dt = new Date(shiftedMs);
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const da = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${yy}-${mo}-${da}T${hh}:${mi}:00+05:30`;
}

function istEpochMinutesToDate(epochMin: number): ParsedDate {
  const shiftedMs = (epochMin + IST_OFFSET_MINUTES) * 60_000;
  const dt = new Date(shiftedMs);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    iso: `${String(dt.getUTCFullYear()).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`,
    display: `${String(dt.getUTCDate()).padStart(2, '0')}/${String(dt.getUTCMonth() + 1).padStart(2, '0')}/${String(dt.getUTCFullYear()).padStart(4, '0')}`,
  };
}

function startOfIstDayEpochMinutes(epochMin: number): number {
  const d = istEpochMinutesToDate(epochMin);
  return Math.round((Date.UTC(d.year, d.month - 1, d.day, 0, 0, 0) - IST_OFFSET_MINUTES * 60_000) / 60_000);
}

export function formatDurationHM(totalMinutes: number): DurationBreakdown {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  const hPart = hours === 1 ? '1 hour' : `${hours} hours`;
  const mPart = minutes === 1 ? '1 minute' : `${minutes} minutes`;
  const formatted =
    hours > 0 && minutes > 0 ? `${hPart} ${mPart}` : hours > 0 ? hPart : minutes > 0 ? mPart : '0 minutes';
  return { totalMinutes: safe, hours, minutes, formatted };
}

/**
 * Split an IST interval [startMin, endMin) into exact calendar-day segments
 * without altering the caller's actual departure or arrival timestamps.
 */
export function splitJourneyIntoCalendarDays(startMin: number, endMin: number): CalendarDaySegment[] {
  if (!Number.isFinite(startMin) || !Number.isFinite(endMin) || endMin <= startMin) return [];
  const segments: CalendarDaySegment[] = [];
  let cursor = startMin;
  while (cursor < endMin) {
    const dayStart = startOfIstDayEpochMinutes(cursor);
    const nextDayStart = dayStart + MINUTES_PER_DAY;
    const segEnd = Math.min(endMin, nextDayStart);
    const d = istEpochMinutesToDate(cursor);
    segments.push({
      dateIso: d.iso,
      displayDate: d.display,
      startMinuteOfDay: cursor - dayStart,
      endMinuteOfDay: segEnd - dayStart,
      durationMinutes: segEnd - cursor,
      crossesStartBoundary: cursor === dayStart && cursor > startMin,
      crossesEndBoundary: segEnd === nextDayStart && segEnd < endMin,
    });
    cursor = segEnd;
  }
  return segments;
}

/**
 * Merge overlapping minute intervals within a single calendar day so elapsed
 * duration is NEVER double-counted across multiple segments or stages.
 */
function unionMinutes(intervals: Array<[number, number]>): number {
  if (!intervals.length) return 0;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [curStart, curEnd] = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i];
    if (s <= curEnd) {
      curEnd = Math.max(curEnd, e);
    } else {
      total += Math.max(0, curEnd - curStart);
      curStart = s;
      curEnd = e;
    }
  }
  total += Math.max(0, curEnd - curStart);
  return Math.min(MINUTES_PER_DAY, total);
}

function normStation(s?: string): string {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Evaluate a multi-stage railway journey timeline accurately in IST.
 * Keeps every stage separate, distinguishes waiting/work/travel periods,
 * separates scheduled vs actual times, handles leap days & overnight splits,
 * and flags contradictory or missing information instead of guessing.
 */
export function evaluateJourneyTimeline(
  rawStages: JourneyStageInput[],
  options: { headquarter?: string } = {}
): TimelineEvaluationResult {
  const hqNorm = normStation(options.headquarter);
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const stages: EvaluatedStage[] = [];
  const perDayMeta = new Map<
    string,
    {
      displayDate: string;
      intervals: Array<[number, number]>;
      segmentCount: number;
      isLeapDay: boolean;
      within8Km: boolean;
      onLeave: boolean;
      freeBoarding: boolean;
      freeLodging: boolean;
    }
  >();

  let totalTravelMin = 0;
  let totalPrivateMin = 0;
  let totalOfficialWorkMin = 0;
  const seenTicketClaims = new Map<string, number>();
  let overnightStayCount = 0;
  const stageBounds: Array<{ idx: number; start: number | null; end: number | null; stage: JourneyStageInput; stageType: 'travel' | 'wait' | 'work' | 'halt' | 'private' }> = [];

  for (let idx = 0; idx < rawStages.length; idx++) {
    const s = rawStages[idx];
    const stageType = s.isPrivate ? 'private' : s.stageType || 'travel';
    const stageIssues: ValidationIssue[] = [];

    if (s.departureTime?.trim() === '23:59') {
      stageIssues.push({
        code: 'SYNTHETIC_2359_TIMESTAMP',
        severity: 'warning',
        message: `Stage ${idx + 1}: Departure time is recorded as 23:59. Verify that this is the actual departure time and not an internal midnight marker.`,
        field: 'departureTime',
        rowIndex: idx,
      });
    }
    if (s.arrivalTime?.trim() === '23:59') {
      stageIssues.push({
        code: 'SYNTHETIC_2359_TIMESTAMP',
        severity: 'warning',
        message: `Stage ${idx + 1}: Arrival time is recorded as 23:59. Verify that this is the actual arrival time and not an internal midnight marker.`,
        field: 'arrivalTime',
        rowIndex: idx,
      });
    }

    // Conflicting return timestamp (Test 16)
    if (s.alternateArrivalTime && s.arrivalTime && s.alternateArrivalTime.trim() !== s.arrivalTime.trim()) {
      stageIssues.push({
        code: 'CONFLICTING_RETURN_TIME',
        severity: 'error',
        message: `Stage ${idx + 1}: Conflicting arrival/return times (${s.arrivalTime} vs ${s.alternateArrivalTime}). Submit supporting proof before finalizing claim.`,
        field: 'arrivalTime',
        rowIndex: idx,
        resolution: 'Confirm the single authoritative arrival/return timestamp from ticket/duty slip.',
      });
    }

    // Order vs ticket destination mismatch (Test 17)
    if (s.orderDestination && s.ticketDestination && normStation(s.orderDestination) !== normStation(s.ticketDestination)) {
      stageIssues.push({
        code: 'DESTINATION_MISMATCH',
        severity: 'warning',
        message: `Stage ${idx + 1}: Travel order destination (${s.orderDestination}) does not match ticket destination (${s.ticketDestination}). Requires verification before finalizing.`,
        field: 'ticketDestination',
        rowIndex: idx,
        resolution: 'Verify diversion/permission order or correct the destination field.',
      });
    }

    // Duplicate TA ticket claim check (Test 18)
    if (s.ticketNo && s.ticketAmount && s.ticketAmount > 0) {
      const tDate = parseIndiaDate(s.departureDate)?.iso || s.departureDate;
      const tKey = `${String(s.ticketNo).trim().toUpperCase()}|${tDate}|${Number(s.ticketAmount).toFixed(2)}`;
      if (seenTicketClaims.has(tKey)) {
        stageIssues.push({
          code: 'DUPLICATE_TA_TICKET_CLAIM',
          severity: 'warning',
          message: `Stage ${idx + 1}: Potential duplicate TA claim — Ticket #${s.ticketNo} (${tDate}, ₹${Number(s.ticketAmount).toFixed(2)}) matches Stage ${seenTicketClaims.get(tKey)! + 1}.`,
          field: 'ticketNo',
          rowIndex: idx,
          resolution: 'Confirm distinct journey or remove duplicate ticket claim.',
        });
      } else {
        seenTicketClaims.set(tKey, idx);
      }
    }

    // Cancelled travel order check (Test 22)
    if (s.orderCancelled) {
      stageIssues.push({
        code: 'CANCELLED_ORDER_VERIFICATION_REQUIRED',
        severity: 'warning',
        message: `Stage ${idx + 1}: Travel order is cancelled — submitted expenses (ticket/hotel) are NOT auto-approved and require refund/cancellation rule verification.`,
        rowIndex: idx,
      });
    }

    // Accommodation & missing hotel bill checks (Tests 9 & 27)
    if (s.accommodationType === 'station_wait') {
      overnightStayCount += 1;
      stageIssues.push({
        code: 'HOTEL_BILL_MISSING',
        severity: 'warning',
        message: `Stage ${idx + 1}: Overnight waiting at station recorded with no hotel bill — do not auto-accept lodging expenses.`,
        rowIndex: idx,
      });
    } else if (s.accommodationType === 'hotel') {
      overnightStayCount += 1;
      if (s.hotelBillAttached === false && (s.hotelAmount ?? 0) > 0) {
        stageIssues.push({
          code: 'HOTEL_BILL_MISSING',
          severity: 'warning',
          message: `Stage ${idx + 1}: Hotel expense (₹${s.hotelAmount}) has no bill attached.`,
          rowIndex: idx,
        });
      }
      stageIssues.push({
        code: 'ACCOMMODATION_RULE_VERIFICATION',
        severity: 'warning',
        message: `Stage ${idx + 1}: Hotel stay (₹${s.hotelAmount ?? 0}) requires receipt & level-wise eligibility verification.`,
        rowIndex: idx,
      });
    } else if (s.accommodationType === 'railway_rest_house' || s.accommodationType === 'free_departmental') {
      overnightStayCount += 1;
      stageIssues.push({
        code: 'ACCOMMODATION_RULE_VERIFICATION',
        severity: 'warning',
        message: `Stage ${idx + 1}: ${s.accommodationType === 'free_departmental' ? 'Free departmental accommodation' : 'Railway rest house'} recorded — verify applicable DA/lodging rule without guessing deduction.`,
        rowIndex: idx,
      });
    }

    // Private stay/work warning (Tests 23 & 26)
    if (s.isPrivate || stageType === 'private') {
      stageIssues.push({
        code: 'PRIVATE_PERIOD_EXCLUDED',
        severity: 'warning',
        message: `Stage ${idx + 1}: Marked as private/personal period (${s.from}–${s.to}). Excluded from official work & auto-DA.`,
        rowIndex: idx,
      });
    }

    const depParsedDate = parseIndiaDate(s.departureDate);
    const arrParsedDate = parseIndiaDate(s.arrivalDate);
    const depTimeMin = parseIndiaTime(s.departureTime);
    const arrTimeMin = parseIndiaTime(s.arrivalTime);

    if (!s.isCancelled) {
      if (!depParsedDate || depTimeMin === null) {
        stageIssues.push({
          code: 'INVALID_DEPARTURE_TIMESTAMP',
          severity: 'error',
          message: `Stage ${idx + 1}: Invalid or missing departure date/time (${s.departureDate} ${s.departureTime}).`,
          field: 'departureDate',
          rowIndex: idx,
        });
      }
      if (!arrParsedDate || arrTimeMin === null) {
        stageIssues.push({
          code: 'INVALID_ARRIVAL_TIMESTAMP',
          severity: 'error',
          message: `Stage ${idx + 1}: Invalid or missing arrival date/time (${s.arrivalDate} ${s.arrivalTime}).`,
          field: 'arrivalDate',
          rowIndex: idx,
        });
      }
    }

    const startMin = !s.isCancelled && depParsedDate && depTimeMin !== null ? toIstEpochMinutes(s.departureDate, s.departureTime) : null;
    const endMin = !s.isCancelled && arrParsedDate && arrTimeMin !== null ? toIstEpochMinutes(s.arrivalDate, s.arrivalTime) : null;

    let schedDepIso: string | null = null;
    let schedArrIso: string | null = null;
    let delayDepMin: number | null = null;

    if (s.scheduledDepartureDate && s.scheduledDepartureTime) {
      const sd = toIstEpochMinutes(s.scheduledDepartureDate, s.scheduledDepartureTime);
      if (sd !== null) {
        schedDepIso = istEpochMinutesToIso(sd);
        if (startMin !== null) delayDepMin = startMin - sd;
      }
    }
    if (s.scheduledArrivalDate && s.scheduledArrivalTime) {
      const sa = toIstEpochMinutes(s.scheduledArrivalDate, s.scheduledArrivalTime);
      if (sa !== null) schedArrIso = istEpochMinutesToIso(sa);
    }

    let duration: DurationBreakdown | null = null;
    let segments: CalendarDaySegment[] = [];

    if (startMin !== null && endMin !== null) {
      if (endMin < startMin) {
        stageIssues.push({
          code: 'CONTRADICTORY_TIMESTAMP',
          severity: 'error',
          message: `Stage ${idx + 1}: Arrival (${arrParsedDate?.display} ${s.arrivalTime}) is earlier than departure (${depParsedDate?.display} ${s.departureTime}). Please verify dates — the engine will not assume a next-day arrival.`,
          field: 'arrivalDate',
          rowIndex: idx,
          resolution: 'Correct the departure or arrival date/time so arrival is on or after departure.',
        });
      } else {
        const diff = endMin - startMin;
        duration = formatDurationHM(diff);
        segments = splitJourneyIntoCalendarDays(startMin, endMin);
        if (stageType === 'travel') totalTravelMin += diff;
        if (stageType === 'private') totalPrivateMin += diff;
        if (stageType === 'work') totalOfficialWorkMin += diff;

        for (const seg of segments) {
          const prev = perDayMeta.get(seg.dateIso) || {
            displayDate: seg.displayDate,
            intervals: [],
            segmentCount: 0,
            isLeapDay: seg.dateIso.endsWith('-02-29'),
            within8Km: Boolean(s.within8Km),
            onLeave: Boolean(s.onLeave || s.isPrivate || stageType === 'private'),
            freeBoarding: Boolean(s.freeBoarding),
            freeLodging: Boolean(s.freeLodging || s.accommodationType === 'free_departmental'),
          };
          if (!s.within8Km && !s.onLeave && !s.isPrivate && stageType !== 'private' && !s.orderCancelled) {
            prev.intervals.push([seg.startMinuteOfDay, seg.endMinuteOfDay]);
          }
          prev.segmentCount += 1;
          prev.within8Km = prev.within8Km && Boolean(s.within8Km);
          prev.onLeave = prev.onLeave && Boolean(s.onLeave || s.isPrivate || stageType === 'private');
          prev.freeBoarding = prev.freeBoarding || Boolean(s.freeBoarding);
          prev.freeLodging = prev.freeLodging || Boolean(s.freeLodging || s.accommodationType === 'free_departmental');
          perDayMeta.set(seg.dateIso, prev);
        }
      }
    }

    for (const issue of stageIssues) {
      if (issue.severity === 'error') errors.push(issue);
      else warnings.push(issue);
    }

    stages.push({
      index: idx,
      id: s.id,
      tripOrderId: s.tripOrderId,
      stageType,
      trainNo: s.trainNo,
      from: s.from,
      to: s.to,
      actualDepartureIso: startMin !== null ? istEpochMinutesToIso(startMin) : null,
      actualArrivalIso: endMin !== null ? istEpochMinutesToIso(endMin) : null,
      scheduledDepartureIso: schedDepIso,
      scheduledArrivalIso: schedArrIso,
      delayDepartureMinutes: delayDepMin,
      duration,
      segments,
      objectOfJourney: s.objectOfJourney,
      isCancelled: Boolean(s.isCancelled),
      orderCancelled: Boolean(s.orderCancelled),
      isPrivate: Boolean(s.isPrivate || stageType === 'private'),
      accommodationType: s.accommodationType,
      issues: stageIssues,
    });

    if (!s.isCancelled && startMin !== null && endMin !== null && endMin >= startMin) {
      stageBounds.push({ idx, start: startMin, end: endMin, stage: s, stageType });
    }
  }

  // Group stages into independent trips (split whenever employee returns to HQ)
  const sorted = [...stageBounds].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const waitingIntervals: TimelineEvaluationResult['waitingIntervals'] = [];
  const trips: TimelineEvaluationResult['trips'] = [];
  let totalWaitingMin = 0;

  // Check non-HQ origin on first stage (Test 21)
  if (hqNorm && sorted.length > 0 && normStation(sorted[0].stage.from) && normStation(sorted[0].stage.from) !== hqNorm) {
    warnings.push({
      code: 'NON_HQ_ORIGIN_VERIFICATION',
      severity: 'warning',
      message: `Journey starts at "${sorted[0].stage.from}" which differs from authorized Headquarter "${options.headquarter}". Verify entitlement & distance rules before accepting fare/TA.`,
      field: 'from',
      rowIndex: sorted[0].idx,
    });
  }

  let currentTripStages: typeof sorted = [];
  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    if (currentTripStages.length === 0) {
      currentTripStages.push(cur);
    } else {
      const prev = currentTripStages[currentTripStages.length - 1];
      const gapStart = prev.end!;
      const gapEnd = cur.start!;

      const prevReturnedToHq = Boolean(hqNorm && normStation(prev.stage.to) === hqNorm);
      const curStartsAtHq = Boolean(hqNorm && normStation(cur.stage.from) === hqNorm);

      if (gapEnd < gapStart) {
        errors.push({
          code: 'OVERLAPPING_STAGES',
          severity: 'error',
          message: `Stage ${cur.idx + 1} departs before Stage ${prev.idx + 1} arrives.`,
          rowIndex: cur.idx,
        });
      }

      if (prevReturnedToHq && curStartsAtHq) {
        // Independent trip separated by return to HQ — DO NOT merge!
        const first = currentTripStages[0];
        const last = currentTripStages[currentTripStages.length - 1];
        trips.push({
          tripIndex: trips.length,
          stageIndices: currentTripStages.map((x) => x.idx),
          startIso: istEpochMinutesToIso(first.start!),
          endIso: istEpochMinutesToIso(last.end!),
          totalElapsed: formatDurationHM(last.end! - first.start!),
        });
        currentTripStages = [cur];
        continue;
      }

      if (gapEnd > gapStart) {
        const gapMin = gapEnd - gapStart;
        const station = cur.stage.from || prev.stage.to;
        const sameCity = normStation(prev.stage.to) === normStation(cur.stage.from);
        const isConnectingTrain = Boolean(prev.stage.trainNo && cur.stage.trainNo && gapMin <= 240 && sameCity);
        const isLongUnexplainedGap = !sameCity || gapMin > 24 * 60;

        let classification: TimelineEvaluationResult['waitingIntervals'][number]['classification'] = 'waiting';
        if (isConnectingTrain) classification = 'waiting';
        else if (sameCity && gapMin <= 24 * 60) classification = 'destination_interval';
        else if (isLongUnexplainedGap) classification = 'unclassified_gap';

        waitingIntervals.push({
          afterStageIndex: prev.idx,
          beforeStageIndex: cur.idx,
          station,
          startIso: istEpochMinutesToIso(gapStart),
          endIso: istEpochMinutesToIso(gapEnd),
          duration: formatDurationHM(gapMin),
          classification,
        });
        totalWaitingMin += gapMin;

        // Add away-from-HQ waiting/destination intervals into daily coverage (no double count via unionMinutes)
        if (!prevReturnedToHq && !cur.stage.within8Km && !cur.stage.onLeave) {
          const gapSegs = splitJourneyIntoCalendarDays(gapStart, gapEnd);
          for (const seg of gapSegs) {
            const existing = perDayMeta.get(seg.dateIso) || {
              displayDate: seg.displayDate,
              intervals: [],
              segmentCount: 0,
              isLeapDay: seg.dateIso.endsWith('-02-29'),
              within8Km: false,
              onLeave: false,
              freeBoarding: false,
              freeLodging: false,
            };
            existing.intervals.push([seg.startMinuteOfDay, seg.endMinuteOfDay]);
            perDayMeta.set(seg.dateIso, existing);
          }
        }

        if (isLongUnexplainedGap) {
          warnings.push({
            code: 'MISSING_OFFICIAL_WORK_INFO',
            severity: 'warning',
            message: `Gap of ${formatDurationHM(gapMin).formatted} between Stage ${prev.idx + 1} (${prev.stage.to}) and Stage ${cur.idx + 1} (${cur.stage.from}) has no recorded official-work, halt, or transfer stage.`,
            rowIndex: cur.idx,
            resolution: 'Add the missing work/halt/connecting stage details instead of assuming continuous duty.',
          });
        }
      }

      currentTripStages.push(cur);
    }
  }

  if (currentTripStages.length > 0) {
    const first = currentTripStages[0];
    const last = currentTripStages[currentTripStages.length - 1];
    trips.push({
      tripIndex: trips.length,
      stageIndices: currentTripStages.map((x) => x.idx),
      startIso: istEpochMinutesToIso(first.start!),
      endIso: istEpochMinutesToIso(last.end!),
      totalElapsed: formatDurationHM(last.end! - first.start!),
    });
  }

  const totalElapsedMin = trips.reduce((sum, t) => sum + t.totalElapsed.totalMinutes, 0);

  const calendarDayTotals = Array.from(perDayMeta.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dateIso, info]) => {
      const eligibleMinutes = unionMinutes(info.intervals);
      return {
        dateIso,
        displayDate: info.displayDate,
        eligibleMinutes,
        eligibleDuration: formatDurationHM(eligibleMinutes),
        segmentCount: info.segmentCount,
        isLeapDay: info.isLeapDay,
        within8Km: info.within8Km,
        onLeave: info.onLeave,
        freeBoarding: info.freeBoarding,
        freeLodging: info.freeLodging,
      };
    });

  return {
    valid: errors.length === 0,
    stages,
    waitingIntervals,
    trips,
    calendarDayCount: calendarDayTotals.length,
    overnightStayCount,
    totalTravelDuration: formatDurationHM(totalTravelMin),
    totalWaitingDuration: formatDurationHM(totalWaitingMin),
    totalPrivateDuration: formatDurationHM(totalPrivateMin),
    totalOfficialWorkDuration: formatDurationHM(totalOfficialWorkMin),
    totalElapsedDuration: formatDurationHM(totalElapsedMin),
    calendarDayTotals,
    errors,
    warnings,
  };
}

export function extractPayLevelNumber(payLevel?: string | null): string | null {
  const m = String(payLevel || '').match(/\b(\d{1,2})\b/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return n >= 1 && n <= 18 ? String(n) : null;
}

export function resolveTaRuleForDate(
  travelDateIso: string | null,
  ruleTables: TaRuleTable[] = OFFICIAL_TA_RULE_TABLES
): TaRuleTable | null {
  if (!travelDateIso) return null;
  for (const table of ruleTables) {
    if (travelDateIso >= table.effectiveFrom && (!table.effectiveTo || travelDateIso <= table.effectiveTo)) {
      return table;
    }
  }
  return null;
}

export function getDailyTaBaseRate(payLevel?: string, effectiveDateIso = '2026-01-01'): number {
  const lvl = extractPayLevelNumber(payLevel);
  const rule = resolveTaRuleForDate(effectiveDateIso) || OFFICIAL_TA_RULE_TABLES[0];
  if (!lvl) return 625;
  return rule.payLevelDailyRates[lvl] ?? 625;
}

/**
 * Calculate Daily Allowance strictly from a configured rule table.
 * If effective rule, pay level rate, or slab is unavailable, returns
 * status: "RULE_VERIFICATION_REQUIRED" instead of fabricating an entitlement.
 */
export function calculateDailyAllowance(params: {
  travelDate: string;
  payLevel?: string | null;
  eligibleMinutes: number;
  within8Km?: boolean;
  onLeave?: boolean;
  freeBoarding?: boolean;
  freeLodging?: boolean;
  ruleTables?: TaRuleTable[];
}): DailyAllowanceResult {
  const parsedDate = parseIndiaDate(params.travelDate);
  const travelDateIso = parsedDate?.iso ?? null;
  const lvl = extractPayLevelNumber(params.payLevel);
  const eligibleDuration = formatDurationHM(params.eligibleMinutes);
  const table = resolveTaRuleForDate(travelDateIso, params.ruleTables ?? OFFICIAL_TA_RULE_TABLES);

  if (!table || !lvl || typeof table.payLevelDailyRates[lvl] !== 'number') {
    return {
      status: 'RULE_VERIFICATION_REQUIRED',
      message: 'RULE VERIFICATION REQUIRED',
      ruleId: table?.ruleId ?? null,
      ruleSource: table?.source ?? null,
      effectiveFrom: table?.effectiveFrom ?? null,
      slabSource: table?.slabSource ?? null,
      travelDateIso,
      payLevel: lvl ? `Level ${lvl}` : null,
      baseRate: null,
      eligibleMinutes: Math.max(0, Math.round(params.eligibleMinutes)),
      eligibleDuration,
      percentage: null,
      hospitalityFactor: 1,
      formula: 'RULE VERIFICATION REQUIRED (missing effective official rule or pay level rate)',
      amount: null,
    };
  }

  const baseRate = table.payLevelDailyRates[lvl];
  if (params.within8Km) {
    return {
      status: 'VERIFIED',
      message: 'Within 8 km of HQ — no TA admissible',
      ruleId: table.ruleId,
      ruleSource: table.source,
      effectiveFrom: table.effectiveFrom,
      slabSource: table.slabSource,
      travelDateIso,
      payLevel: `Level ${lvl}`,
      baseRate,
      eligibleMinutes: Math.max(0, Math.round(params.eligibleMinutes)),
      eligibleDuration,
      percentage: 0,
      hospitalityFactor: 1,
      formula: `₹${baseRate} × 0% (within 8 km of HQ) = ₹0.00`,
      amount: 0,
    };
  }
  if (params.onLeave) {
    return {
      status: 'VERIFIED',
      message: 'Leave day — no TA admissible',
      ruleId: table.ruleId,
      ruleSource: table.source,
      effectiveFrom: table.effectiveFrom,
      slabSource: table.slabSource,
      travelDateIso,
      payLevel: `Level ${lvl}`,
      baseRate,
      eligibleMinutes: Math.max(0, Math.round(params.eligibleMinutes)),
      eligibleDuration,
      percentage: 0,
      hospitalityFactor: 1,
      formula: `₹${baseRate} × 0% (on leave) = ₹0.00`,
      amount: 0,
    };
  }
  if (params.eligibleMinutes <= 0) {
    return {
      status: 'VERIFIED',
      message: 'Zero eligible absence duration',
      ruleId: table.ruleId,
      ruleSource: table.source,
      effectiveFrom: table.effectiveFrom,
      slabSource: table.slabSource,
      travelDateIso,
      payLevel: `Level ${lvl}`,
      baseRate,
      eligibleMinutes: 0,
      eligibleDuration,
      percentage: 0,
      hospitalityFactor: 1,
      formula: `₹${baseRate} × 0% (0 minutes) = ₹0.00`,
      amount: 0,
    };
  }

  const mins = Math.round(params.eligibleMinutes);
  const matchedSlab = table.absenceSlabs.find((slab) => {
    const okMin = slab.minMinutesExclusive === null || mins > slab.minMinutesExclusive;
    const okMax = slab.maxMinutesInclusive === null || mins <= slab.maxMinutesInclusive;
    return okMin && okMax;
  });

  if (!matchedSlab) {
    return {
      status: 'RULE_VERIFICATION_REQUIRED',
      message: 'RULE VERIFICATION REQUIRED',
      ruleId: table.ruleId,
      ruleSource: table.source,
      effectiveFrom: table.effectiveFrom,
      slabSource: table.slabSource,
      travelDateIso,
      payLevel: `Level ${lvl}`,
      baseRate,
      eligibleMinutes: mins,
      eligibleDuration,
      percentage: null,
      hospitalityFactor: 1,
      formula: `RULE VERIFICATION REQUIRED (no slab covers ${eligibleDuration.formatted})`,
      amount: null,
    };
  }

  const hospitalityFactor =
    params.freeBoarding && params.freeLodging ? 0.25 : params.freeBoarding || params.freeLodging ? 0.5 : 1;
  const rawAmt = baseRate * (matchedSlab.percentage / 100) * hospitalityFactor;
  const amount = round2(rawAmt);
  const hospText = hospitalityFactor < 1 ? ` × ${hospitalityFactor * 100}% (free boarding/lodging)` : '';

  return {
    status: 'VERIFIED',
    message: matchedSlab.label,
    ruleId: table.ruleId,
    ruleSource: table.source,
    effectiveFrom: table.effectiveFrom,
    slabSource: table.slabSource,
    travelDateIso,
    payLevel: `Level ${lvl}`,
    baseRate,
    eligibleMinutes: mins,
    eligibleDuration,
    percentage: matchedSlab.percentage,
    hospitalityFactor,
    formula: `₹${baseRate} × ${matchedSlab.percentage}%${hospText} = ₹${amount.toFixed(2)}`,
    amount,
  };
}

/**
 * Parse bill month ("2026-12" or "December 2026") without mutating profile.
 */
function parseBillMonthYear(raw?: string): { year: number; month: number } | null {
  if (!raw) return null;
  const s = String(raw).trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})$/);
  if (m) {
    const year = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    if (year >= 1900 && year <= 2200 && month >= 1 && month <= 12) return { year, month };
  }
  m = s.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (m) {
    const month = MONTH_NAMES[m[1].toLowerCase()];
    const year = parseInt(m[2], 10);
    if (month && year >= 1900 && year <= 2200) return { year, month };
  }
  return null;
}

export function validateBillMonthAlignment(
  monthYear: string | undefined,
  taRows: Array<{ date?: string }>,
  contingencyRows: Array<{ date?: string }>
): BillMonthCheckResult {
  const parsed = parseBillMonthYear(monthYear);
  const mismatches: BillMonthCheckResult['mismatches'] = [];
  const warnings: ValidationIssue[] = [];

  if (!parsed) {
    return { selectedMonthYear: monthYear || '', parsedYear: null, parsedMonth: null, mismatches, warnings };
  }

  const checkList = (rows: Array<{ date?: string }>, source: 'ta' | 'contingency') => {
    rows.forEach((r, idx) => {
      const pd = parseIndiaDate(r?.date);
      if (!pd) return;
      if (pd.year !== parsed.year || pd.month !== parsed.month) {
        const msg = `${source.toUpperCase()} row ${idx + 1} (${pd.display}) falls outside selected bill month ${String(parsed.month).padStart(2, '0')}/${parsed.year}.`;
        mismatches.push({
          source,
          rowIndex: idx,
          dateRaw: String(r?.date || ''),
          dateIso: pd.iso,
          message: msg,
        });
        warnings.push({
          code: 'BILL_MONTH_MISMATCH',
          severity: 'warning',
          message: msg,
          field: 'date',
          rowIndex: idx,
          resolution: 'Confirm if this row belongs in this claim period, or adjust the selected Month & Year / row date explicitly.',
        });
      }
    });
  };

  checkList(taRows, 'ta');
  checkList(contingencyRows, 'contingency');

  return {
    selectedMonthYear: monthYear || '',
    parsedYear: parsed.year,
    parsedMonth: parsed.month,
    mismatches,
    warnings,
  };
}

export function inferContingencyCategory(row: ValidatableContingencyRow): ContingencyCategory {
  const explicit = String(row.category || '').trim().toLowerCase();
  if (
    explicit === 'local_conveyance' ||
    explicit === 'fixed_office' ||
    explicit === 'lodging' ||
    explicit === 'other'
  ) {
    return explicit;
  }
  const text = String(row.particulars || '').toLowerCase();
  if (/(print|xerox|photocopy|stationery|stationary|postage|stamp|courier|envelope|binding|toner|paper|pen\b|register|folder)/.test(text)) {
    return 'fixed_office';
  }
  if (/(hotel|lodg|guest\s*house|retiring\s*room|stay|accommodation)/.test(text)) {
    return 'lodging';
  }
  if (/(auto|rickshaw|taxi|cab|uber|ola|scooter|bike|vehicle|conveyance|car\b|metro|bus\b|local)/.test(text)) {
    return 'local_conveyance';
  }
  return 'other';
}

export function validateContingencyItems(rawRows: ValidatableContingencyRow[]): ContingencyValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const auditLog: AuditLogEntry[] = [];
  const seenByReceipt = new Map<string, number>();
  const seenBySignature = new Map<string, number>();

  let rawTotal = 0;
  let uniqueVerifiedTotal = 0;
  let approvedTotal = 0;
  let pendingApprovalTotal = 0;
  let disputedTotal = 0;
  let duplicateTotal = 0;
  let duplicateCount = 0;

  const rows = rawRows.map((row, idx) => {
    const rowIssues: ValidationIssue[] = [];
    const numericAmount =
      typeof row.amount === 'number'
        ? row.amount
        : parseFloat(String(row.amount ?? '0').replace(/,/g, ''));
    const safeAmount = Number.isFinite(numericAmount) ? round2(numericAmount) : NaN;
    const inferredCategory = inferContingencyCategory(row);
    const pd = parseIndiaDate(row.date);
    let disputedAmount = 0;

    // Missing date check (Test 12)
    if (!pd) {
      rowIssues.push({
        code: 'MISSING_EXPENSE_DATE',
        severity: 'warning',
        message: `Contingency row ${idx + 1} (${row.particulars || 'Expense'}): Receipt date is missing or invalid. Flagged for date verification.`,
        field: 'date',
        rowIndex: idx,
      });
      auditLog.push({
        source: 'contingency',
        rowIndex: idx,
        code: 'MISSING_EXPENSE_DATE',
        originalValue: String(row.date || ''),
        reason: 'Missing or unparseable receipt date',
        status: 'pending_review',
      });
    }

    // Receipt vs Claimed Amount mismatch check (Test 25)
    if (row.receiptAmount !== undefined && row.receiptAmount !== '' && row.receiptAmount !== null) {
      const recNum =
        typeof row.receiptAmount === 'number'
          ? row.receiptAmount
          : parseFloat(String(row.receiptAmount).replace(/,/g, ''));
      if (Number.isFinite(recNum) && Number.isFinite(safeAmount) && Math.abs(recNum - safeAmount) > 0.01) {
        const diff = round2(Math.abs(recNum - safeAmount));
        disputedAmount = safeAmount;
        disputedTotal = round2(disputedTotal + safeAmount);
        rowIssues.push({
          code: 'RECEIPT_AMOUNT_MISMATCH',
          severity: 'warning',
          message: `Contingency row ${idx + 1} (${row.particulars}): Claimed ₹${safeAmount.toFixed(2)} vs Receipt ₹${round2(recNum).toFixed(2)} (difference ₹${diff.toFixed(2)}). Excluded from approved total until confirmed.`,
          field: 'amount',
          rowIndex: idx,
          resolution: 'Confirm actual payable amount against the uploaded receipt and record reason.',
        });
        auditLog.push({
          source: 'contingency',
          rowIndex: idx,
          code: 'RECEIPT_AMOUNT_MISMATCH',
          originalValue: safeAmount,
          detectedValue: round2(recNum),
          difference: diff,
          reason: `Claimed ₹${safeAmount.toFixed(2)} differs from receipt ₹${round2(recNum).toFixed(2)}`,
          status: 'excluded_from_approved',
        });
      }
    }

    // Budget / Approval Status check (Test 28)
    const approvalStatus = String(row.approvalStatus || '').trim().toLowerCase();
    const isUnapproved = approvalStatus === 'pending' || approvalStatus === 'unverified';
    if (isUnapproved) {
      rowIssues.push({
        code: 'BUDGET_APPROVAL_PENDING',
        severity: 'warning',
        message: `Contingency row ${idx + 1} (${row.particulars}, ₹${Number.isFinite(safeAmount) ? safeAmount.toFixed(2) : '?'}): Approval status is "${approvalStatus}". Not counted as approved yet.`,
        field: 'approvalStatus',
        rowIndex: idx,
      });
    }
    if (typeof row.budgetLimit === 'number' && Number.isFinite(safeAmount) && safeAmount > row.budgetLimit) {
      rowIssues.push({
        code: 'BUDGET_LIMIT_EXCEEDED',
        severity: 'warning',
        message: `Contingency row ${idx + 1} (${row.particulars}): ₹${safeAmount.toFixed(2)} exceeds budget limit ₹${row.budgetLimit.toFixed(2)}.`,
        field: 'budgetLimit',
        rowIndex: idx,
      });
    }

    if (!Number.isFinite(safeAmount) || safeAmount < 0) {
      rowIssues.push({
        code: 'INVALID_CONTINGENCY_AMOUNT',
        severity: 'error',
        message: `Contingency row ${idx + 1}: Invalid or negative amount (${row.amount}).`,
        field: 'amount',
        rowIndex: idx,
      });
    }

    if (!String(row.particulars || '').trim() || String(row.particulars || '').trim() === '-') {
      rowIssues.push({
        code: 'MISSING_CONTINGENCY_PARTICULARS',
        severity: 'warning',
        message: `Contingency row ${idx + 1}: Description/particulars is blank.`,
        field: 'particulars',
        rowIndex: idx,
      });
    }

    // Distance/rate validation applies ONLY to local_conveyance when KM is supplied
    const kmNum = row.km !== undefined && row.km !== '' && row.km !== null ? parseFloat(String(row.km)) : NaN;
    const rateNum = row.rate !== undefined && row.rate !== '' && row.rate !== null ? parseFloat(String(row.rate)) : NaN;
    if (inferredCategory === 'local_conveyance' && Number.isFinite(kmNum) && kmNum < 0) {
      rowIssues.push({
        code: 'INVALID_KM',
        severity: 'error',
        message: `Contingency row ${idx + 1}: KM cannot be negative.`,
        field: 'km',
        rowIndex: idx,
      });
    }
    if (inferredCategory === 'local_conveyance' && Number.isFinite(kmNum) && Number.isFinite(rateNum) && kmNum > 0 && rateNum > 0 && Number.isFinite(safeAmount)) {
      const expected = round2(kmNum * rateNum);
      if (Math.abs(expected - safeAmount) > 1) {
        rowIssues.push({
          code: 'KM_RATE_AMOUNT_MISMATCH',
          severity: 'warning',
          message: `Contingency row ${idx + 1}: ${kmNum} km × ₹${rateNum}/km = ₹${expected.toFixed(2)}, but amount is ₹${safeAmount.toFixed(2)}.`,
          field: 'amount',
          rowIndex: idx,
        });
      }
    }

    // Duplicate detection — flags for review WITHOUT deleting row
    let isSuspectedDuplicate = false;
    let duplicateOfIndex: number | null = null;
    const receiptNorm = String(row.receiptNo || '').trim().toUpperCase();
    const partNorm = String(row.particulars || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const amtKey = Number.isFinite(safeAmount) ? safeAmount.toFixed(2) : 'NaN';

    if (receiptNorm) {
      const rKey = `${receiptNorm}|${amtKey}`;
      if (seenByReceipt.has(rKey)) {
        isSuspectedDuplicate = true;
        duplicateOfIndex = seenByReceipt.get(rKey)!;
      } else {
        seenByReceipt.set(rKey, idx);
      }
    }

    if (!isSuspectedDuplicate && pd && partNorm && Number.isFinite(safeAmount) && safeAmount > 0) {
      const sigKey = `${pd.iso}|${partNorm}|${amtKey}`;
      if (seenBySignature.has(sigKey)) {
        isSuspectedDuplicate = true;
        duplicateOfIndex = seenBySignature.get(sigKey)!;
      } else {
        seenBySignature.set(sigKey, idx);
      }
    }

    if (isSuspectedDuplicate) {
      duplicateCount += 1;
      duplicateTotal = round2(duplicateTotal + (Number.isFinite(safeAmount) ? safeAmount : 0));
      rowIssues.push({
        code: 'DUPLICATE_CONTINGENCY_RECEIPT',
        severity: 'warning',
        message: `Contingency row ${idx + 1} (${row.particulars}, ₹${Number.isFinite(safeAmount) ? safeAmount.toFixed(2) : '?'}) appears to duplicate row ${(duplicateOfIndex ?? 0) + 1}${receiptNorm ? ` (Receipt #${receiptNorm})` : ''}. Flagged for review.`,
        field: 'receiptNo',
        rowIndex: idx,
        resolution: 'Verify whether this is a separate legitimate expense or remove the duplicate copy before finalizing.',
      });
      auditLog.push({
        source: 'contingency',
        rowIndex: idx,
        code: 'DUPLICATE_CONTINGENCY_RECEIPT',
        originalValue: Number.isFinite(safeAmount) ? safeAmount : 0,
        reason: `Potential duplicate of row ${(duplicateOfIndex ?? 0) + 1}${receiptNorm ? ` (Receipt #${receiptNorm})` : ''}`,
        status: 'pending_review',
      });
    } else if (Number.isFinite(safeAmount)) {
      uniqueVerifiedTotal = round2(uniqueVerifiedTotal + safeAmount);
      if (disputedAmount > 0 || isUnapproved) {
        pendingApprovalTotal = round2(pendingApprovalTotal + safeAmount);
      } else {
        approvedTotal = round2(approvedTotal + safeAmount);
      }
    }

    if (Number.isFinite(safeAmount)) {
      rawTotal = round2(rawTotal + safeAmount);
    }

    for (const issue of rowIssues) {
      if (issue.severity === 'error') errors.push(issue);
      else warnings.push(issue);
    }

    return {
      ...row,
      parsedDateIso: pd?.iso ?? null,
      inferredCategory,
      numericAmount: Number.isFinite(safeAmount) ? safeAmount : 0,
      disputedAmount,
      isSuspectedDuplicate,
      duplicateOfIndex,
      issues: rowIssues,
    };
  });

  return {
    rows,
    rawTotal,
    uniqueVerifiedTotal,
    approvedTotal,
    pendingApprovalTotal,
    disputedTotal,
    duplicateTotal,
    duplicateCount,
    auditLog,
    errors,
    warnings,
  };
}

/**
 * Indian currency number to words (Rupees & exact Paise — NEVER rounds ₹187.50 to 188!).
 */
export function numberToWords(num: number): string {
  if (!Number.isFinite(num)) return 'Zero Only';
  const rounded = round2(Math.abs(num));
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Zero Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (x: number) => {
    if (x === 0) return '';
    if (x < 20) return ones[x];
    const t = Math.floor(x / 10);
    const o = x % 10;
    return `${tens[t]}${o ? ` ${ones[o]}` : ''}`;
  };

  const threeDigits = (x: number) => {
    if (x === 0) return '';
    const h = Math.floor(x / 100);
    const r = x % 100;
    const hPart = h ? `${ones[h]} Hundred` : '';
    const rPart = r ? twoDigits(r) : '';
    if (hPart && rPart) return `${hPart} ${rPart}`;
    return hPart || rPart;
  };

  const intToWords = (val: number): string => {
    let remaining = val;
    const parts: string[] = [];

    const crore = Math.floor(remaining / 10000000);
    remaining %= 10000000;
    if (crore) parts.push(`${twoDigits(crore)} Crore`);

    const lakh = Math.floor(remaining / 100000);
    remaining %= 100000;
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);

    const thousand = Math.floor(remaining / 1000);
    remaining %= 1000;
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);

    const hundredPart = threeDigits(remaining);
    if (hundredPart) parts.push(hundredPart);

    return parts.join(' ').replace(/\s+/g, ' ').trim();
  };

  if (paise === 0) {
    return `${intToWords(rupees)} Only`;
  }
  const paiseWords = `${twoDigits(paise)} Paise`;
  if (rupees === 0) {
    return `${paiseWords} Only`;
  }
  return `${intToWords(rupees)} Rupees and ${paiseWords} Only`;
}

/**
 * Single authoritative calculation path shared by UI, API, DB persistence, Excel & PDF exports.
 */
export function calculateAuthoritativeBillSummary(input: {
  profile?: { payLevel?: string; monthYear?: string };
  taRows?: Array<{
    date?: string;
    departureTime?: string;
    arrivalTime?: string;
    absenceHours?: number;
    taPercentage?: string;
    amount?: number | string;
    from?: string;
    to?: string;
  }>;
  contingencyRows?: ValidatableContingencyRow[];
  eligibleJourneyExpenses?: number;
  taAdvance?: number;
  previousPayments?: number;
  otherAdjustments?: number;
}): AuthoritativeBillSummary {
  const taRows = Array.isArray(input.taRows) ? input.taRows : [];
  const contRows = Array.isArray(input.contingencyRows) ? input.contingencyRows : [];
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const toFinite = (v: unknown) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? '0').replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  const eligibleJourneyExpenses = round2(Math.max(0, toFinite(input.eligibleJourneyExpenses)));
  const taAdvance = round2(Math.max(0, toFinite(input.taAdvance)));
  const previousPayments = round2(Math.max(0, toFinite(input.previousPayments)));
  const otherAdjustments = round2(Math.max(0, toFinite(input.otherAdjustments)));

  // Determine applicable official rule from first valid TA row date (or fallback to 2026-01-01 preview metadata)
  const firstValidTaDate = taRows.map((r) => parseIndiaDate(r?.date)).find((d) => Boolean(d)) ?? null;
  const ruleDateIso = firstValidTaDate?.iso ?? null;
  const lvl = extractPayLevelNumber(input.profile?.payLevel);
  const matchedRule = ruleDateIso ? resolveTaRuleForDate(ruleDateIso) : OFFICIAL_TA_RULE_TABLES[0];
  const ruleStatus: 'VERIFIED' | 'RULE_VERIFICATION_REQUIRED' =
    matchedRule && lvl && typeof matchedRule.payLevelDailyRates[lvl] === 'number'
      ? 'VERIFIED'
      : 'RULE_VERIFICATION_REQUIRED';

  const baseRate =
    matchedRule && lvl && typeof matchedRule.payLevelDailyRates[lvl] === 'number'
      ? matchedRule.payLevelDailyRates[lvl]
      : null;

  if (ruleDateIso && ruleStatus === 'RULE_VERIFICATION_REQUIRED') {
    warnings.push({
      code: 'RULE_VERIFICATION_REQUIRED',
      severity: 'warning',
      message: `RULE VERIFICATION REQUIRED: No verified Railway Board TA rule found for date ${firstValidTaDate?.display} and Pay Level "${input.profile?.payLevel || 'unset'}".`,
    });
  }

  let taTotal = 0;
  const rowBreakdowns: AuthoritativeBillSummary['rowBreakdowns'] = [];

  taRows.forEach((r, idx) => {
    const rawAmt = typeof r.amount === 'number' ? r.amount : parseFloat(String(r.amount ?? '0').replace(/,/g, ''));
    const safeAmt = Number.isFinite(rawAmt) ? round2(rawAmt) : NaN;
    if (!Number.isFinite(safeAmt) || safeAmt < 0) {
      errors.push({
        code: 'INVALID_TA_AMOUNT',
        severity: 'error',
        message: `TA row ${idx + 1}: Invalid or negative amount (${r.amount}).`,
        field: 'amount',
        rowIndex: idx,
      });
    } else {
      taTotal = round2(taTotal + safeAmt);
    }

    if (String(r.arrivalTime || '').trim() === '23:59') {
      warnings.push({
        code: 'SYNTHETIC_2359_TIMESTAMP',
        severity: 'warning',
        message: `TA row ${idx + 1}: Arrival time is 23:59 — confirm this is the actual time, not an internal day-boundary marker.`,
        field: 'arrivalTime',
        rowIndex: idx,
      });
    }

    const pd = parseIndiaDate(r.date);
    const hrs = toFinite(r.absenceHours);
    const pct = String(r.taPercentage || '').trim();
    const rowRule = pd ? resolveTaRuleForDate(pd.iso) : matchedRule;
    const rowRate = rowRule && lvl ? rowRule.payLevelDailyRates[lvl] ?? null : null;

    rowBreakdowns.push({
      rowIndex: idx,
      date: String(r.date || ''),
      parsedDateIso: pd?.iso ?? null,
      departureTime: String(r.departureTime || '-'),
      arrivalTime: String(r.arrivalTime || '-'),
      amount: Number.isFinite(safeAmt) ? safeAmt : 0,
      taPercentage: pct || '0%',
      absenceHours: hrs,
      ruleStatus: rowRule && rowRate !== null ? 'VERIFIED' : 'RULE_VERIFICATION_REQUIRED',
      formula:
        rowRate !== null
          ? `Base ₹${rowRate} × ${pct || '0%'} (${rowRule!.ruleId}) → ₹${(Number.isFinite(safeAmt) ? safeAmt : 0).toFixed(2)}`
          : 'RULE VERIFICATION REQUIRED',
    });
  });

  // Contingency validation + duplicate detection
  const contCheck = validateContingencyItems(contRows);
  errors.push(...contCheck.errors);
  warnings.push(...contCheck.warnings);

  // Same-day TA + local conveyance head check (Test 13)
  const taDateSet = new Set(taRows.map((r) => parseIndiaDate(r?.date)?.iso).filter(Boolean));
  contCheck.rows.forEach((cr, idx) => {
    if (cr.inferredCategory === 'local_conveyance' && cr.parsedDateIso && taDateSet.has(cr.parsedDateIso)) {
      warnings.push({
        code: 'VERIFY_CONVEYANCE_HEAD',
        severity: 'warning',
        message: `Contingency row ${idx + 1} (${cr.particulars}, ₹${cr.numericAmount.toFixed(2)}) is local conveyance on the same day as a TA claim (${cr.date}). Verify it is claimed under the correct head and not double-counted in TA.`,
        field: 'category',
        rowIndex: idx,
      });
    }
  });

  // Bill month alignment check (never modifies profile.monthYear)
  const monthCheck = validateBillMonthAlignment(input.profile?.monthYear, taRows, contRows);
  warnings.push(...monthCheck.warnings);

  const contingencyTotal = contCheck.rawTotal;
  const contingencyUniqueTotal = contCheck.uniqueVerifiedTotal;
  const grossEligibleTotal = round2(eligibleJourneyExpenses + taTotal + contingencyTotal);
  const totalDeductions = round2(taAdvance + previousPayments + otherAdjustments);
  const netPayable = round2(Math.max(0, grossEligibleTotal - totalDeductions));
  const recoveryAmount = round2(Math.max(0, totalDeductions - grossEligibleTotal));

  const duplicateReceipts = contCheck.rows
    .map((r, idx) =>
      r.isSuspectedDuplicate
        ? {
            rowIndex: idx,
            duplicateOfIndex: r.duplicateOfIndex ?? 0,
            date: String(r.date || ''),
            particulars: String(r.particulars || ''),
            receiptNo: r.receiptNo,
            amount: r.numericAmount,
          }
        : null
    )
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return {
    taTotal,
    taAmountInWords: numberToWords(taTotal),
    contingencyTotal,
    contingencyUniqueTotal,
    approvedContingencyTotal: contCheck.approvedTotal,
    pendingContingencyTotal: contCheck.pendingApprovalTotal,
    disputedContingencyTotal: contCheck.disputedTotal,
    contingencyAmountInWords: numberToWords(contingencyTotal),
    auditLog: contCheck.auditLog,
    eligibleJourneyExpenses,
    grossEligibleTotal,
    grossTotalInWords: numberToWords(grossEligibleTotal),
    taAdvance,
    previousPayments,
    otherAdjustments,
    totalDeductions,
    netPayable,
    netPayableInWords: numberToWords(netPayable),
    recoveryAmount,
    recoveryAmountInWords: numberToWords(recoveryAmount),
    ruleMetadata: {
      status: ruleStatus,
      ruleId: matchedRule?.ruleId ?? null,
      ruleSource: matchedRule?.source ?? null,
      effectiveFrom: matchedRule?.effectiveFrom ?? null,
      payLevel: lvl ? `Level ${lvl}` : null,
      baseRate,
    },
    validation: {
      valid: errors.length === 0,
      hasErrors: errors.length > 0,
      hasWarnings: warnings.length > 0,
      requiresConfirmation: warnings.length > 0,
      errors,
      warnings,
      periodMismatches: monthCheck.mismatches,
      duplicateReceipts,
    },
    rowBreakdowns,
  };
}

export interface RecomputableTaRow {
  date?: string;
  arrivalDate?: string;
  trainNo?: string;
  departureTime?: string;
  arrivalTime?: string;
  from?: string;
  to?: string;
  absenceHours?: number;
  baseRate?: number;
  taPercentage?: string;
  amount?: number;
  objectOfJourney?: string;
  within8Km?: boolean;
  onLeave?: boolean;
  freeBoarding?: boolean;
  freeLodging?: boolean;
  isPrivate?: boolean;
}

/**
 * Deterministic HQ-Absence Recalculator for TA rows (fixes LLM single-leg hour bugs!).
 * Example (Test 1):
 *   Row 1: 05/01/2027 06:00 → 10:30 Bhavnagar → Ahmedabad
 *   Row 2: 05/01/2027 16:00 → 20:30 Ahmedabad → Bhavnagar
 *   Total HQ absence on 05/01/2027 = 06:00 to 20:30 = 870 min = 14.50 hrs → 100% (₹625)!
 *   Row 1 carries 0% / ₹0, Row 2 carries 14.5 hrs / 100% / ₹625!
 *
 * Also splits independent trips whenever employee returns to HQ (Test 10: 8h & 7h separate),
 * preserves pure halt rows (`200%`, `300%`, `Night Stay @ ...`), and never invents 23:59.
 */
/**
 * Canonical Indian Railways station code → city name map so short HQ codes
 * like "BVP"/"BVC", "ADI", "BRC", "JP", "NDLS", "BCT" always match full station names
 * when splitting independent round trips returning to Headquarters.
 */
const STATION_CODE_TO_CANONICAL: Record<string, string> = {
  bvp: 'bhavnagar', bvc: 'bhavnagar', bvpt: 'bhavnagar', bvw: 'bhavnagar',
  adi: 'ahmedabad', sbic: 'ahmedabad',
  brc: 'vadodara', brcy: 'vadodara',
  st: 'surat', udn: 'surat',
  rjt: 'rajkot',
  btd: 'botad',
  jam: 'jamnagar', pbr: 'porbandar', vrl: 'veraval', gimb: 'gandhidham',
  bct: 'mumbai', mmct: 'mumbai', bdts: 'mumbai', csmt: 'mumbai', cstm: 'mumbai',
  dr: 'mumbai', ltt: 'mumbai', ccg: 'mumbai', ddr: 'mumbai', bvi: 'mumbai',
  pune: 'pune', kyn: 'kalyan', sur: 'solapur', bsl: 'bhusaval', ngp: 'nagpur',
  jp: 'jaipur', djp: 'jaipur', ggt: 'jaipur',
  aii: 'ajmer', ju: 'jodhpur', bkn: 'bikaner',
  udr: 'udaipur', udz: 'udaipur', cor: 'chittorgarh', swm: 'sawai madhopur',
  kota: 'kota', dknt: 'kota',
  ndls: 'delhi', dli: 'delhi', nzm: 'delhi', anvt: 'delhi', dee: 'delhi',
  mtj: 'mathura', agc: 'agra', af: 'agra',
  lko: 'lucknow', ljn: 'lucknow',
  ald: 'prayagraj', pryj: 'prayagraj', cnb: 'kanpur', bsb: 'varanasi', gkp: 'gorakhpur',
  mb: 'moradabad', bly: 'bareilly', ddn: 'dehradun', hw: 'haridwar',
  cdg: 'chandigarh', umb: 'ambala', asr: 'amritsar', jat: 'jammu', ldh: 'ludhiana',
  jhs: 'jhansi', vglj: 'jhansi', gwl: 'gwalior',
  bpl: 'bhopal', rkmp: 'bhopal', hbj: 'bhopal', et: 'itarsi',
  jbp: 'jabalpur', sta: 'satna', rte: 'ratlam', rtm: 'ratlam', ujn: 'ujjain', indb: 'indore',
  pnbe: 'patna', rjpb: 'patna', dnr: 'patna',
  ddu: 'mughalsarai', mgs: 'mughalsarai', gaya: 'gaya', bju: 'barauni',
  dhn: 'dhanbad', rnc: 'ranchi', tata: 'tatanagar',
  hwh: 'kolkata', sdah: 'kolkata', koaa: 'kolkata', shm: 'kolkata', src: 'kolkata',
  grc: 'kolkata', kgp: 'kharagpur', asn: 'asansol', njp: 'new jalpaiguri',
  ghy: 'guwahati', bbs: 'bhubaneswar', ctc: 'cuttack', puri: 'puri', vskp: 'visakhapatnam',
  bsp: 'bilaspur', r: 'raipur', durg: 'durg',
  bza: 'vijayawada', sc: 'hyderabad', hyb: 'hyderabad', kcg: 'hyderabad', tpty: 'tirupati',
  mas: 'chennai', ms: 'chennai', tbm: 'chennai',
  sbc: 'bengaluru', ypr: 'bengaluru', smvb: 'bengaluru', mys: 'mysuru', ubl: 'hubballi',
  cbe: 'coimbatore', mdu: 'madurai', tpj: 'tiruchirappalli',
  tvc: 'thiruvananthapuram', ers: 'ernakulam', ern: 'ernakulam', clt: 'kozhikode', maq: 'mangaluru',
};

export function recomputeTaBillFromTimestamps<T extends RecomputableTaRow>(
  rawRows: T[],
  profile?: { headquarter?: string; payLevel?: string },
  options?: { sourceText?: string; hasAttachments?: boolean }
): T[] {
  if (!Array.isArray(rawRows) || rawRows.length === 0) return [];

  const normalizeHqStation = (s?: string): string => {
    const raw = normStation(s);
    if (!raw || raw === '-') return '';
    // Check if parenthesized station code exists, e.g. "Bhavnagar (BVP)"
    const parenCode = raw.match(/\(([a-z]{2,5})\)/i)?.[1]?.toLowerCase();
    const withoutParen = raw.replace(/\([^)]*\)/g, ' ');
    const cleaned = withoutParen
      .replace(
        /\b(?:hq|head\s*quarters?|headquarters|railway|workshop|jn|junction|station|stn|central|terminus|cantt|cantonment|city|town)\b/gi,
        ' '
      )
      .replace(/[^a-z0-9\s]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned && STATION_CODE_TO_CANONICAL[cleaned]) {
      return STATION_CODE_TO_CANONICAL[cleaned];
    }
    if (parenCode && STATION_CODE_TO_CANONICAL[parenCode]) {
      return STATION_CODE_TO_CANONICAL[parenCode];
    }
    if (cleaned) return cleaned;
    const rawCompact = raw.replace(/[^a-z0-9]/gi, '').toLowerCase();
    return STATION_CODE_TO_CANONICAL[rawCompact] || raw;
  };

  const isStationMatchingHq = (
    stationRaw: string | undefined,
    hqCanon: string,
    objectOfJourney?: string,
    direction?: 'from' | 'to'
  ): boolean => {
    if (direction === 'to' && /\breturn(?:ed|ing)?\s+to\s+hq\b/i.test(String(objectOfJourney || ''))) {
      return true;
    }
    if (!hqCanon) return false;
    const st = normalizeHqStation(stationRaw);
    if (!st) return false;
    if (st === hqCanon) return true;
    // Allow multi-word partial match (e.g. "bhavnagar terminus" vs "bhavnagar")
    if (hqCanon.length >= 4 && st.length >= 4) {
      if (st.startsWith(`${hqCanon} `) || hqCanon.startsWith(`${st} `)) return true;
    }
    return false;
  };

  let hqBase = normalizeHqStation(profile?.headquarter);
  const srcCompact = options?.sourceText ? options.sourceText.toLowerCase().replace(/\s+/g, '') : '';
  const dummyTrainRe = /^(?:EX-\d+|12345|12346|00000|11111|99999|T\d+|TRAIN\d*)$/i;

  // Clone and clean stray quotes + dummy/hallucinated train numbers
  const rows: T[] = rawRows.map((r) => {
    const trainStr = String(r.trainNo || '').replace(/["'`\\]+/g, '').trim();
    let cleanedTrain = trainStr;
    if (!cleanedTrain || cleanedTrain === '-' || dummyTrainRe.test(cleanedTrain)) {
      cleanedTrain = '-';
    } else if (!options?.hasAttachments && srcCompact) {
      const candidate = cleanedTrain.toLowerCase().replace(/\s+/g, '');
      const digitsOnly = candidate.replace(/\D/g, '');
      const foundInSource = srcCompact.includes(candidate) || (digitsOnly.length >= 4 && srcCompact.includes(digitsOnly));
      if (!foundInSource) {
        cleanedTrain = '-';
      }
    }
    return { ...r, trainNo: cleanedTrain };
  });

  const isConsolidatedHaltRow = (r: T) => {
    const pct = String(r.taPercentage || '');
    return /\b(?:200|300|400|500|600)%/.test(pct);
  };

  const rowCombinedText = (r: T) =>
    `${String(r.from || '')} ${String(r.to || '')} ${String(r.objectOfJourney || '')}`;

  const isWithin8KmRow = (r: T) =>
    Boolean(r.within8Km) ||
    /\b(?:within\s*8\s*km|under\s*8\s*km|<\s*8\s*km|8\s*km\s*rule|below\s*8\s*km)\b/i.test(rowCombinedText(r));

  const isFreeBoardingRow = (r: T) =>
    Boolean(r.freeBoarding) ||
    /\bfree\s+boarding\b|\bboarding\s*(?:&|and)\s*lodging\b/i.test(rowCombinedText(r));

  const isFreeLodgingRow = (r: T) =>
    Boolean(r.freeLodging) ||
    /\bfree\s+lodging\b|\bboarding\s*(?:&|and)\s*lodging\b/i.test(rowCombinedText(r));

  const isLeaveRow = (r: T) => {
    if (Boolean(r.onLeave)) return true;
    const text = rowCombinedText(r);
    return (
      /\b(?:casual\s*leave|sick\s*leave|on\s*leave|leave\s*on\s*tour|cl\s+on\s+tour|rh\s+on\s+tour|lap\s+on\s+tour|lhap\s+on\s+tour)\b/i.test(text) ||
      /\b(?:leave|\bcl\b|\brh\b|\bsick\b)\b/i.test(String(r.from || ''))
    );
  };

  const isPureHaltRow = (r: T) => {
    const depRaw = String(r.departureTime || '').trim();
    const arrRaw = String(r.arrivalTime || '').trim();
    const noTimes = (!depRaw || depRaw === '-') && (!arrRaw || arrRaw === '-');
    return noTimes || isConsolidatedHaltRow(r);
  };

  interface TimedRow {
    idx: number;
    row: T;
    depMin: number;
    arrMin: number;
    depDateIso: string;
    arrDateIso: string;
    isSplitEnd: boolean;
  }

  const timed: TimedRow[] = [];
  const untouchedHaltIndices = new Set<number>();

  rows.forEach((r, idx) => {
    if (isPureHaltRow(r)) {
      untouchedHaltIndices.add(idx);
      // Recompute pure halt row amount from payLevel/date rule when percentage is present
      const pctMatch = String(r.taPercentage || '').match(/(\d+(?:\.\d+)?)\s*%/);
      const parsedDate = parseIndiaDate(r.date);
      if (pctMatch && parsedDate) {
        const pctNum = parseFloat(pctMatch[1]);
        const lvl = extractPayLevelNumber(profile?.payLevel);
        const rule = resolveTaRuleForDate(parsedDate.iso);
        const rate = rule && lvl ? rule.payLevelDailyRates[lvl] : undefined;
        if (rate !== undefined && Number.isFinite(pctNum)) {
          const isZero = isLeaveRow(r) || isWithin8KmRow(r) || pctNum === 0;
          rows[idx] = {
            ...r,
            baseRate: rate,
            taPercentage: isZero ? '0%' : r.taPercentage,
            amount: isZero ? 0 : round2(rate * (pctNum / 100)),
          };
        }
      }
      return;
    }

    const depDate = parseIndiaDate(r.date);
    const arrDate = parseIndiaDate(r.arrivalDate || r.date);
    const depTimeRaw = String(r.departureTime || '').trim();
    const arrTimeRaw = String(r.arrivalTime || '').trim();
    const depTime = parseIndiaTime(depTimeRaw);
    const arrTime = parseIndiaTime(arrTimeRaw);

    if (!depDate) return;

    // Midnight-split start leg: "22:40" -> "-" (internal day boundary at 24:00, never writing 23:59)
    if (depTime !== null && (arrTimeRaw === '-' || arrTime === null)) {
      const depMin = toIstEpochMinutes(depDate.iso, depTimeRaw);
      const dayEndMin = toIstEpochMinutes(depDate.iso, '00:00')! + MINUTES_PER_DAY;
      if (depMin !== null && dayEndMin > depMin) {
        timed.push({
          idx,
          row: r,
          depMin,
          arrMin: dayEndMin,
          depDateIso: depDate.iso,
          arrDateIso: depDate.iso,
          isSplitEnd: false,
        });
      }
      return;
    }

    // Midnight-split end leg: "-" -> "04:20" (internal day start at 00:00)
    if ((depTimeRaw === '-' || depTime === null) && arrTime !== null && arrDate) {
      const dayStartMin = toIstEpochMinutes(arrDate.iso, '00:00');
      const arrMin = toIstEpochMinutes(arrDate.iso, arrTimeRaw);
      if (dayStartMin !== null && arrMin !== null && arrMin >= dayStartMin) {
        timed.push({
          idx,
          row: r,
          depMin: dayStartMin,
          arrMin,
          depDateIso: arrDate.iso,
          arrDateIso: arrDate.iso,
          isSplitEnd: true,
        });
      }
      return;
    }

    if (depTime === null || !arrDate || arrTime === null) return;

    const depMin = toIstEpochMinutes(depDate.iso, depTimeRaw);
    const arrMin = toIstEpochMinutes(arrDate.iso, arrTimeRaw);
    if (depMin === null || arrMin === null || arrMin < depMin) return;

    timed.push({
      idx,
      row: r,
      depMin,
      arrMin,
      depDateIso: depDate.iso,
      arrDateIso: arrDate.iso,
      isSplitEnd: false,
    });
  });

  if (timed.length === 0) return rows;

  // Sort chronologically so trip splitting is deterministic
  timed.sort((a, b) => a.depMin - b.depMin);

  // If profile.headquarter was blank OR does not appear in any timed row (unknown depot code),
  // auto-infer HQ from explicit "HQ/Headquarter" label or matching first-from/last-to station.
  const hqAppearsInTimed =
    Boolean(hqBase) &&
    timed.some(
      (t) =>
        isStationMatchingHq(t.row.from, hqBase) ||
        isStationMatchingHq(t.row.to, hqBase)
    );

  if (!hqBase || !hqAppearsInTimed) {
    const explicitHqRow = timed.find(
      (t) => /\b(?:hq|head\s*quarters?)\b/i.test(String(t.row.from || '')) || /\b(?:hq|head\s*quarters?)\b/i.test(String(t.row.to || ''))
    );
    if (explicitHqRow) {
      const candidate = /\b(?:hq|head\s*quarters?)\b/i.test(String(explicitHqRow.row.from || ''))
        ? explicitHqRow.row.from
        : explicitHqRow.row.to;
      hqBase = normalizeHqStation(candidate);
    } else {
      const firstFrom = normalizeHqStation(timed[0].row.from);
      const lastTo = normalizeHqStation(timed[timed.length - 1].row.to);
      if (firstFrom && (!hqBase || firstFrom === lastTo)) {
        hqBase = firstFrom;
      } else if (!hqBase) {
        hqBase = firstFrom;
      }
    }
  }

  // Split into independent trips whenever the employee returns to HQ OR starts a fresh departure from HQ
  const trips: TimedRow[][] = [];
  let curTrip: TimedRow[] = [];
  for (let i = 0; i < timed.length; i++) {
    const t = timed[i];
    if (curTrip.length === 0) {
      curTrip.push(t);
      continue;
    }
    const prev = curTrip[curTrip.length - 1];
    const prevToHq = isStationMatchingHq(prev.row.to, hqBase, prev.row.objectOfJourney, 'to');
    const curFromHq = isStationMatchingHq(t.row.from, hqBase, t.row.objectOfJourney, 'from');
    if (!t.isSplitEnd && (prevToHq || curFromHq)) {
      trips.push(curTrip);
      curTrip = [t];
    } else {
      curTrip.push(t);
    }
  }
  if (curTrip.length > 0) trips.push(curTrip);

  // Accumulate exact calendar-day absence intervals across all trips (without double-counting!)
  const dayIntervals = new Map<string, Array<[number, number]>>();
  const dayMeta = new Map<
    string,
    {
      within8Km: boolean;
      onLeave: boolean;
      freeBoarding: boolean;
      freeLodging: boolean;
      lastRowIdx: number;
    }
  >();

  for (const trip of trips) {
    const tripStart = trip[0].depMin;
    const tripEnd = trip[trip.length - 1].arrMin;
    if (tripEnd <= tripStart) continue;

    const tripSegs = splitJourneyIntoCalendarDays(tripStart, tripEnd);
    for (const seg of tripSegs) {
      const list = dayIntervals.get(seg.dateIso) || [];
      list.push([seg.startMinuteOfDay, seg.endMinuteOfDay]);
      dayIntervals.set(seg.dateIso, list);

      const prevMeta = dayMeta.get(seg.dateIso) || {
        within8Km: true,
        onLeave: true,
        freeBoarding: false,
        freeLodging: false,
        lastRowIdx: trip[trip.length - 1].idx,
      };
      const rowsOnDay = trip.filter((tr) => tr.arrDateIso === seg.dateIso || tr.depDateIso === seg.dateIso);
      const activeRows = rowsOnDay.length > 0 ? rowsOnDay : trip;
      prevMeta.within8Km = prevMeta.within8Km && activeRows.every((x) => isWithin8KmRow(x.row));
      prevMeta.onLeave = prevMeta.onLeave && activeRows.every((x) => isLeaveRow(x.row) || Boolean(x.row.isPrivate));
      prevMeta.freeBoarding = prevMeta.freeBoarding || activeRows.some((x) => isFreeBoardingRow(x.row));
      prevMeta.freeLodging = prevMeta.freeLodging || activeRows.some((x) => isFreeLodgingRow(x.row));
      const endingOnDay = trip.filter((tr) => tr.arrDateIso === seg.dateIso);
      if (endingOnDay.length > 0) {
        prevMeta.lastRowIdx = endingOnDay[endingOnDay.length - 1].idx;
      } else if (rowsOnDay.length > 0) {
        prevMeta.lastRowIdx = rowsOnDay[rowsOnDay.length - 1].idx;
      }
      dayMeta.set(seg.dateIso, prevMeta);
    }
  }

  // Zero out DA on all timed travel rows first, then assign authoritative DA to the final leg of each calendar day
  for (const t of timed) {
    const legMins = Math.max(0, t.arrMin - t.depMin);
    rows[t.idx] = {
      ...rows[t.idx],
      absenceHours: round2(legMins / 60),
      taPercentage: '0%',
      amount: 0,
    };
  }

  // Track which row indices have already been assigned a calendar day's DA so overnight legs
  // (e.g. dep 13/01 18:00 -> arr 14/01 02:30) NEVER overwrite one day's DA with another day's DA.
  const assignedRowIndices = new Set<number>();

  for (const [dateIso, intervals] of dayIntervals.entries()) {
    const meta = dayMeta.get(dateIso);
    if (!meta) continue;
    const haltIndicesOnDate = Array.from(untouchedHaltIndices).filter(
      (hi) => parseIndiaDate(rows[hi].date)?.iso === dateIso
    );
    const hasConsolidatedOrLeave = haltIndicesOnDate.some(
      (hi) => isConsolidatedHaltRow(rows[hi]) || isLeaveRow(rows[hi])
    );
    if (hasConsolidatedOrLeave) continue;

    // Candidate timed row owned by THIS calendar date (not yet claimed by another date):
    // Prefer same-day timed legs (depDate === dateIso && arrDate === dateIso),
    // then legs arriving on dateIso, then legs departing on dateIso.
    const sameDayLegs = timed.filter(
      (tr) => tr.depDateIso === dateIso && tr.arrDateIso === dateIso && !assignedRowIndices.has(tr.idx)
    );
    const arrOnDayLegs = timed.filter(
      (tr) => tr.arrDateIso === dateIso && !assignedRowIndices.has(tr.idx)
    );
    const depOnDayLegs = timed.filter(
      (tr) => tr.depDateIso === dateIso && !assignedRowIndices.has(tr.idx)
    );

    const hasSameDayOrFreeArrLeg = sameDayLegs.length > 0 || (arrOnDayLegs.length > 0 && haltIndicesOnDate.length === 0);

    // If a pure halt row sits on a date with NO same-day timed leg (e.g. 03/01, 07-10/01,
    // or 14/01 where only an overnight train from 13/01 arrived at 02:30), KEEP the halt row's DA!
    if (haltIndicesOnDate.length > 0 && sameDayLegs.length === 0) {
      // Zero only extra duplicate halt rows on the exact same date (keep the first halt row).
      haltIndicesOnDate.slice(1).forEach((hi) => {
        rows[hi] = { ...rows[hi], absenceHours: 0, taPercentage: '0%', amount: 0 };
      });
      assignedRowIndices.add(haltIndicesOnDate[0]);
      continue;
    }

    // If a single-day redundant no-time halt row sits on the SAME date as a same-day timed leg
    // (e.g. 02/01/2027 Ahmedabad -> Ahmedabad 100% AND 02/01/2027 Ahmedabad -> Vadodara 100%),
    // zero out the redundant halt row so the date is NEVER double-counted as ₹1,250!
    if (haltIndicesOnDate.length > 0 && sameDayLegs.length > 0) {
      for (const hi of haltIndicesOnDate) {
        rows[hi] = { ...rows[hi], absenceHours: 0, taPercentage: '0%', amount: 0 };
      }
    }

    let targetIdx = meta.lastRowIdx;
    if (assignedRowIndices.has(targetIdx)) {
      const freePick =
        sameDayLegs[sameDayLegs.length - 1] ||
        (hasSameDayOrFreeArrLeg ? arrOnDayLegs[arrOnDayLegs.length - 1] : undefined) ||
        depOnDayLegs[depOnDayLegs.length - 1];
      if (!freePick) continue;
      targetIdx = freePick.idx;
    }

    const eligibleMin = unionMinutes(intervals);
    const da = calculateDailyAllowance({
      travelDate: dateIso,
      payLevel: profile?.payLevel,
      eligibleMinutes: eligibleMin,
      within8Km: meta.within8Km,
      onLeave: meta.onLeave,
      freeBoarding: meta.freeBoarding,
      freeLodging: meta.freeLodging,
    });

    const targetRow = rows[targetIdx];
    if (!targetRow) continue;
    assignedRowIndices.add(targetIdx);
    if (da.status === 'VERIFIED' && da.amount !== null && da.percentage !== null) {
      rows[targetIdx] = {
        ...targetRow,
        absenceHours: round2(eligibleMin / 60),
        baseRate: da.baseRate ?? targetRow.baseRate,
        taPercentage: `${da.percentage}%`,
        amount: da.amount,
      };
    } else {
      rows[targetIdx] = {
        ...targetRow,
        absenceHours: round2(eligibleMin / 60),
        taPercentage: 'VERIFY',
        amount: 0,
      };
    }
  }

  return rows;
}
