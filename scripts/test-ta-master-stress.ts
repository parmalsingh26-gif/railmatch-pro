/**
 * Master High/Advanced Stress & Live E2E Verification Suite (S1–S12)
 * Covers: midnight-split pairs, year boundaries, all 5 Pay Level tiers,
 * pure halt recalculation, hallucinated train number guard, fixed-office auto-category,
 * free boarding/lodging, exact minute slab boundaries, same-day multi-trip union,
 * large 28-TA + 15-Contingency GA-31/WR Excel/PDF/ZIP round-trip read-back,
 * and 3 LIVE Gemini E2E extractions (Normal, Medium 3-Day Tour, Advanced Overnight).
 */

import dotenv from 'dotenv';
import path from 'path';
import ExcelJS from 'exceljs';
dotenv.config({ path: path.join(process.cwd(), '.env') });

import {
  calculateAuthoritativeBillSummary,
  calculateDailyAllowance,
  getDailyTaBaseRate,
  recomputeTaBillFromTimestamps,
  type RecomputableTaRow,
} from '../src/backend/services/taCalculationEngine';
import {
  buildGA31ExcelBuffer,
  buildWesternRailwayExcelBuffer,
  buildPdfBuffer,
  buildZipBundleBuffer,
  extractTaAndContingencyWithAI,
  normalizeContingencyRows,
} from '../src/backend/services/taBillGeneratorService';

let passed = 0;
let failed = 0;

