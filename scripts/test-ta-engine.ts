/**
 * Deterministic Automated Regression Test Suite — Railway TA & Contingency Engine
 * Covers TEST A through TEST O with zero system-clock dependency and isolated fixtures.
 * Also reads back exported ExcelJS workbooks (GA-31 & WR) to verify cached formula
 * results are NEVER blank and match screen/API totals identically.
 */

import ExcelJS from 'exceljs';
import {
  calculateAuthoritativeBillSummary,
  calculateDailyAllowance,
  evaluateJourneyTimeline,
  numberToWords,
  recomputeTaBillFromTimestamps,
  validateBillMonthAlignment,
  validateContingencyItems,
} from '../src/backend/services/taCalculationEngine';
import {
  buildGA31ExcelBuffer,
  buildWesternRailwayExcelBuffer,
  buildPdfBuffer,
} from '../src/backend/services/taBillGeneratorService';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.error(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function runTests() {
  console.log('\n=== Railway TA & Contingency Calculation Engine — Regression Tests (A–O) ===\n');

  // TEST A — Single-day journey
  {
    const res = evaluateJourneyTimeline(
      [
        {
          stageType: 'travel',
          from: 'Bhavnagar',
          to: 'Ahmedabad',
          departureDate: '2027-01-05',
          departureTime: '06:00',
          arrivalDate: '2027-01-05',
          arrivalTime: '10:30',
        },
        {
          stageType: 'travel',
          from: 'Ahmedabad',
          to: 'Bhavnagar',
          departureDate: '2027-01-05',
          departureTime: '16:00',
          arrivalDate: '2027-01-05',
          arrivalTime: '20:30',
        },
      ],
      { headquarter: 'Bhavnagar' }
    );
    assert(
      res.valid &&
        res.stages.length === 2 &&
        res.totalElapsedDuration.totalMinutes === 14 * 60 + 30 &&
        res.totalElapsedDuration.formatted === '14 hours 30 minutes',
      'TEST A: Single-day journey (14h 30m, separate outward & return)',
      res.totalElapsedDuration.formatted
    );
  }

  // TEST B — Cross-midnight outward and return journey
  {
    const res = evaluateJourneyTimeline(
      [
        {
          stageType: 'travel',
          from: 'Bhavnagar',
          to: 'Ahmedabad',
          departureDate: '2027-01-05',
          departureTime: '22:40',
          arrivalDate: '2027-01-06',
          arrivalTime: '04:20',
        },
        {
          stageType: 'travel',
          from: 'Ahmedabad',
          to: 'Bhavnagar',
          departureDate: '2027-01-06',
          departureTime: '23:10',
          arrivalDate: '2027-01-07',
          arrivalTime: '04:50',
        },
      ],
      { headquarter: 'Bhavnagar' }
    );
    const outDur = res.stages[0].duration?.totalMinutes;
    const destDur = res.waitingIntervals[0]?.duration.totalMinutes;
    const retDur = res.stages[1].duration?.totalMinutes;
    const actualArrPreserved = res.stages[0].actualArrivalIso === '2027-01-06T04:20:00+05:30';
    assert(
      res.valid &&
        actualArrPreserved &&
        outDur === 5 * 60 + 40 &&
        destDur === 18 * 60 + 50 &&
        retDur === 5 * 60 + 40 &&
        res.totalElapsedDuration.totalMinutes === 30 * 60 + 10,
      'TEST B: Cross-midnight outward/return (5h40m + 18h50m + 5h40m = 30h10m, never 23:59)',
      `out=${outDur}m, dest=${destDur}m, ret=${retDur}m, total=${res.totalElapsedDuration.formatted}`
    );
  }

  // TEST C — Connecting trains
  {
    const res = evaluateJourneyTimeline([
      {
        stageType: 'travel',
        trainNo: '12901',
        from: 'Station A',
        to: 'Junction B',
        departureDate: '2027-01-10',
        departureTime: '23:50',
        arrivalDate: '2027-01-11',
        arrivalTime: '02:10',
      },
      {
        stageType: 'travel',
        trainNo: '12902',
        from: 'Junction B',
        to: 'Station C',
        departureDate: '2027-01-11',
        departureTime: '03:05',
        arrivalDate: '2027-01-11',
        arrivalTime: '08:35',
      },
    ]);
    assert(
      res.valid &&
        res.totalElapsedDuration.totalMinutes === 8 * 60 + 45 &&
        res.totalWaitingDuration.totalMinutes === 55 &&
        res.waitingIntervals[0]?.classification === 'waiting',
      'TEST C: Connecting trains (8h 45m total, 55m waiting separated)',
      `elapsed=${res.totalElapsedDuration.formatted}, wait=${res.totalWaitingDuration.formatted}`
    );
  }

  // TEST D — Delayed train (scheduled & actual kept separate)
  {
    const res = evaluateJourneyTimeline(
      [
        {
          stageType: 'travel',
          trainNo: '19015',
          from: 'HQ',
          to: 'Dest',
          scheduledDepartureDate: '2027-01-15',
          scheduledDepartureTime: '21:00',
          departureDate: '2027-01-16',
          departureTime: '01:30',
          arrivalDate: '2027-01-16',
          arrivalTime: '09:00',
        },
        {
          stageType: 'travel',
          trainNo: '19016',
          from: 'Dest',
          to: 'HQ',
          departureDate: '2027-01-16',
          departureTime: '19:00',
          arrivalDate: '2027-01-17',
          arrivalTime: '00:30',
        },
      ],
      { headquarter: 'HQ' }
    );
    assert(
      res.valid &&
        res.stages[0].scheduledDepartureIso === '2027-01-15T21:00:00+05:30' &&
        res.stages[0].actualDepartureIso === '2027-01-16T01:30:00+05:30' &&
        res.stages[0].delayDepartureMinutes === 270 &&
        res.stages[0].duration?.totalMinutes === 7 * 60 + 30 &&
        res.stages[1].duration?.totalMinutes === 5 * 60 + 30 &&
        res.totalElapsedDuration.totalMinutes === 23 * 60,
      'TEST D: Delayed train (out 7h30m, ret 5h30m, full 23h, scheduled != actual)',
      `delay=${res.stages[0].delayDepartureMinutes}m, total=${res.totalElapsedDuration.formatted}`
    );
  }

  // TEST E — Multi-city route with missing official-work gap flagged
  {
    const res = evaluateJourneyTimeline(
      [
        { stageType: 'travel', from: 'Bhavnagar', to: 'Ahmedabad', departureDate: '2027-01-20', departureTime: '05:30', arrivalDate: '2027-01-20', arrivalTime: '10:00' },
        { stageType: 'travel', from: 'Ahmedabad', to: 'Vadodara', departureDate: '2027-01-20', departureTime: '14:00', arrivalDate: '2027-01-20', arrivalTime: '16:00' },
        { stageType: 'travel', from: 'Vadodara', to: 'Surat', departureDate: '2027-01-22', departureTime: '07:00', arrivalDate: '2027-01-22', arrivalTime: '09:00' },
        { stageType: 'travel', from: 'Surat', to: 'Bhavnagar', departureDate: '2027-01-22', departureTime: '16:00', arrivalDate: '2027-01-22', arrivalTime: '23:30' },
      ],
      { headquarter: 'Bhavnagar' }
    );
    const hasMissingWorkWarning = res.warnings.some((w) => w.code === 'MISSING_OFFICIAL_WORK_INFO');
    assert(
      res.valid && res.stages.length === 4 && hasMissingWorkWarning,
      'TEST E: Multi-city route preserves 4 stages & flags missing official-work gap',
      `stages=${res.stages.length}, warnings=${res.warnings.map((w) => w.code).join(',')}`
    );
  }

  // TEST F — Immediately before midnight (23:58)
  {
    const res = evaluateJourneyTimeline(
      [
        { stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-01-25', departureTime: '08:00', arrivalDate: '2027-01-25', arrivalTime: '12:00' },
        { stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-01-25', departureTime: '18:00', arrivalDate: '2027-01-25', arrivalTime: '23:58' },
      ],
      { headquarter: 'HQ' }
    );
    assert(
      res.valid &&
        res.totalElapsedDuration.totalMinutes === 15 * 60 + 58 &&
        res.stages[1].actualArrivalIso === '2027-01-25T23:58:00+05:30',
      'TEST F: Immediately before midnight (15h 58m, exact date 2027-01-25 23:58)',
      res.totalElapsedDuration.formatted
    );
  }

  // TEST G — Immediately after midnight (27 Jan 00:05)
  {
    const res = evaluateJourneyTimeline(
      [
        { stageType: 'travel', from: 'HQ', to: 'Dest', departureDate: '2027-01-26', departureTime: '08:00', arrivalDate: '2027-01-26', arrivalTime: '12:00' },
        { stageType: 'travel', from: 'Dest', to: 'HQ', departureDate: '2027-01-26', departureTime: '20:00', arrivalDate: '2027-01-27', arrivalTime: '00:05' },
      ],
      { headquarter: 'HQ' }
    );
    assert(
      res.valid &&
        res.totalElapsedDuration.totalMinutes === 16 * 60 + 5 &&
        res.stages[1].actualArrivalIso === '2027-01-27T00:05:00+05:30',
      'TEST G: Immediately after midnight (16h 5m, exact date 2027-01-27 00:05)',
      res.totalElapsedDuration.formatted
    );
  }

  // TEST H — Leap year (28 Feb 2028 22:00 → 1 Mar 2028 06:00 = 32h with Feb 29 segment)
  {
    const res = evaluateJourneyTimeline([
      {
        stageType: 'travel',
        from: 'HQ',
        to: 'Dest',
        departureDate: '2028-02-28',
        departureTime: '22:00',
        arrivalDate: '2028-03-01',
        arrivalTime: '06:00',
      },
    ]);
    const leapSeg = res.stages[0].segments.find((s) => s.dateIso === '2028-02-29');
    assert(
      res.valid &&
        res.totalElapsedDuration.totalMinutes === 32 * 60 &&
        Boolean(leapSeg && leapSeg.durationMinutes === 1440) &&
        res.stages[0].actualArrivalIso === '2028-03-01T06:00:00+05:30',
      'TEST H: Leap year 2028 (32h total, 29 Feb segment = 1440m, true timestamps kept)',
      `elapsed=${res.totalElapsedDuration.formatted}, leapSeg=${leapSeg?.durationMinutes}m`
    );
  }

  // TEST I — Contradictory date and time (10 Mar 2027 23:30 → 10 Mar 2027 05:00)
  {
    const res = evaluateJourneyTimeline([
      {
        stageType: 'travel',
        from: 'HQ',
        to: 'Dest',
        departureDate: '2027-03-10',
        departureTime: '23:30',
        arrivalDate: '2027-03-10',
        arrivalTime: '05:00',
      },
    ]);
    assert(
      !res.valid && res.errors.some((e) => e.code === 'CONTRADICTORY_TIMESTAMP'),
      'TEST I: Contradictory timestamp rejected with error (no silent next-day guess)',
      res.errors[0]?.code
    );
  }

  // TEST J — Bill month mismatch (profile December 2026, row January 2027)
  {
    const profileMonth = 'December 2026';
    const check = validateBillMonthAlignment(
      profileMonth,
      [{ date: '05/01/2027' }],
      []
    );
    assert(
      check.mismatches.length === 1 &&
        check.warnings.some((w) => w.code === 'BILL_MONTH_MISMATCH') &&
        profileMonth === 'December 2026',
      'TEST J: Bill month mismatch warns without mutating selected profile month',
      check.mismatches[0]?.message
    );
  }

  // TEST K — TA Grand Total (40 rows summing to ₹21,500 + Excel cached result + PDF check)
  {
    const taRows40 = Array.from({ length: 40 }, (_, i) => ({
      date: `${String((i % 28) + 1).padStart(2, '0')}/01/2027`,
      trainNo: '12901',
      departureTime: '06:00',
      arrivalTime: '12:00',
      from: 'BVC',
      to: 'ADI',
      absenceHours: 14,
      taPercentage: '100%',
      amount: i < 20 ? 625 : 450, // 20*625 = 12,500 + 20*450 = 9,000 = 21,500
      objectOfJourney: 'Official Duty',
    }));
    const summary = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: taRows40,
      contingencyRows: [],
    });
    const ga31Buf = await buildGA31ExcelBuffer({
      profile: { employeeName: 'Test Fixture', payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: taRows40,
      contingencyRows: [],
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(ga31Buf as any);
    const taSheet = wb.getWorksheet('TA Bill')!;
    const totalCellVal = taSheet.getCell(7 + 40 + 1, 9).value as any;
    const pdfBuf = await buildPdfBuffer({
      profile: { employeeName: 'Test Fixture', payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: taRows40,
      contingencyRows: [],
    });
    assert(
      summary.taTotal === 21500 &&
        summary.taAmountInWords === 'Twenty One Thousand Five Hundred Only' &&
        totalCellVal?.result === 21500 &&
        pdfBuf.subarray(0, 5).toString() === '%PDF-',
      'TEST K: TA Grand Total (40 rows = ₹21,500, words match, Excel cached result=21500, PDF valid)',
      `sum=${summary.taTotal}, excelResult=${totalCellVal?.result}, words="${summary.taAmountInWords}"`
    );
  }

  // TEST L — Contingency Grand Total (11 rows summing to ₹3,980 + Excel cached result for GA-31 & WR)
  {
    const amounts = [350, 420, 180, 220, 80, 500, 630, 400, 300, 450, 450]; // sum = 3980
    const contRows11 = amounts.map((amt, i) => ({
      date: `${String(i + 1).padStart(2, '0')}/01/2027`,
      particulars: i === 2 ? 'Printing & photocopy' : i === 3 ? 'Office stationery' : i === 4 ? 'Postage stamps' : `Local auto trip #${i + 1}`,
      km: i >= 2 && i <= 4 ? 0 : 10,
      rate: i >= 2 && i <= 4 ? 0 : 15,
      amount: amt,
    }));
    const summary = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: [],
      contingencyRows: contRows11,
    });
    const ga31Buf = await buildGA31ExcelBuffer({
      profile: { employeeName: 'Test Fixture', payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: [],
      contingencyRows: contRows11,
    });
    const wrBuf = await buildWesternRailwayExcelBuffer({
      profile: { employeeName: 'Test Fixture', payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: [],
      contingencyRows: contRows11,
    });
    const wb1 = new ExcelJS.Workbook();
    await wb1.xlsx.load(ga31Buf as any);
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(wrBuf as any);
    const c1 = wb1.getWorksheet('Contingency')!.getCell(9 + 11 + 1, 5).value as any;
    const c2 = wb2.getWorksheet('Contingency')!.getCell(9 + 11 + 1, 5).value as any;
    assert(
      summary.contingencyTotal === 3980 &&
        summary.contingencyAmountInWords === 'Three Thousand Nine Hundred Eighty Only' &&
        c1?.result === 3980 &&
        c2?.result === 3980 &&
        summary.validation.errors.length === 0,
      'TEST L: Contingency Grand Total (11 rows = ₹3,980, fixed office 0 km valid, GA-31 & WR cached=3980)',
      `sum=${summary.contingencyTotal}, ga31=${c1?.result}, wr=${c2?.result}`
    );
  }

  // TEST M — Advance adjustment (Gross 5,400 - Advance 2,000 = Net 3,400)
  {
    const summary = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-01' },
      eligibleJourneyExpenses: 3200,
      taRows: [{ date: '05/01/2027', amount: 1800, taPercentage: '100%', absenceHours: 14 }],
      contingencyRows: [{ date: '05/01/2027', particulars: 'Local vehicle', amount: 400 }],
      taAdvance: 2000,
    });
    const recoveryTest = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: [{ date: '05/01/2027', amount: 1000, taPercentage: '100%', absenceHours: 14 }],
      contingencyRows: [],
      taAdvance: 1500,
    });
    assert(
      summary.grossEligibleTotal === 5400 &&
        summary.taAdvance === 2000 &&
        summary.netPayable === 3400 &&
        summary.recoveryAmount === 0 &&
        recoveryTest.netPayable === 0 &&
        recoveryTest.recoveryAmount === 500,
      'TEST M: Advance adjustment (5400 - 2000 = 3400 net; excess shows ₹500 recovery)',
      `net=${summary.netPayable}, words="${summary.netPayableInWords}", recovery=${recoveryTest.recoveryAmount}`
    );
  }

  // TEST N — Duplicate contingency receipt detection
  {
    const res = validateContingencyItems([
      { date: '05/01/2027', particulars: 'Local vehicle', receiptNo: 'RCP-101', amount: 350 },
      { date: '05/01/2027', particulars: 'Printing', amount: 180 },
      { date: '05/01/2027', particulars: 'Stationery', amount: 220 },
      { date: '05/01/2027', particulars: 'Postage', amount: 80 },
      { date: '05/01/2027', particulars: 'Local vehicle', receiptNo: 'RCP-101', amount: 350 },
    ]);
    assert(
      res.uniqueVerifiedTotal === 830 &&
        res.rawTotal === 1180 &&
        res.duplicateCount === 1 &&
        res.warnings.some((w) => w.code === 'DUPLICATE_CONTINGENCY_RECEIPT'),
      'TEST N: Duplicate contingency receipt flagged (unique=₹830, raw=₹1,180, never silently deleted)',
      `unique=${res.uniqueVerifiedTotal}, raw=${res.rawTotal}, dupes=${res.duplicateCount}`
    );
  }

  // TEST O — Percentage slab validation + RULE VERIFICATION REQUIRED fallback
  {
    const s30 = calculateDailyAllowance({ travelDate: '2027-01-05', payLevel: 'Level 2', eligibleMinutes: 240 }); // 4h
    const s70 = calculateDailyAllowance({ travelDate: '2027-01-05', payLevel: 'Level 2', eligibleMinutes: 480 }); // 8h
    const s100 = calculateDailyAllowance({ travelDate: '2027-01-05', payLevel: 'Level 2', eligibleMinutes: 840 }); // 14h
    const oldDate = calculateDailyAllowance({ travelDate: '2015-05-10', payLevel: 'Level 2', eligibleMinutes: 840 });
    const unmapped = calculateDailyAllowance({ travelDate: '2027-01-05', payLevel: '', eligibleMinutes: 840 });
    const rbe2017 = calculateDailyAllowance({ travelDate: '2022-05-10', payLevel: 'Level 2', eligibleMinutes: 840 });
    assert(
      s30.status === 'VERIFIED' && s30.percentage === 30 && s30.amount === 187.5 &&
        s70.status === 'VERIFIED' && s70.percentage === 70 && s70.amount === 437.5 &&
        s100.status === 'VERIFIED' && s100.percentage === 100 && s100.amount === 625 &&
        rbe2017.status === 'VERIFIED' && rbe2017.ruleId === 'RBE-103-2017-7CPC' && rbe2017.amount === 500 &&
        oldDate.status === 'RULE_VERIFICATION_REQUIRED' && oldDate.amount === null &&
        unmapped.status === 'RULE_VERIFICATION_REQUIRED' && unmapped.amount === null,
      'TEST O: Percentage slabs (30/70/100%, RBE 35/2024 vs 103/2017) & RULE VERIFICATION REQUIRED fallback',
      `30%=${s30.amount}, 70%=${s70.amount}, 100%=${s100.amount}, 2015=${oldDate.status}`
    );
  }

  // TEST P — 15-day multi-tour with short HQ code ('bvp' vs 'Bhavnagar') + same-day halt dedup (exact ₹7,937.50)
  {
    const raw15Days = [
      { date: '01/01/2027', arrivalDate: '02/01/2027', trainNo: '19218', departureTime: '20:00', arrivalTime: '01:30', from: 'Bhavnagar', to: 'Ahmedabad', objectOfJourney: 'Workshop Inspection at Ahmedabad' },
      // Redundant single-day no-time halt row on 02/01/2027 (must NOT double-count!)
      { date: '02/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Ahmedabad', to: 'Ahmedabad', taPercentage: '100%', amount: 625, objectOfJourney: 'Workshop Inspection at Ahmedabad' },
      { date: '02/01/2027', arrivalDate: '02/01/2027', trainNo: '12934', departureTime: '14:00', arrivalTime: '15:45', from: 'Ahmedabad', to: 'Vadodara', objectOfJourney: 'Divisional Coaching Review at Vadodara' },
      { date: '03/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Vadodara', to: '-', taPercentage: '100%', amount: 625, objectOfJourney: 'Divisional Coaching Review at Vadodara' },
      { date: '04/01/2027', arrivalDate: '04/01/2027', trainNo: '19217', departureTime: '05:30', arrivalTime: '10:30', from: 'Vadodara', to: 'Bhavnagar', objectOfJourney: 'Return to HQ' },
      { date: '05/01/2027', arrivalDate: '05/01/2027', trainNo: '19204', departureTime: '07:00', arrivalTime: '09:00', from: 'Bhavnagar', to: 'Botad', objectOfJourney: 'Signal & Track Inspection' },
      { date: '05/01/2027', arrivalDate: '05/01/2027', trainNo: '19203', departureTime: '12:00', arrivalTime: '14:00', from: 'Botad', to: 'Bhavnagar', objectOfJourney: 'Signal & Track Inspection' },
      { date: '06/01/2027', arrivalDate: '06/01/2027', trainNo: '12972', departureTime: '08:00', arrivalTime: '21:30', from: 'Bhavnagar', to: 'Mumbai Central', objectOfJourney: 'Western Railway HQ Zonal Audit' },
      { date: '07/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Mumbai Central', to: '-', taPercentage: '100%', amount: 625, objectOfJourney: 'Zonal Audit duty' },
      { date: '08/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Mumbai Central', to: '-', taPercentage: '100%', amount: 625, objectOfJourney: 'Zonal Audit duty' },
      { date: '09/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Mumbai Central', to: '-', taPercentage: '100%', amount: 625, objectOfJourney: 'Zonal Audit duty' },
      { date: '10/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Mumbai Central', to: '-', taPercentage: '100%', amount: 625, objectOfJourney: 'Zonal Audit duty' },
      { date: '11/01/2027', arrivalDate: '11/01/2027', trainNo: '12971', departureTime: '00:15', arrivalTime: '13:30', from: 'Mumbai Central', to: 'Bhavnagar', objectOfJourney: 'Return to HQ after Zonal Audit' },
      { date: '12/01/2027', arrivalDate: '12/01/2027', trainNo: '19209', departureTime: '15:30', arrivalTime: '20:30', from: 'Bhavnagar', to: 'Rajkot', objectOfJourney: 'Depot Stores Verification at Rajkot' },
      { date: '13/01/2027', arrivalDate: '14/01/2027', trainNo: '22960', departureTime: '18:00', arrivalTime: '02:30', from: 'Rajkot', to: 'Surat', objectOfJourney: 'Joint Safety Meeting at Surat' },
      { date: '14/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Surat', to: '-', taPercentage: '100%', amount: 625, objectOfJourney: 'Joint safety meeting and inspection at Surat Depot' },
      { date: '15/01/2027', arrivalDate: '15/01/2027', trainNo: '19201', departureTime: '00:30', arrivalTime: '05:15', from: 'Surat', to: 'Bhavnagar', objectOfJourney: 'Return to HQ' },
    ];
    const recomputed = recomputeTaBillFromTimestamps(raw15Days, { headquarter: 'bvp', payLevel: 'Level 2' });
    const contRows = [
      { date: '02/01/2027', particulars: 'Auto-rickshaw from Ahmedabad station to Workshop', km: 8, rate: 15, amount: 120 },
      { date: '06/01/2027', particulars: 'Taxi from Mumbai Central station to Churchgate WR HQ', km: 6, rate: 30, amount: 180 },
      { date: '08/01/2027', particulars: 'Photocopy and binding of Zonal Audit Report', amount: 150 },
      { date: '14/01/2027', particulars: 'Auto-rickshaw from Surat station to Depot Office and back', km: 10, rate: 15, amount: 150 },
      { date: '14/01/2027', particulars: 'Official registered postage', amount: 60 },
    ];
    const summary = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: recomputed,
      contingencyRows: contRows,
    });
    const sumForDate = (d: string) =>
      recomputed.filter((r) => r.date === d).reduce((s, r) => s + Number(r.amount || 0), 0);

    assert(
      sumForDate('01/01/2027') === 187.5 &&
        sumForDate('02/01/2027') === 625 &&
        sumForDate('03/01/2027') === 625 &&
        sumForDate('04/01/2027') === 437.5 &&
        sumForDate('05/01/2027') === 437.5 &&
        sumForDate('06/01/2027') === 625 &&
        sumForDate('07/01/2027') === 625 &&
        sumForDate('08/01/2027') === 625 &&
        sumForDate('09/01/2027') === 625 &&
        sumForDate('10/01/2027') === 625 &&
        sumForDate('11/01/2027') === 625 &&
        sumForDate('12/01/2027') === 437.5 &&
        sumForDate('13/01/2027') === 625 &&
        sumForDate('14/01/2027') === 625 &&
        sumForDate('15/01/2027') === 187.5 &&
        summary.taTotal === 7937.5 &&
        summary.contingencyTotal === 660 &&
        summary.grossEligibleTotal === 8597.5,
      "TEST P: 15-day multi-tour with short HQ code ('bvp') + same-day halt dedup (exact ₹7,937.50 TA + ₹660 Cont.)",
      `ta=${summary.taTotal}, cont=${summary.contingencyTotal}, gross=${summary.grossEligibleTotal}, d02=${sumForDate('02/01/2027')}, d04=${sumForDate('04/01/2027')}, d05=${sumForDate('05/01/2027')}, d12=${sumForDate('12/01/2027')}`
    );
  }

  // TEST Q — Text-based 8 KM rule, Casual Leave on tour, Free B&L / Free Lodging inference
  {
    const rows = recomputeTaBillFromTimestamps(
      [
        { date: '05/03/2027', arrivalDate: '05/03/2027', trainNo: '-', departureTime: '09:00', arrivalTime: '17:00', from: 'Bhavnagar', to: 'Bhavnagar Para', objectOfJourney: 'Local inspection within 8km rule' },
        { date: '15/03/2027', arrivalDate: '15/03/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Udaipur', to: '-', taPercentage: '25%', amount: 156.25, objectOfJourney: 'ZRTI Training (Free Boarding & Lodging)' },
        { date: '17/03/2027', arrivalDate: '17/03/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Udaipur', to: '-', taPercentage: '50%', amount: 312.5, objectOfJourney: 'Official duty (Free Lodging Only)' },
        { date: '18/03/2027', arrivalDate: '18/03/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Udaipur', to: '-', taPercentage: '100%', amount: 625, objectOfJourney: 'Casual Leave on tour' },
      ],
      { headquarter: 'BVP', payLevel: 'Level 2' }
    );
    assert(
      rows[0].taPercentage === '0%' && rows[0].amount === 0 &&
        rows[1].amount === 156.25 &&
        rows[2].amount === 312.5 &&
        rows[3].taPercentage === '0%' && rows[3].amount === 0,
      'TEST Q: Text-inferred 8km rule (0%), Free B&L (25%), Free Lodging (50%), Casual Leave on tour (0%)',
      rows.map((r) => `${r.date}=${r.taPercentage}/₹${r.amount}`).join(', ')
    );
  }

  console.log(`\nSUMMARY: ${passed}/${passed + failed} regression tests PASSED (${failed} failed)\n`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
