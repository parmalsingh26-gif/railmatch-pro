/**
 * Complete 30-Scenario Railway TA & Contingency Automated Testing Suite
 * Matches every test case from the user's Hindi verification script (Tests 1–30)
 * + Live AI extraction E2E check for Screenshot Bug (Test 1: 14.5h / 100% / ₹625, NOT 4.5h / 30% / ₹187.50).
 */

import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(process.cwd(), '.env') });

import {
  calculateAuthoritativeBillSummary,
  calculateDailyAllowance,
  evaluateJourneyTimeline,
  numberToWords,
  recomputeTaBillFromTimestamps,
  validateContingencyItems,
} from '../src/backend/services/taCalculationEngine';
import { extractTaAndContingencyWithAI } from '../src/backend/services/taBillGeneratorService';

let passed = 0;
let failed = 0;

function check(num: number | string, cond: boolean, title: string, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  [Test ${num}] ${title}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.error(`  FAIL  [Test ${num}] ${title}${detail ? ` — ${detail}` : ''}`);
  }
}

async function main() {
  console.log('\n=== Railway TA & Contingency — Complete 30-Scenario Verification ===\n');

  // Paise accuracy check (Screenshot bug fix: ₹187.50 & ₹537.50 must NEVER round up to 188 / 538!)
  const w187 = numberToWords(187.5);
  const w537 = numberToWords(537.5);
  check(
    'Paise',
    w187 === 'One Hundred Eighty Seven Rupees and Fifty Paise Only' &&
      w537 === 'Five Hundred Thirty Seven Rupees and Fifty Paise Only',
    'numberToWords keeps exact Paise (never rounds 187.50 -> 188)',
    `"${w187}"`
  );

  // Test 1 — Single-day Bhavnagar -> Ahmedabad -> Bhavnagar (06:00-20:30 = 14h30m, 100% = ₹625)
  {
    const tl = evaluateJourneyTimeline(
      [
        { stageType: 'travel', from: 'Bhavnagar', to: 'Ahmedabad', departureDate: '2027-01-05', departureTime: '06:00', arrivalDate: '2027-01-05', arrivalTime: '10:30' },
        { stageType: 'travel', from: 'Ahmedabad', to: 'Bhavnagar', departureDate: '2027-01-05', departureTime: '16:00', arrivalDate: '2027-01-05', arrivalTime: '20:30' },
      ],
      { headquarter: 'Bhavnagar' }
    );
    const recomputed = recomputeTaBillFromTimestamps(
      [
        { date: '05/01/2027', arrivalDate: '05/01/2027', trainNo: 'EX-01', departureTime: '06:00', arrivalTime: '10:30', from: 'Bhavnagar', to: 'Ahmedabad', absenceHours: 4.5, taPercentage: '30%', amount: 187.5 },
        { date: '05/01/2027', arrivalDate: '05/01/2027', trainNo: 'EX-01', departureTime: '16:00', arrivalTime: '20:30', from: 'Ahmedabad', to: 'Bhavnagar', absenceHours: 4.5, taPercentage: '0%', amount: 0 },
      ],
      { headquarter: 'Bhavnagar', payLevel: 'Level 2' }
    );
    const totalAmt = recomputed.reduce((s, r) => s + (r.amount || 0), 0);
    check(
      1,
      tl.valid && tl.totalElapsedDuration.totalMinutes === 870 && tl.calendarDayCount === 1 && totalAmt === 625 && recomputed[1].taPercentage === '100%' && recomputed[0].trainNo === '-',
      'Single-day 14h30m, 1 calendar day, 100% = ₹625 (fake EX-01 stripped)',
      `elapsed=${tl.totalElapsedDuration.formatted}, taTotal=₹${totalAmt}, pct=${recomputed[1].taPercentage}`
    );
  }

  // Test 2 — Night departure & next day return (30h 10m across 3 dates; NOT 3 full DAs blindly!)
  {
    const tl = evaluateJourneyTimeline(
      [
        { stageType: 'travel', from: 'Bhavnagar', to: 'Ahmedabad', departureDate: '2027-01-05', departureTime: '22:40', arrivalDate: '2027-01-06', arrivalTime: '04:20' },
        { stageType: 'travel', from: 'Ahmedabad', to: 'Bhavnagar', departureDate: '2027-01-06', departureTime: '23:10', arrivalDate: '2027-01-07', arrivalTime: '04:50' },
      ],
      { headquarter: 'Bhavnagar' }
    );
    const d1 = calculateDailyAllowance({ travelDate: '2027-01-05', payLevel: 'Level 2', eligibleMinutes: tl.calendarDayTotals[0].eligibleMinutes });
    const d2 = calculateDailyAllowance({ travelDate: '2027-01-06', payLevel: 'Level 2', eligibleMinutes: tl.calendarDayTotals[1].eligibleMinutes });
    const d3 = calculateDailyAllowance({ travelDate: '2027-01-07', payLevel: 'Level 2', eligibleMinutes: tl.calendarDayTotals[2].eligibleMinutes });
    check(
      2,
      tl.totalElapsedDuration.totalMinutes === 1810 && tl.calendarDayCount === 3 && d1.percentage === 30 && d2.percentage === 100 && d3.percentage === 30,
      'Overnight 30h10m across 3 dates → 30% + 100% + 30% (NOT 3 full DAs)',
      `d1=${d1.percentage}%, d2=${d2.percentage}%, d3=${d3.percentage}%`
    );
  }

  // Test 3 — Midnight crossing & connecting train (8h45m total, 55m waiting separate from travel)
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'travel', trainNo: 'T1', from: 'HQ', to: 'J1', departureDate: '2027-01-10', departureTime: '23:50', arrivalDate: '2027-01-11', arrivalTime: '02:10' },
      { stageType: 'travel', trainNo: 'T2', from: 'J1', to: 'End', departureDate: '2027-01-11', departureTime: '03:05', arrivalDate: '2027-01-11', arrivalTime: '08:35' },
    ]);
    check(
      3,
      tl.totalElapsedDuration.totalMinutes === 525 && tl.totalTravelDuration.totalMinutes === 470 && tl.totalWaitingDuration.totalMinutes === 55,
      'Connecting train: travel 7h50m + wait 55m = elapsed 8h45m',
      `travel=${tl.totalTravelDuration.formatted}, wait=${tl.totalWaitingDuration.formatted}`
    );
  }

  // Test 4 — 3 calendar days & 2 night stays = 64 hours
  {
    const tl = evaluateJourneyTimeline(
      [
        { stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-01-12', departureTime: '07:00', arrivalDate: '2027-01-12', arrivalTime: '13:00' },
        { stageType: 'halt', from: 'Dest', to: 'Dest', departureDate: '2027-01-12', departureTime: '13:00', arrivalDate: '2027-01-13', arrivalTime: '13:00', accommodationType: 'hotel' },
        { stageType: 'halt', from: 'Dest', to: 'Dest', departureDate: '2027-01-13', departureTime: '13:00', arrivalDate: '2027-01-14', arrivalTime: '17:00', accommodationType: 'hotel' },
        { stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-01-14', departureTime: '17:00', arrivalDate: '2027-01-14', arrivalTime: '23:00' },
      ],
      { headquarter: 'HQ' }
    );
    check(
      4,
      tl.totalElapsedDuration.totalMinutes === 64 * 60 && tl.calendarDayCount === 3 && tl.overnightStayCount === 2,
      '3 calendar days, 2 night stays, 64 hours elapsed separated cleanly',
      `elapsed=${tl.totalElapsedDuration.formatted}, days=${tl.calendarDayCount}, nights=${tl.overnightStayCount}`
    );
  }

  // Test 5 — Delayed train shifts date (scheduled != actual, 7h30m + 5h30m, total 23h)
  {
    const tl = evaluateJourneyTimeline(
      [
        { stageType: 'travel', trainNo: '19015', from: 'HQ', to: 'Dest', scheduledDepartureDate: '2027-01-15', scheduledDepartureTime: '21:00', departureDate: '2027-01-16', departureTime: '01:30', arrivalDate: '2027-01-16', arrivalTime: '09:00' },
        { stageType: 'travel', trainNo: '19016', from: 'Dest', to: 'HQ', departureDate: '2027-01-16', departureTime: '19:00', arrivalDate: '2027-01-17', arrivalTime: '00:30' },
      ],
      { headquarter: 'HQ' }
    );
    check(
      5,
      tl.stages[0].delayDepartureMinutes === 270 && tl.stages[0].duration?.totalMinutes === 450 && tl.stages[1].duration?.totalMinutes === 330 && tl.totalElapsedDuration.totalMinutes === 23 * 60,
      'Delayed train keeps scheduled vs actual separate (delay 270m, total 23h)',
      `out=${tl.stages[0].duration?.formatted}, ret=${tl.stages[1].duration?.formatted}`
    );
  }

  // Test 6 — 3-city tour with missing Surat work details flagged
  {
    const tl = evaluateJourneyTimeline(
      [
        { stageType: 'travel', from: 'Bhavnagar', to: 'Ahmedabad', departureDate: '2027-01-20', departureTime: '05:30', arrivalDate: '2027-01-20', arrivalTime: '10:00' },
        { stageType: 'travel', from: 'Ahmedabad', to: 'Vadodara', departureDate: '2027-01-20', departureTime: '14:00', arrivalDate: '2027-01-20', arrivalTime: '16:00' },
        { stageType: 'travel', from: 'Vadodara', to: 'Surat', departureDate: '2027-01-22', departureTime: '07:00', arrivalDate: '2027-01-22', arrivalTime: '09:00' },
        { stageType: 'travel', from: 'Surat', to: 'Bhavnagar', departureDate: '2027-01-22', departureTime: '16:00', arrivalDate: '2027-01-22', arrivalTime: '23:30' },
      ],
      { headquarter: 'Bhavnagar' }
    );
    check(
      6,
      tl.stages.length === 4 && tl.warnings.some((w) => w.code === 'MISSING_OFFICIAL_WORK_INFO'),
      '3-city tour preserves all stages & flags missing official-work gap',
      `warnings=${tl.warnings.map((w) => w.code).join(',')}`
    );
  }

  // Test 7 — 23:58 return stays on 25 Jan (15h 58m)
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-01-25', departureTime: '08:00', arrivalDate: '2027-01-25', arrivalTime: '12:00' },
      { stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-01-25', departureTime: '18:00', arrivalDate: '2027-01-25', arrivalTime: '23:58' },
    ], { headquarter: 'HQ' });
    check(7, tl.totalElapsedDuration.totalMinutes === 958 && tl.calendarDayCount === 1 && tl.stages[1].actualArrivalIso === '2027-01-25T23:58:00+05:30', '23:58 return stays on 25 Jan (15h 58m, 1 date)', tl.stages[1].actualArrivalIso || '');
  }

  // Test 8 — 00:05 return on 27 Jan (16h 5m; NOT a 2nd full DA for 5 minutes!)
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-01-26', departureTime: '08:00', arrivalDate: '2027-01-26', arrivalTime: '12:00' },
      { stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-01-26', departureTime: '20:00', arrivalDate: '2027-01-27', arrivalTime: '00:05' },
    ], { headquarter: 'HQ' });
    const d2 = calculateDailyAllowance({ travelDate: '2027-01-27', payLevel: 'Level 2', eligibleMinutes: tl.calendarDayTotals[1].eligibleMinutes });
    check(8, tl.totalElapsedDuration.totalMinutes === 965 && d2.percentage === 30, '00:05 arrival on 27 Jan = 16h 5m total; 5 min gets 30% (NOT 100%)', `27 Jan=${tl.calendarDayTotals[1].eligibleMinutes}m → ${d2.percentage}%`);
  }

  // Test 9 — Cancelled train, station wait (41h total, hotel bill missing warning)
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'travel', from: 'HQ', to: 'Stn1', departureDate: '2027-02-02', departureTime: '06:00', arrivalDate: '2027-02-02', arrivalTime: '10:00' },
      { stageType: 'wait', from: 'Stn1', to: 'Stn1', departureDate: '2027-02-02', departureTime: '10:00', arrivalDate: '2027-02-03', arrivalTime: '05:00', accommodationType: 'station_wait' },
      { stageType: 'travel', from: 'Stn1', to: 'Dest2', departureDate: '2027-02-03', departureTime: '05:00', arrivalDate: '2027-02-03', arrivalTime: '09:00' },
      { stageType: 'work', from: 'Dest2', to: 'Dest2', departureDate: '2027-02-03', departureTime: '10:00', arrivalDate: '2027-02-03', arrivalTime: '16:00' },
      { stageType: 'travel', from: 'Dest2', to: 'HQ', departureDate: '2027-02-03', departureTime: '17:00', arrivalDate: '2027-02-03', arrivalTime: '23:00' },
    ], { headquarter: 'HQ' });
    check(9, tl.totalElapsedDuration.totalMinutes === 41 * 60 && tl.warnings.some((w) => w.code === 'HOTEL_BILL_MISSING'), 'Cancelled train station wait: 41h total & HOTEL_BILL_MISSING flagged', `elapsed=${tl.totalElapsedDuration.formatted}`);
  }

  // Test 10 — Return to HQ & second independent trip (8h & 7h separate)
  {
    const tl = evaluateJourneyTimeline([
      { tripOrderId: 'ORD-1', stageType: 'travel', from: 'HQ', to: 'HQ', departureDate: '2027-02-03', departureTime: '06:00', arrivalDate: '2027-02-03', arrivalTime: '14:00' },
      { tripOrderId: 'ORD-2', stageType: 'travel', from: 'HQ', to: 'HQ', departureDate: '2027-02-03', departureTime: '18:00', arrivalDate: '2027-02-04', arrivalTime: '01:00' },
    ], { headquarter: 'HQ' });
    check(10, tl.trips.length === 2 && tl.trips[0].totalElapsed.totalMinutes === 8 * 60 && tl.trips[1].totalElapsed.totalMinutes === 7 * 60, 'Separate trips split at HQ (8h and 7h independent)', `trips=${tl.trips.map((t) => t.totalElapsed.formatted).join(' | ')}`);
  }

  // Test 11 — TA Advance (5400 - 2000 = 3400)
  {
    const sum = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-01' },
      eligibleJourneyExpenses: 3200,
      taRows: [{ date: '05/01/2027', amount: 1800, taPercentage: '100%', absenceHours: 14 }],
      contingencyRows: [{ date: '05/01/2027', particulars: 'Local vehicle', amount: 400 }],
      taAdvance: 2000,
    });
    check(11, sum.grossEligibleTotal === 5400 && sum.taAdvance === 2000 && sum.netPayable === 3400, 'Advance adjusted cleanly (5400 - 2000 = 3400)', `net=₹${sum.netPayable}`);
  }

  // Test 12 — Duplicate contingency receipt + missing date flagged
  {
    const c = validateContingencyItems([
      { date: '05/01/2027', particulars: 'Local vehicle', receiptNo: 'R1', amount: 350 },
      { date: '05/01/2027', particulars: 'Printing', amount: 180 },
      { date: '', particulars: 'Stationery', amount: 220 },
      { date: '05/01/2027', particulars: 'Postage', amount: 80 },
      { date: '05/01/2027', particulars: 'Local vehicle', receiptNo: 'R1', amount: 350 },
    ]);
    check(12, c.uniqueVerifiedTotal === 830 && c.duplicateCount === 1 && c.warnings.some((w) => w.code === 'MISSING_EXPENSE_DATE'), 'Duplicate receipt blocked in unique total (₹830) & missing date flagged', `unique=₹${c.uniqueVerifiedTotal}, audit=${c.auditLog.length}`);
  }

  // Test 13 — Same-day TA + local conveyance verification warning
  {
    const sum = calculateAuthoritativeBillSummary({
      profile: { payLevel: '', monthYear: '2027-02' },
      taRows: [{ date: '10/02/2027', amount: 500, taPercentage: '0%', absenceHours: 12 }],
      contingencyRows: [
        { date: '10/02/2027', particulars: 'Local vehicle', amount: 250 },
        { date: '10/02/2027', particulars: 'Office printing', amount: 100 },
      ],
    });
    check(13, sum.validation.warnings.some((w) => w.code === 'VERIFY_CONVEYANCE_HEAD') && sum.ruleMetadata.status === 'RULE_VERIFICATION_REQUIRED', 'Same-day local conveyance triggers head verification & missing rate flagged', `rule=${sum.ruleMetadata.status}`);
  }

  // Test 14 — Sunday travel (13–14 Mar 2027) does not alter DA %
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-03-13', departureTime: '06:00', arrivalDate: '2027-03-13', arrivalTime: '11:00' },
      { stageType: 'work', from: 'Dest', to: 'Dest', departureDate: '2027-03-13', departureTime: '12:00', arrivalDate: '2027-03-13', arrivalTime: '17:00' },
      { stageType: 'halt', from: 'Dest', to: 'Dest', departureDate: '2027-03-13', departureTime: '17:00', arrivalDate: '2027-03-14', arrivalTime: '08:00', accommodationType: 'railway_rest_house' },
      { stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-03-14', departureTime: '08:00', arrivalDate: '2027-03-14', arrivalTime: '13:00' },
    ], { headquarter: 'HQ' });
    const sunDa = calculateDailyAllowance({ travelDate: '2027-03-14', payLevel: 'Level 2', eligibleMinutes: tl.calendarDayTotals[1].eligibleMinutes });
    check(14, tl.calendarDayCount === 2 && tl.overnightStayCount === 1 && sunDa.percentage === 100, 'Sunday travel treated identically under slab rules (13h on 14 Mar = 100%)', `${sunDa.formula}`);
  }

  // Test 15 — Impossible timestamp rejected
  {
    const tl = evaluateJourneyTimeline([{ stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-03-10', departureTime: '23:30', arrivalDate: '2027-03-10', arrivalTime: '05:00' }]);
    check(15, !tl.valid && tl.errors.some((e) => e.code === 'CONTRADICTORY_TIMESTAMP'), 'Impossible timestamp blocked (no silent next-day assumption)', tl.errors[0]?.code);
  }

  // Test 16 — Conflicting return timestamps
  {
    const tl = evaluateJourneyTimeline([{ stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-03-12', departureTime: '15:00', arrivalDate: '2027-03-12', arrivalTime: '20:00', alternateArrivalTime: '22:00' }]);
    check(16, !tl.valid && tl.errors.some((e) => e.code === 'CONFLICTING_RETURN_TIME'), 'Conflicting return time (20:00 vs 22:00) blocked pending proof', tl.errors[0]?.code);
  }

  // Test 17 — Order vs ticket destination mismatch
  {
    const tl = evaluateJourneyTimeline([{ stageType: 'travel', from: 'HQ', to: 'Vadodara', orderDestination: 'Ahmedabad', ticketDestination: 'Vadodara', departureDate: '2027-03-15', departureTime: '08:00', arrivalDate: '2027-03-15', arrivalTime: '12:00' }]);
    check(17, tl.warnings.some((w) => w.code === 'DESTINATION_MISMATCH'), 'Order vs ticket destination mismatch flagged for verification');
  }

  // Test 18 — Duplicate TA ticket claim
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'travel', from: 'HQ', to: 'A', departureDate: '2027-03-18', departureTime: '06:00', arrivalDate: '2027-03-18', arrivalTime: '10:00', ticketNo: 'TKT-999', ticketAmount: 1250 },
      { stageType: 'travel', from: 'HQ', to: 'A', departureDate: '2027-03-18', departureTime: '12:00', arrivalDate: '2027-03-18', arrivalTime: '16:00', ticketNo: 'TKT-999', ticketAmount: 1250 },
    ]);
    check(18, tl.warnings.some((w) => w.code === 'DUPLICATE_TA_TICKET_CLAIM'), 'Duplicate TA ticket claim (#TKT-999 ₹1,250) flagged');
  }

  // Test 19 — Feb 28 → Mar 1 (non-leap 2027 = 21h)
  {
    const tl = evaluateJourneyTimeline([{ stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-02-28', departureTime: '09:00', arrivalDate: '2027-03-01', arrivalTime: '06:00' }]);
    check(19, tl.totalElapsedDuration.totalMinutes === 21 * 60 && tl.calendarDayCount === 2, 'Feb 28 → Mar 1 2027 (non-leap) = 21 hours across 2 dates', tl.totalElapsedDuration.formatted);
  }

  // Test 20 — Leap year 2028 (verify BOTH actual calendar reality: 28 Feb→1 Mar = 32h/3 dates, AND 29 Feb→1 Mar = 8h/2 dates!)
  {
    const tl28 = evaluateJourneyTimeline([{ stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2028-02-28', departureTime: '22:00', arrivalDate: '2028-03-01', arrivalTime: '06:00' }]);
    const tl29 = evaluateJourneyTimeline([{ stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2028-02-29', departureTime: '22:00', arrivalDate: '2028-03-01', arrivalTime: '06:00' }]);
    check(
      20,
      tl28.totalElapsedDuration.totalMinutes === 32 * 60 && tl28.calendarDayCount === 3 && tl29.totalElapsedDuration.totalMinutes === 8 * 60 && tl29.calendarDayCount === 2,
      'Leap year 2028 calendar exact (28 Feb→1 Mar = 32h/3 days; 29 Feb→1 Mar = 8h/2 days)',
      'NOTE: Hindi prompt text mistakenly said "28 Feb→1 Mar = 8h"; engine strictly enforces true Gregorian 32h!'
    );
  }

  // Test 21 — Non-HQ origin departure flagged
  {
    const tl = evaluateJourneyTimeline([{ stageType: 'travel', from: 'Ahmedabad', to: 'Bhavnagar', departureDate: '2027-04-05', departureTime: '08:00', arrivalDate: '2027-04-05', arrivalTime: '21:00' }], { headquarter: 'Bhavnagar' });
    check(21, tl.warnings.some((w) => w.code === 'NON_HQ_ORIGIN_VERIFICATION'), 'Non-HQ origin departure flagged for entitlement verification');
  }

  // Test 22 — Cancelled order does NOT auto-approve expenses
  {
    const tl = evaluateJourneyTimeline([{ stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-04-08', departureTime: '08:00', arrivalDate: '2027-04-08', arrivalTime: '12:00', orderCancelled: true, ticketAmount: 1500 }]);
    check(22, tl.warnings.some((w) => w.code === 'CANCELLED_ORDER_VERIFICATION_REQUIRED') && tl.calendarDayTotals[0].eligibleMinutes === 0, 'Cancelled order expenses gated (0 eligible minutes auto-granted)');
  }

  // Test 23 — Private stay excluded from official DA
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'work', from: 'Dest', to: 'Dest', departureDate: '2027-04-10', departureTime: '09:00', arrivalDate: '2027-04-11', arrivalTime: '17:00' },
      { stageType: 'private', isPrivate: true, from: 'Dest', to: 'Dest', departureDate: '2027-04-12', departureTime: '00:00', arrivalDate: '2027-04-12', arrivalTime: '23:00' },
    ]);
    check(23, tl.totalPrivateDuration.totalMinutes > 0 && tl.warnings.some((w) => w.code === 'PRIVATE_PERIOD_EXCLUDED'), 'Private stay separated & excluded from official DA');
  }

  // Test 24 — Advance > eligible claim flags ₹800 recovery
  {
    const sum = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-04' },
      taRows: [{ date: '10/04/2027', amount: 4200, taPercentage: '100%', absenceHours: 14 }],
      taAdvance: 5000,
    });
    check(24, sum.netPayable === 0 && sum.recoveryAmount === 800, 'Advance > claim shows ₹800 potential recovery (not negative payable)', `recovery=₹${sum.recoveryAmount}`);
  }

  // Test 25 — Receipt vs claimed amount mismatch excluded & audited
  {
    const c = validateContingencyItems([{ date: '10/04/2027', particulars: 'Local vehicle', amount: 1250, receiptAmount: 1520 }]);
    check(25, c.disputedTotal === 1250 && c.approvedTotal === 0 && c.auditLog.some((a) => a.code === 'RECEIPT_AMOUNT_MISMATCH' && a.difference === 270), 'Receipt mismatch (₹1250 vs ₹1520, diff ₹270) excluded & logged in Audit Log');
  }

  // Test 26 — Mixed official work & personal time
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-05-15', departureTime: '06:00', arrivalDate: '2027-05-15', arrivalTime: '10:00' },
      { stageType: 'work', from: 'Dest', to: 'Dest', departureDate: '2027-05-15', departureTime: '12:00', arrivalDate: '2027-05-15', arrivalTime: '16:00' },
      { stageType: 'private', from: 'Dest', to: 'Dest', departureDate: '2027-05-15', departureTime: '16:00', arrivalDate: '2027-05-15', arrivalTime: '20:00' },
      { stageType: 'work', from: 'Dest', to: 'Dest', departureDate: '2027-05-16', departureTime: '08:00', arrivalDate: '2027-05-16', arrivalTime: '17:00' },
      { stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-05-16', departureTime: '18:00', arrivalDate: '2027-05-16', arrivalTime: '22:00' },
    ], { headquarter: 'HQ' });
    check(26, tl.totalPrivateDuration.totalMinutes === 240 && tl.totalOfficialWorkDuration.totalMinutes === 780 && tl.totalTravelDuration.totalMinutes === 480, 'Official work (13h), private (4h), travel (8h) tracked separately');
  }

  // Test 27 — Mixed hotel, rest house & free departmental accommodation
  {
    const tl = evaluateJourneyTimeline([
      { stageType: 'halt', from: 'Dest', to: 'Dest', departureDate: '2027-05-20', departureTime: '20:00', arrivalDate: '2027-05-21', arrivalTime: '08:00', accommodationType: 'hotel', hotelAmount: 1200, hotelBillAttached: true },
      { stageType: 'halt', from: 'Dest', to: 'Dest', departureDate: '2027-05-21', departureTime: '20:00', arrivalDate: '2027-05-22', arrivalTime: '08:00', accommodationType: 'railway_rest_house' },
      { stageType: 'halt', from: 'Dest', to: 'Dest', departureDate: '2027-05-22', departureTime: '20:00', arrivalDate: '2027-05-23', arrivalTime: '08:00', accommodationType: 'free_departmental' },
    ]);
    check(27, tl.overnightStayCount === 3 && tl.warnings.filter((w) => w.code === 'ACCOMMODATION_RULE_VERIFICATION').length === 3, 'All 3 accommodation types flagged separately for rule verification');
  }

  // Test 28 — Contingency budget & approval gating
  {
    const c = validateContingencyItems([
      { date: '01/06/2027', particulars: 'Stationery', amount: 900, approvalStatus: 'pending' },
      { date: '01/06/2027', particulars: 'Printing', amount: 650, approvalStatus: 'unverified' },
      { date: '01/06/2027', particulars: 'Postage', amount: 250, approvalStatus: 'approved' },
      { date: '01/06/2027', particulars: 'Local vehicle', amount: 500, approvalStatus: 'approved', budgetLimit: 400 },
    ]);
    check(28, c.rawTotal === 2300 && c.approvedTotal === 750 && c.pendingApprovalTotal === 1550 && c.warnings.some((w) => w.code === 'BUDGET_LIMIT_EXCEEDED'), 'Total ₹2,300 split into approved ₹750 / pending ₹1,550 + limit warning');
  }

  // Test 29 — Different dates, different description, SAME receipt no & amount
  {
    const c = validateContingencyItems([
      { date: '10/06/2027', particulars: 'Auto to DRM Office', receiptNo: 'INV-77', amount: 450 },
      { date: '12/06/2027', particulars: 'Cab to station', receiptNo: 'INV-77', amount: 450 },
    ]);
    check(29, c.duplicateCount === 1 && c.uniqueVerifiedTotal === 450, 'Cross-date same receipt #INV-77 ₹450 caught as duplicate even with renamed description');
  }

  // Test 30 — Combined end-to-end tour + contingency + duplicate + advance + warnings
  {
    const sum = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-06' },
      taRows: [
        { date: '20/06/2027', departureTime: '05:30', arrivalTime: '10:00', from: 'Bhavnagar', to: 'Ahmedabad', absenceHours: 4.5, taPercentage: '0%', amount: 0 },
        { date: '20/06/2027', departureTime: '14:00', arrivalTime: '16:00', from: 'Ahmedabad', to: 'Vadodara', absenceHours: 18.5, taPercentage: '100%', amount: 625 },
        { date: '21/06/2027', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Vadodara', to: '-', absenceHours: 24, taPercentage: '100%', amount: 625 },
        { date: '22/06/2027', departureTime: '07:00', arrivalTime: '09:00', from: 'Vadodara', to: 'Surat', absenceHours: 2, taPercentage: '0%', amount: 0 },
        { date: '22/06/2027', departureTime: '16:00', arrivalTime: '23:30', from: 'Surat', to: 'Bhavnagar', absenceHours: 23.5, taPercentage: '100%', amount: 625 },
      ],
      contingencyRows: [
        { date: '20/06/2027', particulars: 'Local vehicle', receiptNo: 'S1', amount: 300 },
        { date: '20/06/2027', particulars: 'Local vehicle', receiptNo: 'S1', amount: 300 },
        { date: '21/06/2027', particulars: 'Printing', amount: 150, approvalStatus: 'pending' },
      ],
      taAdvance: 1000,
    });
    check(
      30,
      sum.taTotal === 1875 &&
        sum.contingencyTotal === 750 &&
        sum.contingencyUniqueTotal === 450 &&
        sum.validation.duplicateReceipts.length === 1 &&
        sum.netPayable === 1625,
      'Combined multi-city TA + Contingency + duplicate + advance = ₹1,625 net with review warnings',
      `TA=₹${sum.taTotal}, Cont=₹${sum.contingencyTotal}(unique ₹${sum.contingencyUniqueTotal}), Net=₹${sum.netPayable}`
    );
  }

  // LIVE E2E CHECK — Exact Hindi Test 1 text through Gemini + deterministic recomputation!
  const hindiTest1 =
    'एक रेलवे Technician-III कर्मचारी का मुख्यालय भावनगर रेलवे वर्कशॉप है। वह 5 जनवरी 2027 को सरकारी कार्य से भावनगर से सुबह 06:00 बजे रवाना होता है और अहमदाबाद सुबह 10:30 बजे पहुँचता है। सरकारी कार्य पूरा करने के बाद वह शाम 16:00 बजे अहमदाबाद से वापस रवाना होता है और रात 20:30 बजे भावनगर पहुँच जाता है।';
  const live = await extractTaAndContingencyWithAI({
    profile: { headquarter: 'Bhavnagar', payLevel: 'Level 2', monthYear: '2027-01' },
    manualDetails: hindiTest1,
  });
  check(
    '1-LIVE',
    live.totals.taAmount === 625 && live.travelData.ta_bill.every((r) => !/^EX-\d+$/i.test(String(r.trainNo || ''))),
    'LIVE Hindi Test 1 AI extraction recomputed to ₹625 (100%, 14.5h) — NO 4.5h/₹187.50 bug!',
    `rows=${live.travelData.ta_bill.length}, taTotal=₹${live.totals.taAmount}, last=${JSON.stringify(live.travelData.ta_bill[live.travelData.ta_bill.length - 1])}`
  );

  console.log(`\nSUMMARY: ${passed}/${passed + failed} checks PASSED (${failed} failed)\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