function ok(id: string, cond: boolean, label: string, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  [${id}] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.error(`  FAIL  [${id}] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function main() {
  console.log('\n=== Railway TA & Contingency — Master Stress & Live E2E Suite (S1–S12) ===\n');

  // S1: Midnight-split AI rows (22:40 -> "-", "-" -> 04:20, 23:10 -> "-", "-" -> 04:50)
  {
    const out = recomputeTaBillFromTimestamps(
      [
        { date: '05/01/2027', trainNo: '-', departureTime: '22:40', arrivalTime: '-', from: 'Bhavnagar', to: '-', taPercentage: '100%', amount: 625 },
        { date: '06/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '04:20', from: '-', to: 'Ahmedabad', taPercentage: '100%', amount: 625 },
        { date: '06/01/2027', trainNo: '-', departureTime: '23:10', arrivalTime: '-', from: 'Ahmedabad', to: '-', taPercentage: '100%', amount: 625 },
        { date: '07/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '04:50', from: '-', to: 'Bhavnagar', taPercentage: '100%', amount: 625 },
      ],
      { headquarter: 'Bhavnagar', payLevel: 'Level 2' }
    );
    const total = out.reduce((s, r) => s + (r.amount || 0), 0);
    const has2359 = out.some((r) => r.arrivalTime === '23:59' || r.departureTime === '23:59');
    ok('S1', total === 1000 && !has2359 && out[0].taPercentage === '30%' && out[3].taPercentage === '30%', 'Midnight-split pair gives 30% + 100% + 30% = ₹1,000 (never 3×100% or 23:59)', `total=₹${total}, pcts=${out.map((r) => r.taPercentage).join('/')}`);
  }

  // S2: Year boundary (31/12/2026 22:00 -> 01/01/2027 06:00)
  {
    const out = recomputeTaBillFromTimestamps(
      [
        { date: '31/12/2026', arrivalDate: '01/01/2027', trainNo: '12901', departureTime: '22:00', arrivalTime: '06:00', from: 'HQ', to: 'Dest' },
      ],
      { headquarter: 'HQ', payLevel: 'Level 2' }
    );
    const d1 = calculateDailyAllowance({ travelDate: '2026-12-31', payLevel: 'Level 2', eligibleMinutes: 120 });
    const d2 = calculateDailyAllowance({ travelDate: '2027-01-01', payLevel: 'Level 2', eligibleMinutes: 360 });
    ok('S2', d1.percentage === 30 && d2.percentage === 70 && d1.amount === 187.5 && d2.amount === 437.5 && out.length === 1, 'Year boundary 31 Dec 2026 (2h=30%=₹187.50) -> 01 Jan 2027 (6h=70%=₹437.50)', `d1=₹${d1.amount}, d2=₹${d2.amount}`);
  }

  // S3: All 5 Pay Level tiers + Pure Halt 200% recalculation on Level change
  {
    const tiers = [
      getDailyTaBaseRate('Level 2') === 625,
      getDailyTaBaseRate('Level 6') === 1000,
      getDailyTaBaseRate('Level 10') === 1125,
      getDailyTaBaseRate('Level 12') === 1250,
      getDailyTaBaseRate('Level 14') === 1500,
    ];
    const halt = recomputeTaBillFromTimestamps<RecomputableTaRow>(
      [{ date: '13/05/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Ahmedabad', to: '-', taPercentage: '200%', amount: 1250 }],
      { payLevel: 'Level 6' }
    );
    ok('S3', tiers.every(Boolean) && halt[0].amount === 2000 && halt[0].baseRate === 1000, 'All 5 Pay Level tiers exact & Pure Halt 200% updates on Level 6 (₹2,000)', `haltAmt=₹${halt[0].amount}`);
  }

  // S4: Hallucinated train number guard (dummy 12345/12346/EX-01 stripped; real 12933 kept)
  {
    const out = recomputeTaBillFromTimestamps(
      [
        { date: '05/01/2027', trainNo: '12345', departureTime: '06:00', arrivalTime: '10:00', from: 'A', to: 'B' },
        { date: '05/01/2027', trainNo: '12346', departureTime: '11:00', arrivalTime: '14:00', from: 'B', to: 'C' },
        { date: '05/01/2027', trainNo: '19999', departureTime: '15:00', arrivalTime: '17:00', from: 'C', to: 'D' },
        { date: '05/01/2027', trainNo: '12933', departureTime: '18:00', arrivalTime: '20:30', from: 'D', to: 'A' },
      ],
      { headquarter: 'A', payLevel: 'Level 2' },
      { sourceText: 'Traveled by Train 12933 Karnavati Express', hasAttachments: false }
    );
    ok('S4', out[0].trainNo === '-' && out[1].trainNo === '-' && out[2].trainNo === '-' && out[3].trainNo === '12933', 'Hallucinated train numbers (12345/12346/19999) stripped, real 12933 preserved', out.map((r) => r.trainNo).join(', '));
  }

  // S5: Fixed-office contingency auto-categorization (Printing -> fixed_office, blank km/rate)
  {
    const norm = normalizeContingencyRows([
      { date: '10/02/2027', particulars: 'Printing from Office to Office', km: 0, rate: 'Actual', amount: 100 },
      { date: '10/02/2027', particulars: 'Auto from station to DRM office', km: 8, rate: 15, amount: 120 },
    ]);
    ok('S5', norm[0].category === 'fixed_office' && norm[0].km === '' && norm[0].rate === '' && norm[1].category === 'local_conveyance' && norm[1].km === 8, 'Printing auto-categorized fixed_office (km/rate blank) & Auto -> local_conveyance', `p=${norm[0].category}/${norm[0].km}, a=${norm[1].category}/${norm[1].km}`);
  }

  // S6: Free Boarding & Lodging (25% both free, 50% one free), 8km=0%, leave=0%
  {
    const both = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 6', eligibleMinutes: 900, freeBoarding: true, freeLodging: true });
    const one = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 6', eligibleMinutes: 900, freeLodging: true });
    const km8 = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 6', eligibleMinutes: 900, within8Km: true });
    const lv = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 6', eligibleMinutes: 900, onLeave: true });
    ok('S6', both.amount === 250 && one.amount === 500 && km8.amount === 0 && lv.amount === 0, 'Hospitality/8km/Leave exact (L6: both=₹250, one=₹500, 8km=₹0, leave=₹0)');
  }

  // S7: Exact minute slab boundaries (359m->30%, 360m->70%, 720m->70%, 721m->100%)
  {
    const b359 = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 2', eligibleMinutes: 359 });
    const b360 = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 2', eligibleMinutes: 360 });
    const b720 = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 2', eligibleMinutes: 720 });
    const b721 = calculateDailyAllowance({ travelDate: '2027-01-10', payLevel: 'Level 2', eligibleMinutes: 721 });
    ok('S7', b359.percentage === 30 && b360.percentage === 70 && b720.percentage === 70 && b721.percentage === 100, 'Exact minute boundaries (359m=30%, 360m=70%, 720m=70%, 721m=100%)');
  }

  // S8: Two same-day HQ-separated trips (06:00-14:00 + 18:00-23:00 = 13h = 100% single ₹625!)
  {
    const out = recomputeTaBillFromTimestamps<RecomputableTaRow>(
      [
        { date: '03/02/2027', trainNo: '-', departureTime: '06:00', arrivalTime: '14:00', from: 'HQ', to: 'HQ' },
        { date: '03/02/2027', trainNo: '-', departureTime: '18:00', arrivalTime: '23:00', from: 'HQ', to: 'HQ' },
      ],
      { headquarter: 'HQ', payLevel: 'Level 2' }
    );
    const total = out.reduce((s, r) => s + (r.amount || 0), 0);
    ok('S8', total === 625 && out[1].absenceHours === 13 && out[1].taPercentage === '100%', 'Two same-day HQ trips union cleanly (13h, 100%, single ₹625)', `total=₹${total}, hrs=${out[1].absenceHours}`);
  }

  // S9: Large Monthly Bill (28 TA + 15 Contingency + ₹5,000 advance) -> GA31/WR Excel + PDF + ZIP round-trip
  {
    const taRows = Array.from({ length: 28 }, (_, i) => ({
      date: `${String(i + 1).padStart(2, '0')}/03/2027`,
      trainNo: '12933',
      departureTime: '06:00',
      arrivalTime: '20:00',
      from: 'Surat',
      to: 'Ahmedabad',
      absenceHours: 14,
      taPercentage: '100%',
      amount: 625,
      objectOfJourney: 'Official Inspection',
    }));
    const contRows = Array.from({ length: 15 }, (_, i) => ({
      date: `${String((i % 28) + 1).padStart(2, '0')}/03/2027`,
      particulars: i % 3 === 0 ? `Office printing #${i + 1}` : `Local auto trip #${i + 1}`,
      km: i % 3 === 0 ? '' : 10,
      rate: i % 3 === 0 ? '' : 15,
      amount: i % 3 === 0 ? 120 : 150,
    }));
    // TA = 28 * 625 = 17500; Cont = 5 * 120 + 10 * 150 = 600 + 1500 = 2100; Gross = 19600; Net = 14600
    const prof = { employeeName: 'Stress Test', payLevel: 'Level 2', monthYear: '2027-03', headquarter: 'Surat' };
    const sum = calculateAuthoritativeBillSummary({ profile: prof, taRows, contingencyRows: contRows, taAdvance: 5000 });
    const ga31Xlsx = await buildGA31ExcelBuffer({ profile: prof, taRows, contingencyRows: contRows, taAdvance: 5000 });
    const wrXlsx = await buildWesternRailwayExcelBuffer({ profile: prof, taRows, contingencyRows: contRows, taAdvance: 5000 });
    const ga31Pdf = await buildPdfBuffer({ profile: prof, taRows, contingencyRows: contRows, taAdvance: 5000, billFormat: 'GA31' });
    const wrPdf = await buildPdfBuffer({ profile: prof, taRows, contingencyRows: contRows, taAdvance: 5000, billFormat: 'WR' });
    const zipBuf = await buildZipBundleBuffer({ profile: prof, taRows, contingencyRows: contRows, taAdvance: 5000 }, 'Stress_Bill');

    const wb1 = new ExcelJS.Workbook();
    await wb1.xlsx.load(ga31Xlsx as any);
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(wrXlsx as any);
    const taTotalCell = wb1.getWorksheet('TA Bill')!.getCell(7 + 28 + 1, 9).value as any;
    const contTotalCell1 = wb1.getWorksheet('Contingency')!.getCell(9 + 15 + 1, 5).value as any;
    const contTotalCell2 = wb2.getWorksheet('Contingency')!.getCell(9 + 15 + 1, 5).value as any;

    ok(
      'S9',
      sum.taTotal === 17500 &&
        sum.contingencyTotal === 2100 &&
        sum.netPayable === 14600 &&
        taTotalCell?.result === 17500 &&
        contTotalCell1?.result === 2100 &&
        contTotalCell2?.result === 2100 &&
        ga31Pdf.subarray(0, 5).toString() === '%PDF-' &&
        wrPdf.subarray(0, 5).toString() === '%PDF-' &&
        zipBuf.length > 5000,
      'Large 28-TA + 15-Cont + ₹5k adv GA31/WR Excel cached totals, PDF & ZIP match',
      `TA=${taTotalCell?.result}, ContGA=${contTotalCell1?.result}, ContWR=${contTotalCell2?.result}, Net=₹${sum.netPayable}`
    );
  }

  // S10: Live Gemini E2E #1 — Normal 1-Day Hindi/Hinglish journey (no train no)
  {
    const live1 = await extractTaAndContingencyWithAI({
      profile: { headquarter: 'Bhavnagar', payLevel: 'Level 2', monthYear: '2027-01' },
      manualDetails:
        '5 January 2027 ko subah 06:00 baje Bhavnagar se official work ke liye Ahmedabad gaye, 10:30 baje pahunche. Kaam khatam karke shaam 16:00 baje Ahmedabad se wapas chale aur raat 20:30 baje Bhavnagar HQ pahunche. Koi train number nahi diya.',
    });
    const noFakeTrain = live1.travelData.ta_bill.every((r) => r.trainNo === '-');
    ok('S10', live1.totals.taAmount === 625 && noFakeTrain, 'LIVE E2E #1: Normal 1-day → ₹625 (100%, 14.5h) & zero fake train numbers', `ta=₹${live1.totals.taAmount}, trains=${live1.travelData.ta_bill.map((r) => r.trainNo).join(',')}`);
  }

  // S11: Live Gemini E2E #2 — 3-Day Tour with REAL trains 12933/12934 + halt + Auto + Printing
  {
    const live2 = await extractTaAndContingencyWithAI({
      profile: { headquarter: 'Surat', payLevel: 'Level 2', monthYear: '2026-05' },
      manualDetails: `TA Journey:
Left HQ Surat on 12/05/2026 at 08:00 by Train 12933 to Ahmedabad, arrived 11:30. Purpose: Official Workshop Inspection at ADI.
13/05/2026 full day halt / night stay at Ahmedabad.
14/05/2026 departed Ahmedabad at 16:00 by Train 12934 to Surat, arrived HQ at 19:30.

Contingency:
12/05/2026 - Auto from Ahmedabad station to DRM Office, 8 km, Rs 120
13/05/2026 - Office printing & photocopy, Rs 100`,
    });
    const printRow = live2.travelData.contingency_bill.find((c) => /print|photocopy|xerox/i.test(String(c.particulars || '')) || c.amount === 100);
    const keptRealTrain = live2.travelData.ta_bill.some((r) => String(r.trainNo || '').includes('12933') || String(r.trainNo || '').includes('12934'));
    ok(
      'S11',
      live2.totals.taAmount === 1875 && live2.totals.contingencyAmount === 220 && keptRealTrain && printRow?.category === 'fixed_office',
      'LIVE E2E #2: 3-Day tour TA=₹1,875, Cont=₹220, real train kept, Printing=fixed_office',
      `ta=₹${live2.totals.taAmount}, cont=₹${live2.totals.contingencyAmount}, printCat=${printRow?.category}`
    );
  }

  // S12: Live Gemini E2E #3 — Overnight cross-midnight tour (22:40 -> 04:20 & 23:10 -> 04:50, Level 2 = ₹1,000!)
  {
    const live3 = await extractTaAndContingencyWithAI({
      profile: { headquarter: 'Bhavnagar', payLevel: 'Level 2', monthYear: '2027-01' },
      manualDetails:
        '05/01/2027 ko raat 22:40 baje Bhavnagar se Ahmedabad ke liye rawana hua, 06/01/2027 subah 04:20 baje Ahmedabad pahuncha. Usi din 06/01/2027 ko raat 23:10 baje Ahmedabad se wapas rawana hua aur 07/01/2027 subah 04:50 baje Bhavnagar HQ pahuncha.',
    });
    ok(
      'S12',
      live3.totals.taAmount === 1000,
      'LIVE E2E #3: Overnight 30h10m (3 dates) → exact ₹1,000 (30% + 100% + 30%, NOT ₹1,875)',
      `ta=₹${live3.totals.taAmount}, rows=${JSON.stringify(live3.travelData.ta_bill.map((r) => `${r.date}:${r.taPercentage}:${r.amount}`))}`
    );
  }

  // S13: Exact replay of user's downloaded WR Excel workbook WITH BLANK headquarter!
  {
    const wrReplayRows: RecomputableTaRow[] = [
      { date: '05/01/2027', trainNo: '-', departureTime: '06:00', arrivalTime: '20:30', from: 'Bhavnagar HQ', to: 'Ahmedabad', taPercentage: '100%', amount: 625 },
      { date: '08/01/2027', trainNo: '19218', departureTime: '22:40', arrivalTime: '-', from: 'Bhavnagar', to: 'Ahmedabad', taPercentage: '100%', amount: 625 },
      { date: '09/01/2027', trainNo: '19218', departureTime: '-', arrivalTime: '04:20', from: 'Ahmedabad', to: 'Ahmedabad', taPercentage: '0%', amount: 0 },
      { date: '09/01/2027', trainNo: '19217', departureTime: '23:10', arrivalTime: '-', from: 'Ahmedabad', to: 'Bhavnagar', taPercentage: '100%', amount: 625 },
      { date: '10/01/2027', trainNo: '19217', departureTime: '-', arrivalTime: '04:50', from: 'Ahmedabad', to: 'Bhavnagar HQ', taPercentage: '100%', amount: 625 },
      { date: '15/01/2027', trainNo: '12972', departureTime: '08:00', arrivalTime: '-', from: 'Bhavnagar', to: 'Vadodara', taPercentage: '100%', amount: 625 },
      { date: '16/01/2027', trainNo: '-', departureTime: '-', arrivalTime: '-', from: 'Night Stay @ Vadodara', to: '-', taPercentage: '100%', amount: 625 },
      { date: '17/01/2027', trainNo: '12971', departureTime: '-', arrivalTime: '20:30', from: 'Vadodara', to: 'Bhavnagar HQ', taPercentage: '100%', amount: 625 },
      { date: '22/01/2027', trainNo: '-', departureTime: '07:00', arrivalTime: '12:30', from: 'Bhavnagar HQ', to: 'Botad', taPercentage: '0%', amount: 0 },
      { date: '22/01/2027', trainNo: '-', departureTime: '16:00', arrivalTime: '20:30', from: 'Bhavnagar HQ', to: 'Sihor', taPercentage: '100%', amount: 625 },
    ];
    const fixed = recomputeTaBillFromTimestamps(wrReplayRows, { headquarter: '', payLevel: 'Level 2' });
    const taTotal = fixed.reduce((s, r) => s + (r.amount || 0), 0);
    const sum = calculateAuthoritativeBillSummary({
      profile: { payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: fixed,
      contingencyRows: [],
    });
    const wrXlsx = await buildWesternRailwayExcelBuffer({
      profile: { employeeName: 'parmal', payLevel: 'Level 2', monthYear: '2027-01' },
      taRows: fixed,
      contingencyRows: [],
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(wrXlsx as any);
    const row8Text = String(wb.getWorksheet('WR TA Journal')!.getCell('A8').value || '');
    const cleanCont = normalizeContingencyRows([
      { date: '16/01/2027', mode: 'Printing and photocopy', from: 'Vadodara', to: 'Vadodara', amount: 180 },
      { date: '16/01/2027', particulars: 'Stationery and postage from Vadodara to Vadodara', amount: 150 },
    ]);
    ok(
      'S13',
      taTotal === 3937.5 &&
        sum.taAmountInWords === 'Three Thousand Nine Hundred Thirty Seven Rupees and Fifty Paise Only' &&
        !row8Text.includes('Level-Level') &&
        row8Text.includes('Level-2') &&
        cleanCont[0].particulars === 'Printing and photocopy' &&
        cleanCont[1].particulars === 'Stationery and postage',
      'Blank-HQ workbook replay exact ₹3,937.50, WR Row 8 "Level-2", clean fixed-office particulars',
      `taTotal=₹${taTotal}, row8="${row8Text.trim()}", cont0="${cleanCont[0].particulars}"`
    );
  }

  console.log(`\nSUMMARY: ${passed}/${passed + failed} master stress checks PASSED (${failed} failed)\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
