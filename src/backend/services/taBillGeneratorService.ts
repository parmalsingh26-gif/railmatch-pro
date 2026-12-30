import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import JSZip from 'jszip';
import { GoogleGenAI, Type } from '@google/genai';
import { ENV } from '../config/env';
import {
  numberToWords,
  calculateAuthoritativeBillSummary,
  evaluateJourneyTimeline,
  validateBillMonthAlignment,
  validateContingencyItems,
  OFFICIAL_TA_RULE_TABLES,
  recomputeTaBillFromTimestamps,
  inferContingencyCategory,
  getDailyTaBaseRate as engineGetDailyTaBaseRate,
  type AuthoritativeBillSummary,
} from './taCalculationEngine';

export {
  numberToWords,
  calculateAuthoritativeBillSummary,
  evaluateJourneyTimeline,
  validateBillMonthAlignment,
  validateContingencyItems,
  OFFICIAL_TA_RULE_TABLES,
  recomputeTaBillFromTimestamps,
  type AuthoritativeBillSummary,
};

const TA_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'] as const;

export type BillFormat = 'GA31' | 'WR';

export interface ProfilePayload {
  employeeName?: string;
  basicPay?: string;
  payLevel?: string;
  designation?: string;
  department?: string;
  appointmentDate?: string;
  pfNo?: string;
  ticketNo?: string;
  passNo?: string;
  headquarter?: string;
  monthYear?: string;
  billFormatPreference?: BillFormat;
  billUnit?: string;
}

export interface TABillRow {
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
}

export interface ContingencyRow {
  date?: string;
  particulars?: string;
  category?: 'local_conveyance' | 'fixed_office' | 'lodging' | 'other' | string;
  km?: string | number;
  rate?: string | number;
  amount?: number;
  receiptNo?: string;
  attachmentName?: string;
  approvalStatus?: string;
  budgetHead?: string;
}

export interface ExcelBuildParams {
  profile: ProfilePayload;
  taRows: TABillRow[];
  contingencyRows: ContingencyRow[];
  totalTaAmount?: number;
  totalContingencyAmount?: number;
  eligibleJourneyExpenses?: number;
  taAdvance?: number;
  previousPayments?: number;
  billFormat?: BillFormat;
}

export function normalizeBillFormat(v: unknown): BillFormat {
  return v === 'WR' ? 'WR' : 'GA31';
}

export function getDailyTaBaseRate(payLevel?: string, effectiveDateIso?: string): number {
  return engineGetDailyTaBaseRate(payLevel, effectiveDateIso);
}

/**
 * Post-processing sanitizer for TA rows — enforces dash '-' for midnight splits & halt rows
 * while preserving meaningful station stay names like "Night Stay @ Jodhpur".
 */
export function sanitizeTaBillRows(rows: any[]): TABillRow[] {
  const fixDash = (val: any): any => {
    if (!val) return '-';
    const str = String(val).trim().toLowerCase();
    if (
      str === '00:00' ||
      str === '24:00' ||
      str === '0:00' ||
      str === '_' ||
      str === 'none' ||
      str === 'n/a' ||
      str === 'na' ||
      str.includes('outstation')
    ) {
      return '-';
    }
    return val;
  };

  return rows.map((row: any) => {
    const cleanRow = { ...row };
    cleanRow.departureTime = fixDash(cleanRow.departureTime);
    cleanRow.arrivalTime = fixDash(cleanRow.arrivalTime);
    cleanRow.to = fixDash(cleanRow.to);
    cleanRow.trainNo = fixDash(cleanRow.trainNo);

    if (cleanRow.from) {
      const fromStr = String(cleanRow.from).trim().toLowerCase();
      if (fromStr === '_' || fromStr === 'none' || fromStr.includes('outstation')) {
        cleanRow.from = '-';
      }
    } else {
      cleanRow.from = '-';
    }

    const ta = String(cleanRow.taPercentage ?? '');
    const fromLower = String(cleanRow.from).toLowerCase();

    const isHaltPct =
      ta.includes('200') ||
      ta.includes('300') ||
      ta.includes('400') ||
      ta.includes('500') ||
      ta.includes('600');
    const isHaltKeyword =
      fromLower.includes('stay') ||
      fromLower.includes('leave') ||
      fromLower.includes(' cl') ||
      fromLower.includes('sick');

    if (isHaltPct || isHaltKeyword) {
      cleanRow.departureTime = '-';
      cleanRow.arrivalTime = '-';
      cleanRow.to = '-';
      cleanRow.trainNo = '-';
      if (cleanRow.from === '-') {
        cleanRow.from = 'Night Stay / Leave';
      }
    }

    return cleanRow;
  });
}

export function normalizeContingencyRows(raw: any[]): ContingencyRow[] {
  const stripMunicipal = (s: string) =>
    s
      .replace(/\s*\(municipal rates applied\)/gi, '')
      .replace(/\s*\(municipal rate applied\)/gi, '')
      .trim();

  return raw.map((r: any) => {
    let particulars = r?.particulars;
    const modeStr = String(r?.mode || '').trim();
    const fromStr = String(r?.from || '').trim();
    const toStr = String(r?.to || '').trim();
    const samePlace = fromStr && toStr && fromStr.toLowerCase() === toStr.toLowerCase();
    const modeIsFixedOffice = inferContingencyCategory({ category: r?.category, particulars: modeStr || particulars }) === 'fixed_office';

    if (!particulars || String(particulars).trim() === '') {
      const parts: string[] = [];
      if (modeStr) parts.push(modeStr);
      if (!modeIsFixedOffice && !samePlace) {
        if (fromStr && toStr && fromStr !== '-' && toStr !== '-') parts.push(`from ${fromStr} to ${toStr}`);
        else if (fromStr && fromStr !== '-') parts.push(`from ${fromStr}`);
        else if (toStr && toStr !== '-') parts.push(`to ${toStr}`);
      }
      particulars = parts.join(' ') || '-';
    } else {
      particulars = stripMunicipal(String(particulars));
      particulars = particulars.replace(/\(([^()]+)\)\s*\(\1\)/g, '($1)');
      const half = Math.floor(particulars.length / 2);
      const first = particulars.slice(0, half).trim();
      const secondRaw = particulars.slice(half).trim();
      const secondUnwrapped = secondRaw.replace(/^\((.+)\)$/, '$1').trim();
      if (secondUnwrapped.toLowerCase() === first.toLowerCase() && first.length > 4) {
        particulars = first;
      }
      // Strip redundant "from X to X" on fixed-office or identical-place descriptions
      particulars = particulars.replace(/\s+from\s+([^,]+?)\s+to\s+\1\b/gi, '').trim();
    }
    const rawAmount =
      typeof r?.amount === 'number'
        ? r.amount
        : parseFloat(String(r?.amount ?? '0')) || 0;
    const inferredCategory = inferContingencyCategory({ category: r?.category, particulars });
    const rawKm = r?.kms ?? r?.km;
    const rawRate = r?.rate;
    const isFixedOffice = inferredCategory === 'fixed_office';
    const km = isFixedOffice && (rawKm === 0 || rawKm === '0' || rawKm === '-' || rawKm === undefined) ? '' : (rawKm ?? undefined);
    const rate = isFixedOffice && (rawRate === 0 || rawRate === '0' || rawRate === '-' || String(rawRate).toLowerCase() === 'actual' || rawRate === undefined) ? '' : (rawRate ?? undefined);
    return {
      date: r?.date ?? '-',
      particulars,
      category: inferredCategory,
      km,
      rate,
      receiptNo: r?.receiptNo ?? undefined,
      attachmentName: r?.attachmentName ?? undefined,
      approvalStatus: r?.approvalStatus ?? undefined,
      budgetHead: r?.budgetHead ?? undefined,
      amount: rawAmount,
    };
  });
}

export function snapshotForHistory(
  profile: ProfilePayload,
  travelData: { ta_bill?: unknown[]; contingency_bill?: unknown[] }
) {
  return {
    profile: JSON.parse(JSON.stringify(profile)),
    travelData: JSON.parse(
      JSON.stringify({
        ta_bill: travelData?.ta_bill ?? [],
        contingency_bill: travelData?.contingency_bill ?? [],
      })
    ),
  };
}

export function tallyTaPercentSummary(rows: TABillRow[]): { n100: number; n70: number; n30: number } {
  let n100 = 0;
  let n70 = 0;
  let n30 = 0;
  for (const r of rows) {
    const m = String(r.taPercentage ?? '').match(/([\d.]+)/);
    const n = m ? parseFloat(m[1]) : NaN;
    if (!Number.isFinite(n) || n <= 0) continue;
    const full = Math.floor(n / 100);
    n100 += full;
    const rem = Math.round(n - full * 100);
    if (rem >= 70) n70 += 1;
    else if (rem >= 30) n30 += 1;
  }
  return { n100, n70, n30 };
}

function excelColToNumber(letters: string): number {
  let n = 0;
  for (let i = 0; i < letters.length; i++) {
    n = n * 26 + (letters.charCodeAt(i) - 64);
  }
  return n;
}

function applyOuterBorderMedium(
  ws: ExcelJS.Worksheet,
  startCol: string,
  startRow: number,
  endCol: string,
  endRow: number
) {
  const sc = excelColToNumber(startCol);
  const ec = excelColToNumber(endCol);
  const medium = { style: 'thin' as const, color: { argb: 'FF333333' } };
  for (let row = startRow; row <= endRow; row++) {
    for (let c = sc; c <= ec; c++) {
      const cell = ws.getRow(row).getCell(c);
      const prev = cell.border || {};
      cell.border = {
        ...prev,
        top: row === startRow ? medium : prev.top,
        bottom: row === endRow ? medium : prev.bottom,
        left: c === sc ? medium : prev.left,
        right: c === ec ? medium : prev.right,
      };
    }
  }
}

const TA_OBJECT_J_HEADER = 'यात्रा का उद्देश्य Object of journey';

function widthForObjectOfJourneyColumn(header: string, rows: TABillRow[]): number {
  const measure = (s: string) => {
    let units = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c >= 0x0900 && c <= 0x0dff) units += 1.28;
      else if (c > 127) units += 1.15;
      else units += 1;
    }
    return Math.ceil(units * 1.06 + 2.5);
  };
  let max = measure(header);
  for (const d of rows) {
    const t = String(d?.objectOfJourney ?? '');
    if (t) max = Math.max(max, measure(t));
  }
  return Math.min(70, Math.max(26, max));
}

export function buildGA31ExcelBuffer(params: ExcelBuildParams): Promise<ExcelJS.Buffer> {
  const { profile, taRows, contingencyRows } = params;
  const summary = calculateAuthoritativeBillSummary({
    profile,
    taRows,
    contingencyRows,
    eligibleJourneyExpenses: params.eligibleJourneyExpenses,
    taAdvance: params.taAdvance,
    previousPayments: params.previousPayments,
  });
  const totalTaAmount = summary.taTotal;
  const {
    employeeName,
    basicPay,
    payLevel,
    designation,
    department,
    appointmentDate,
    pfNo,
    ticketNo,
    passNo,
    headquarter,
    monthYear,
  } = profile;

  const applyThinBorder = (cell: ExcelJS.Cell) => {
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  };

  const applyDoubleBottomBorder = (cell: ExcelJS.Cell) => {
    cell.border = {
      ...(cell.border || {}),
      bottom: { style: 'double' },
      left: cell.border?.left || { style: 'thin' },
      right: cell.border?.right || { style: 'thin' },
      top: cell.border?.top || { style: 'thin' },
    };
  };

  const styleTableHeaderRow = (row: ExcelJS.Row) => {
    row.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A2E2E' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      applyThinBorder(cell);
    });
    row.height = 22;
  };

  const styleProfileLabel = (cell: ExcelJS.Cell) => {
    cell.font = { bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  };

  const styleProfileValue = (cell: ExcelJS.Cell) => {
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  };

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IRMutual TA Studio (irmutual.in)';
  workbook.created = new Date();

  const ta = workbook.addWorksheet('TA Bill');
  ta.views = [{ showGridLines: false }];
  ta.pageSetup.paperSize = 9;
  ta.pageSetup.orientation = 'landscape';
  ta.pageSetup.fitToPage = true;
  ta.pageSetup.fitToWidth = 1;
  ta.pageSetup.fitToHeight = 0;
  ta.pageSetup.margins = { left: 0.2, right: 0.2, top: 0.4, bottom: 0.4, header: 0, footer: 0 };

  ta.getColumn(1).width = 12;
  ta.getColumn(2).width = 14;
  ta.getColumn(3).width = 19;
  ta.getColumn(4).width = 12;
  ta.getColumn(5).width = 16;
  ta.getColumn(6).width = 16;
  ta.getColumn(7).width = 12;
  ta.getColumn(8).width = 10;
  ta.getColumn(9).width = 14;
  ta.getColumn(10).width = widthForObjectOfJourneyColumn(TA_OBJECT_J_HEADER, taRows);

  ta.getCell('A1').value = 'प. रे.';
  ta.getCell('A1').font = { bold: true };
  ta.getCell('A2').value = 'W.R.';
  ta.getCell('A2').font = { bold: true };

  ta.getCell('J1').value = 'जी 37 एफ/आर 4 G 37 F/R4';
  ta.getCell('J1').font = { bold: true };
  ta.getCell('J1').alignment = { horizontal: 'right', vertical: 'middle' };
  ta.getCell('J2').value = 'एस.आर.जी/जी.1677 S.R. G/G.1677';
  ta.getCell('J2').font = { bold: true };
  ta.getCell('J2').alignment = { horizontal: 'right', vertical: 'middle' };

  ta.mergeCells('A3:J3');
  ta.getCell('A3').value =
    'यात्रा-भत्ता विवरण TRAVELLING ALLOWANCE JOURNAL\nकिन नियमों से शासित RULES BY WHICH GOVERNED';
  ta.getCell('A3').font = { bold: true, size: 13 };
  ta.getCell('A3').alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  ta.getRow(3).height = 44;

  const introParagraphs = [
    `${department || ''} शाखा Branch ${headquarter || ''} मंडल/जिले का सदर मुकाम Division/District Headquarters at ${headquarter || ''}`,
    `काम का विवरण जिसके लिए Journal of duties performed by श्री. ${employeeName || ''} (PF No. ${pfNo || ''}) T.No.-${ticketNo || ''} ने for ${monthYear || ''} मे भत्ता मांगा है is claimed.`,
    `पदनाम Designation- ${designation || ''} , नियुक्ति की तारीख Date of Appointment ${appointmentDate || ''}`,
  ];
  ta.mergeCells('A4:J4');
  ta.getCell('A4').value = introParagraphs.join('\n\n');
  ta.getCell('A4').font = { size: 11 };
  ta.getCell('A4').alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
  const colWidthSum = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].reduce(
    (s, i) => s + Number(ta.getColumn(i).width ?? 10),
    0
  );
  const approxCharsPerWrappedRow = Math.max(44, Math.floor(colWidthSum * 4.65));
  let introWrappedLines = 0;
  for (const para of introParagraphs) {
    introWrappedLines += Math.max(1, Math.ceil(para.length / approxCharsPerWrappedRow));
  }
  introWrappedLines += Math.max(0, introParagraphs.length - 1);
  ta.getRow(4).height = Math.min(400, Math.max(110, Math.round(22 + introWrappedLines * 16)));

  ta.getCell('A5').value = 'T.No.';
  styleProfileLabel(ta.getCell('A5'));
  ta.getCell('C5').value = 'Pass No./UPN No.';
  styleProfileLabel(ta.getCell('C5'));
  ta.getCell('E5').value = 'PF No.';
  styleProfileLabel(ta.getCell('E5'));
  ta.getCell('G5').value = 'Basic Pay:';
  styleProfileLabel(ta.getCell('G5'));
  ta.getCell('I5').value = 'Pay Level:';
  styleProfileLabel(ta.getCell('I5'));
  ta.getCell('B5').value = ticketNo ?? '';
  styleProfileValue(ta.getCell('B5'));
  ta.getCell('D5').value = passNo ?? '';
  styleProfileValue(ta.getCell('D5'));
  ta.getCell('F5').value = pfNo ?? '';
  styleProfileValue(ta.getCell('F5'));
  ta.getCell('H5').value = basicPay ?? '';
  styleProfileValue(ta.getCell('H5'));
  ta.getCell('J5').value = payLevel ?? '';
  styleProfileValue(ta.getCell('J5'));
  ta.getRow(5).height = 24;

  for (let r = 4; r <= 5; r++) {
    for (let c = 1; c <= 10; c++) {
      applyThinBorder(ta.getRow(r).getCell(c));
    }
  }

  ta.getRow(6).height = 6;
  const headerRowIndex = 7;
  ta.getRow(headerRowIndex).values = [
    'Date',
    'Train/Bus No',
    'Dep. Time',
    'Arr. Time',
    'From',
    'To',
    'Absence Hrs',
    'TA %',
    'Amount (₹)',
    TA_OBJECT_J_HEADER,
  ];
  styleTableHeaderRow(ta.getRow(headerRowIndex));

  const jColWidth = ta.getColumn(10).width ?? 30;
  const approxCharsPerWrappedLine = Math.max(10, Math.floor(Number(jColWidth) * 1.12));

  const dataStartRow = headerRowIndex + 1;
  let rowIndex = dataStartRow;
  for (const d of taRows) {
    const row = ta.getRow(rowIndex++);
    row.getCell(1).value = d?.date ?? null;
    row.getCell(2).value = d?.trainNo ?? null;
    row.getCell(3).value = d?.departureTime ?? null;
    row.getCell(4).value = d?.arrivalTime ?? null;
    row.getCell(5).value = d?.from ?? null;
    row.getCell(6).value = d?.to ?? null;
    row.getCell(7).value = Number(d?.absenceHours ?? 0) || 0;
    row.getCell(8).value = d?.taPercentage ?? null;
    row.getCell(9).value = Number(d?.amount ?? 0) || 0;
    row.getCell(10).value = d?.objectOfJourney ?? null;

    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      applyThinBorder(cell);
      const isNumeric = c === 7 || c === 9;
      cell.alignment = {
        vertical: 'middle',
        horizontal: isNumeric ? 'right' : 'left',
        wrapText: true,
      };
    }
    row.getCell(7).numFmt = '0.00';
    row.getCell(9).numFmt = '#,##0.00';
    const ojText = String(d?.objectOfJourney ?? '');
    const ojWrapLines = ojText ? Math.ceil(ojText.length / approxCharsPerWrappedLine) : 1;
    const dateLines = String(d?.date ?? '').split(/\n/).length;
    const fromWrapLines = d?.from ? Math.ceil(String(d.from).length / 16) : 1;
    const toWrapLines = d?.to ? Math.ceil(String(d.to).length / 16) : 1;
    const maxLines = Math.max(ojWrapLines, dateLines, fromWrapLines, toWrapLines);
    row.height = Math.min(160, Math.max(20, 14 + maxLines * 16));
    row.commit();
  }

  const totalRowIndex = rowIndex;
  const totalRow = ta.getRow(totalRowIndex);
  totalRow.getCell(8).value = 'GRAND TOTAL';
  totalRow.getCell(8).font = { bold: true };
  totalRow.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' };
  totalRow.getCell(9).value =
    taRows.length === 0 ? 0 : { formula: `SUM(I${dataStartRow}:I${totalRowIndex - 1})`, result: totalTaAmount };
  totalRow.getCell(9).font = { bold: true };
  totalRow.getCell(9).numFmt = '#,##0.00';
  for (let c = 1; c <= 10; c++) applyThinBorder(totalRow.getCell(c));
  applyDoubleBottomBorder(totalRow.getCell(9));
  totalRow.height = 18;
  totalRow.commit();

  const wordsRowIndex = totalRowIndex + 1;
  ta.mergeCells(`A${wordsRowIndex}:J${wordsRowIndex}`);
  ta.getCell(`A${wordsRowIndex}`).value = `Total Amount in Words: ${summary.taAmountInWords}`;
  ta.getCell(`A${wordsRowIndex}`).font = { bold: true, italic: true, size: 11 };
  ta.getCell(`A${wordsRowIndex}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  ta.getRow(wordsRowIndex).height = 18;

  let extraOffset = 0;
  if (summary.totalDeductions > 0 || summary.eligibleJourneyExpenses > 0) {
    const netRow = wordsRowIndex + 1;
    ta.mergeCells(`A${netRow}:J${netRow}`);
    const netLabel =
      summary.recoveryAmount > 0
        ? `Gross (TA + Cont${summary.eligibleJourneyExpenses > 0 ? ' + Journey' : ''}): Rs. ${summary.grossEligibleTotal.toFixed(2)}  |  Less Advance/Paid: Rs. ${summary.totalDeductions.toFixed(2)}  |  Excess / Recovery Due: Rs. ${summary.recoveryAmount.toFixed(2)} (${summary.recoveryAmountInWords})`
        : `Gross (TA + Cont${summary.eligibleJourneyExpenses > 0 ? ' + Journey' : ''}): Rs. ${summary.grossEligibleTotal.toFixed(2)}  |  Less Advance/Paid: Rs. ${summary.totalDeductions.toFixed(2)}  |  Net Payable: Rs. ${summary.netPayable.toFixed(2)} (${summary.netPayableInWords})`;
    ta.getCell(`A${netRow}`).value = netLabel;
    ta.getCell(`A${netRow}`).font = { bold: true, size: 10 };
    ta.getCell(`A${netRow}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    ta.getRow(netRow).height = 20;
    extraOffset = 1;
  }

  const applyRowBorderAthroughI = (rowNum: number) => {
    for (let c = 1; c <= 9; c++) applyThinBorder(ta.getRow(rowNum).getCell(c));
  };

  const spacerBelowWordsRow = wordsRowIndex + 1 + extraOffset;
  ta.mergeCells(`A${spacerBelowWordsRow}:J${spacerBelowWordsRow}`);
  ta.getRow(spacerBelowWordsRow).height = 10;

  let r = wordsRowIndex + 2 + extraOffset;
  ta.mergeCells(`A${r}:J${r}`);
  ta.getCell(`A${r}`).value =
    'मैं प्रमाणित करता हूँ कि उपर्युक्त कर्मचारी बिल में दिए गए समय के लिए रेलवे के काम से सदर मुकाम स्टेशन से बाहर गया था। उसने रेल/स्टीमर/सड़क/हवाई जहाज में जो यात्रा की है उसके लिए उसे सरकारी स्थानीय निधि से मुक्त टिकट दिया गया/नहीं दिया गया, मुफ्त सवारी दी गयी/नहीं दी गयी।';
  ta.getCell(`A${r}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  ta.getCell(`A${r}`).font = { size: 11 };
  ta.getRow(r).height = 55;

  ta.mergeCells(`A${r + 1}:J${r + 1}`);
  ta.getCell(`A${r + 1}`).value =
    'I hereby certify that the above mentioned was absent on duty from his Headquarter’s station during the period charged for in the bill on railway business and that the officer performed the journey by Railway/Sea/Road/Air and was allowed/not allowed free pass or locomotion at the expense of Government Local Fund.';
  ta.getCell(`A${r + 1}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  ta.getCell(`A${r + 1}`).font = { size: 11 };
  ta.getRow(r + 1).height = 55;

  applyRowBorderAthroughI(r);
  applyRowBorderAthroughI(r + 1);
  ta.mergeCells(`A${r + 2}:J${r + 2}`);
  ta.mergeCells(`A${r + 3}:J${r + 3}`);
  ta.mergeCells(`A${r + 4}:J${r + 4}`);
  ta.getRow(r + 2).height = 12;
  ta.getRow(r + 3).height = 12;
  ta.getRow(r + 4).height = 12;

  r = r + 5;
  const sigAlign = { horizontal: 'center' as const, vertical: 'bottom' as const, wrapText: true };
  const sigFont = { bold: true };

  ta.mergeCells(`A${r}:C${r}`);
  ta.getCell(`A${r}`).value = 'प्रति हस्ताक्षर\nCountersigned.';
  ta.getCell(`A${r}`).font = sigFont;
  ta.getCell(`A${r}`).alignment = sigAlign;

  ta.mergeCells(`D${r}:F${r}`);
  ta.getCell(`D${r}`).value = 'नियंत्रक अधिकारी\nControlling Officer.';
  ta.getCell(`D${r}`).font = sigFont;
  ta.getCell(`D${r}`).alignment = sigAlign;

  ta.mergeCells(`G${r}:I${r}`);
  ta.getCell(`G${r}`).value = 'कार्यालय के प्रधान के हस्ताक्षर\nSignature of Head of Office.';
  ta.getCell(`G${r}`).font = sigFont;
  ta.getCell(`G${r}`).alignment = sigAlign;

  ta.getCell(`J${r}`).value = 'यात्रा भत्ता लेनेवाले के हस्ताक्षर\nSignature of Officer Claiming TA';
  ta.getCell(`J${r}`).font = sigFont;
  ta.getCell(`J${r}`).alignment = sigAlign;
  ta.getRow(r).height = 100;
  applyOuterBorderMedium(ta, 'A', r, 'C', r);
  applyOuterBorderMedium(ta, 'D', r, 'F', r);
  applyOuterBorderMedium(ta, 'G', r, 'I', r);
  applyOuterBorderMedium(ta, 'J', r, 'J', r);

  ta.mergeCells(`A${r + 1}:J${r + 1}`);
  ta.mergeCells(`A${r + 2}:J${r + 2}`);
  ta.getRow(r + 1).height = 14;
  ta.getRow(r + 2).height = 14;

  r = r + 3;
  ta.mergeCells(`A${r}:J${r}`);
  ta.getCell(`A${r}`).value =
    'नोट: एक रेलवे से दूसरे रेलवे में बदली होने पर जो यात्रा भत्ता मांगा जाए, उस बिल में वह स्पष्ट लिख देना चाहिए कि सरकार की ओर से यात्रा के लिए मुफ्त टिकट या मुफ्त सवारी दी गयी या नहीं दी गयी।';
  ta.getCell(`A${r}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  ta.getCell(`A${r}`).font = { italic: true, size: 10 };
  ta.getRow(r).height = 45;

  ta.mergeCells(`A${r + 1}:J${r + 1}`);
  ta.getCell(`A${r + 1}`).value =
    'Note: On T.A Bills of transfer from one railway to another, a certificate whether or not a free pass or locomotion at government expense was allowed should be recorded.';
  ta.getCell(`A${r + 1}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  ta.getCell(`A${r + 1}`).font = { italic: true, size: 10 };
  ta.getRow(r + 1).height = 45;
  applyRowBorderAthroughI(r);
  applyRowBorderAthroughI(r + 1);
  ta.pageSetup.printArea = `A1:J${r + 1}`;

  // Worksheet 2: Contingency (Conveyance) Bill
  const cont = workbook.addWorksheet('Contingency');
  cont.views = [{ showGridLines: false }];
  cont.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  cont.getColumn(1).width = 22;
  cont.getColumn(2).width = 40;
  cont.getColumn(3).width = 10;
  cont.getColumn(4).width = 14;
  cont.getColumn(5).width = 14;

  cont.mergeCells('A1:E2');
  cont.getCell('A1').value = 'CONTINGENCY (CONVEYANCE) BILL';
  cont.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF0A2E2E' } };
  cont.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  cont.getRow(1).height = 24;
  cont.getRow(2).height = 20;
  for (let c = 1; c <= 5; c++) cont.getRow(2).getCell(c).border = { bottom: { style: 'thick', color: { argb: 'FF0A2E2E' } } };

  const contProfileFont: Partial<ExcelJS.Font> = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
  const contValueFont: Partial<ExcelJS.Font> = { size: 10 };
  const contLabelFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };

  const contProfileRows: [string, string, string, string][] = [
    ['Name:', employeeName || '', 'PF No:', pfNo || ''],
    ['Designation:', designation || '', 'Department:', department || ''],
    ['Basic Pay:', basicPay || '', 'Pay Level:', payLevel || ''],
    ['Month & Year:', monthYear || '', 'Headquarters:', headquarter || ''],
  ];
  for (let pi = 0; pi < contProfileRows.length; pi++) {
    const rowNum = 3 + pi;
    const row = cont.getRow(rowNum);
    const [lbl1, val1, lbl2, val2] = contProfileRows[pi];
    row.getCell(1).value = lbl1;
    row.getCell(1).font = contProfileFont;
    row.getCell(1).fill = contLabelFill;
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(2).value = val1;
    row.getCell(2).font = contValueFont;
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    row.getCell(3).value = lbl2;
    row.getCell(3).font = contProfileFont;
    row.getCell(3).fill = contLabelFill;
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    cont.mergeCells(`D${rowNum}:E${rowNum}`);
    row.getCell(4).value = val2;
    row.getCell(4).font = contValueFont;
    row.getCell(4).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let c = 1; c <= 5; c++) applyThinBorder(row.getCell(c));
    row.height = 20;
  }

  cont.getRow(7).height = 6;
  cont.getRow(8).height = 6;

  const cHeader = 9;
  cont.getRow(cHeader).values = ['Date', 'Particulars', 'KM', 'Rate/Km', 'Amount (₹)'];
  styleTableHeaderRow(cont.getRow(cHeader));
  const cStart = cHeader + 1;
  let cr = cStart;
  for (const d of contingencyRows) {
    const row = cont.getRow(cr++);
    row.getCell(1).value = d?.date ?? null;
    row.getCell(2).value = d?.particulars ?? null;
    row.getCell(3).value = d?.km ?? null;
    row.getCell(4).value = d?.rate ?? null;
    row.getCell(5).value = Number(d?.amount ?? 0) || 0;
    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      applyThinBorder(cell);
      cell.alignment = { vertical: 'middle', horizontal: c === 5 ? 'right' : 'left', wrapText: true };
    }
    row.getCell(5).numFmt = '#,##0.00';
    const wrapLines = Math.max(1, Math.ceil(String(d?.particulars ?? '').length / 55));
    row.height = Math.min(100, Math.max(20, 14 + wrapLines * 16));
    row.commit();
  }
  const cTotalRow = cont.getRow(cr);
  cTotalRow.getCell(4).value = 'GRAND TOTAL';
  cTotalRow.getCell(4).font = { bold: true };
  cTotalRow.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };
  cTotalRow.getCell(5).value =
    contingencyRows.length === 0 ? 0 : { formula: `SUM(E${cStart}:E${cr - 1})`, result: summary.contingencyTotal };
  cTotalRow.getCell(5).font = { bold: true };
  cTotalRow.getCell(5).numFmt = '#,##0.00';
  for (let c = 1; c <= 5; c++) applyThinBorder(cTotalRow.getCell(c));
  applyDoubleBottomBorder(cTotalRow.getCell(5));
  cTotalRow.height = 18;
  cTotalRow.commit();

  const cWordsRow = cr + 1;
  cont.mergeCells(`A${cWordsRow}:E${cWordsRow}`);
  cont.getCell(`A${cWordsRow}`).value = `Total Amount in Words: ${summary.contingencyAmountInWords}`;
  cont.getCell(`A${cWordsRow}`).font = { bold: true, italic: true, size: 10 };
  cont.getCell(`A${cWordsRow}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  cont.getRow(cWordsRow).height = 18;

  let cFooter = cr + 3;
  cont.mergeCells(`A${cFooter}:E${cFooter}`);
  cont.getCell(`A${cFooter}`).value =
    'Certified that the above expenses have actually been paid by me in discharge of railway duty and the amount claimed has been actually spent and that the expenditure was necessary and unavoidable.';
  cont.getCell(`A${cFooter}`).font = { italic: true, size: 10 };
  cont.getCell(`A${cFooter}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  cont.getRow(cFooter).height = 55;
  cFooter += 4;

  const sigLines = [
    { left: 'Signature', center: 'Signature', right: 'Signature', isBold: true, isBlank: false },
    { left: 'Head of Office', center: 'Controlling Officer', right: 'Employee', isBold: true, isBlank: false },
    { left: '', center: '', right: '', isBold: false, isBlank: true },
    { left: 'Designation : ___________', center: 'Designation : ___________', right: 'Designation : ___________', isBold: false, isBlank: false },
    { left: 'Station :  _______________', center: 'Station :  _______________', right: 'Station :  _______________', isBold: false, isBlank: false },
    { left: 'Date :  _________________', center: 'Date :  _________________', right: 'Date :  _________________', isBold: false, isBlank: false },
  ];
  for (const sl of sigLines) {
    const row = cont.getRow(cFooter);
    row.getCell(1).value = sl.left;
    row.getCell(1).font = { bold: sl.isBold, size: 10 };
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
    row.getCell(2).value = sl.center;
    row.getCell(2).font = { bold: sl.isBold, size: 10 };
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
    cont.mergeCells(`C${cFooter}:D${cFooter}`);
    row.getCell(3).value = sl.right;
    row.getCell(3).font = { bold: sl.isBold, size: 10 };
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
    row.height = sl.isBlank ? 14 : 22;
    cFooter++;
  }

  return workbook.xlsx.writeBuffer();
}

export function buildWesternRailwayExcelBuffer(params: ExcelBuildParams): Promise<ExcelJS.Buffer> {
  const { profile, taRows, contingencyRows } = params;
  const summary = calculateAuthoritativeBillSummary({
    profile,
    taRows,
    contingencyRows,
    eligibleJourneyExpenses: params.eligibleJourneyExpenses,
    taAdvance: params.taAdvance,
    previousPayments: params.previousPayments,
  });
  const totalTaAmount = summary.taTotal;
  const totalContingencyAmount = summary.contingencyTotal;
  const {
    employeeName = '',
    basicPay = '',
    payLevel = '',
    designation = '',
    pfNo = '',
    headquarter = '',
    monthYear = '',
    appointmentDate = '',
    billUnit: profileBillUnit,
  } = profile;
  const billUnit = (profileBillUnit && String(profileBillUnit).trim()) || '822102';
  const doa = appointmentDate ?? '';

  const F: Partial<ExcelJS.Font> = { name: 'Calibri', size: 11 };
  const FB: Partial<ExcelJS.Font> = { name: 'Calibri', size: 11, bold: true };
  const applyThinBorder = (cell: ExcelJS.Cell) => {
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  };
  const setFont = (cell: ExcelJS.Cell, bold = false) => {
    cell.font = { ...(bold ? FB : F) };
  };

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IRMutual TA Studio (irmutual.in)';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('WR TA Journal');
  ws.views = [{ showGridLines: false }];
  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.2, right: 0.2, top: 0.4, bottom: 0.4, header: 0, footer: 0 },
  };

  [14, 10, 9, 9, 12, 12, 8, 11, 26, 12].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  ws.mergeCells('A1:J1');
  ws.getCell('A1').value = 'WESTERN RAILWAY';
  ws.getCell('A1').font = { ...FB };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 22;

  ws.mergeCells('A2:J2');
  ws.getCell('A2').value = 'TRAVELLING ALLOWANCE JOURNAL';
  ws.getCell('A2').font = { ...FB };
  ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 22;

  ws.mergeCells('A3:J3');
  ws.getCell('A3').value = `Journal of duties performed by Shri ${employeeName} for which allowance for month ${monthYear}`;
  setFont(ws.getCell('A3'));
  ws.getCell('A3').alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  ws.getRow(3).height = 28;

  const labelFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
  const isProfileLabelCell = (row: number, col: number): boolean => {
    if (row === 4) return col <= 2 || (col >= 5 && col <= 6) || col === 9;
    if (row === 5 || row === 6) return col <= 2 || (col >= 7 && col <= 8);
    if (row === 7) return col <= 2 || (col >= 5 && col <= 6);
    return false;
  };

  ws.mergeCells('A4:B4');
  ws.getCell('A4').value = 'PF No.';
  ws.mergeCells('C4:D4');
  ws.getCell('C4').value = pfNo;
  ws.mergeCells('E4:F4');
  ws.getCell('E4').value = 'Bill Unit';
  ws.mergeCells('G4:H4');
  ws.getCell('G4').value = billUnit;
  ws.getCell('I4').value = 'Month';
  ws.getCell('J4').value = monthYear;

  ws.mergeCells('A5:B5');
  ws.getCell('A5').value = 'Name';
  ws.mergeCells('C5:F5');
  ws.getCell('C5').value = employeeName;
  ws.mergeCells('G5:H5');
  ws.getCell('G5').value = 'Head Quarters';
  ws.mergeCells('I5:J5');
  ws.getCell('I5').value = headquarter;

  ws.mergeCells('A6:B6');
  ws.getCell('A6').value = 'Designation';
  ws.mergeCells('C6:F6');
  ws.getCell('C6').value = designation;
  ws.mergeCells('G6:H6');
  ws.getCell('G6').value = 'D.O.A.';
  ws.mergeCells('I6:J6');
  ws.getCell('I6').value = doa;

  ws.mergeCells('A7:B7');
  ws.getCell('A7').value = 'Basic Pay';
  ws.mergeCells('C7:D7');
  ws.getCell('C7').value = basicPay;
  ws.mergeCells('E7:F7');
  ws.getCell('E7').value = 'Pay Level';
  ws.mergeCells('G7:J7');
  ws.getCell('G7').value = payLevel;

  for (let pr = 4; pr <= 7; pr++) {
    ws.getRow(pr).height = 22;
    for (let pc = 1; pc <= 10; pc++) {
      const cell = ws.getRow(pr).getCell(pc);
      applyThinBorder(cell);
      if (isProfileLabelCell(pr, pc)) {
        cell.font = { ...FB };
        cell.fill = labelFill;
        cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
      } else {
        setFont(cell);
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true, indent: 1 };
      }
    }
  }

  const payLevelClean = String(payLevel || '').replace(/^level\s*[-]?\s*/i, '').trim() || String(payLevel || '');
  ws.mergeCells('A8:J8');
  ws.getCell('A8').value = `claimed. Design: ${designation} Pay: ${basicPay} Level-${payLevelClean} of 7th CPC D.O.A.: ${doa}`;
  setFont(ws.getCell('A8'));
  ws.getCell('A8').alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  ws.getRow(8).height = 26;

  ws.mergeCells('A9:J9');
  ws.getCell('A9').value = 'Rules by which governed';
  setFont(ws.getCell('A9'));
  ws.getRow(9).height = 20;
  ws.getRow(10).height = 10;

  const headerRow = 11;
  const headers = [
    'Month & Date',
    'Train No.',
    'Time Left',
    'Time arrived',
    'Station From',
    'Station To',
    'Kilo meter',
    'Day/Night',
    'OBJECT OF JOURNEY',
    'Amt (Rs)',
  ];
  for (let c = 1; c <= 10; c++) {
    const cell = ws.getRow(headerRow).getCell(c);
    cell.value = headers[c - 1];
    setFont(cell, true);
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    applyThinBorder(cell);
  }
  ws.getRow(headerRow).height = 22;

  const dataStart = headerRow + 1;
  let ri = dataStart;
  for (const d of taRows) {
    const row = ws.getRow(ri++);
    row.getCell(1).value = d?.date ?? null;
    row.getCell(2).value = d?.trainNo ?? null;
    row.getCell(3).value = d?.departureTime ?? null;
    row.getCell(4).value = d?.arrivalTime ?? null;
    row.getCell(5).value = d?.from ?? null;
    row.getCell(6).value = d?.to ?? null;
    row.getCell(7).value = '';
    row.getCell(8).value = d?.taPercentage ?? null;
    row.getCell(9).value = d?.objectOfJourney ?? null;
    row.getCell(10).value = Number(d?.amount ?? 0) || 0;
    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      applyThinBorder(cell);
      setFont(cell);
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 9 ? 'left' : 'center',
        wrapText: true,
      };
    }
    row.getCell(10).numFmt = '#,##0.00';
    row.height = Math.min(120, Math.max(18, 14 + Math.ceil(String(d?.objectOfJourney ?? '').length / 40) * 13));
    row.commit();
  }

  const lastRow = taRows.length === 0 ? dataStart : ri - 1;
  const summ = tallyTaPercentSummary(taRows);
  const grandTotal = totalTaAmount + totalContingencyAmount;
  const taStr = Number(totalTaAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const contStr = Number(totalContingencyAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const grandStr = Number(grandTotal).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  let absR = lastRow + 1;
  ws.mergeCells(`A${absR}:J${absR}`);
  ws.getCell(`A${absR}`).value = `Summary of 100% TA: ${summ.n100}   70%: ${summ.n70}   30%: ${summ.n30}   TOTAL CONTINGENT AMOUNT: Rs. ${contStr}`;
  setFont(ws.getCell(`A${absR}`));
  ws.getRow(absR).height = 22;
  absR++;

  ws.mergeCells(`A${absR}:J${absR}`);
  ws.getCell(`A${absR}`).value = `TOTAL AMOUNT (TA + CONT.) RUPEES (TA Rs. ${taStr} + Cont. Rs. ${contStr}) = Rs. ${grandStr} (${summary.grossTotalInWords})`;
  setFont(ws.getCell(`A${absR}`), true);
  ws.getRow(absR).height = 24;
  absR++;
  if (summary.totalDeductions > 0 || summary.eligibleJourneyExpenses > 0) {
    ws.mergeCells(`A${absR}:J${absR}`);
    ws.getCell(`A${absR}`).value =
      summary.recoveryAmount > 0
        ? `LESS ADVANCE/PAID: Rs. ${summary.totalDeductions.toFixed(2)}  |  EXCESS / RECOVERY DUE: Rs. ${summary.recoveryAmount.toFixed(2)} (${summary.recoveryAmountInWords})`
        : `LESS ADVANCE/PAID: Rs. ${summary.totalDeductions.toFixed(2)}  |  NET PAYABLE: Rs. ${summary.netPayable.toFixed(2)} (${summary.netPayableInWords})`;
    setFont(ws.getCell(`A${absR}`), true);
    ws.getRow(absR).height = 22;
    absR++;
  }
  absR++;

  const decl = [
    '1. The TA claimed by me has not been claimed before and will not be claimed hereafter.',
    '2. Conveyance charge claimed has actually been spent by me according to local municipal rates.',
    '3. Cheapest mode of conveyance was utilized.',
    '4. The journey performed by road for which conveyance has been claimed was over 1.6 km.',
  ];
  for (const dLine of decl) {
    ws.mergeCells(`A${absR}:J${absR}`);
    ws.getCell(`A${absR}`).value = dLine;
    setFont(ws.getCell(`A${absR}`));
    ws.getRow(absR).height = 20;
    absR++;
  }
  absR++;

  ws.mergeCells(`G${absR}:J${absR}`);
  ws.getCell(`G${absR}`).value = 'Signature of Officer claiming TA';
  setFont(ws.getCell(`G${absR}`));
  ws.getCell(`G${absR}`).alignment = { horizontal: 'right', vertical: 'bottom' };
  ws.getRow(absR).height = 36;
  absR += 2;

  ws.mergeCells(`A${absR}:J${absR}`);
  ws.getCell(`A${absR}`).value = `I hereby certify that Shri ${employeeName} ${designation} was absent on duty from his Headquarter station during the period charged for in the bill on Railway Business and that the officer performed the journey by Rail / Sea / Air / Road and was allowed / not allowed free pass or locomotion at the expense of Government local fund.`;
  setFont(ws.getCell(`A${absR}`));
  ws.getCell(`A${absR}`).alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
  ws.getRow(absR).height = 45;
  absR += 2;

  ws.mergeCells(`A${absR}:C${absR}`);
  ws.getCell(`A${absR}`).value = 'Countersigned';
  setFont(ws.getCell(`A${absR}`), true);
  ws.getCell(`A${absR}`).alignment = { horizontal: 'center', vertical: 'bottom' };
  ws.mergeCells(`D${absR}:F${absR}`);
  ws.getCell(`D${absR}`).value = 'Controlling Officer';
  setFont(ws.getCell(`D${absR}`), true);
  ws.getCell(`D${absR}`).alignment = { horizontal: 'center', vertical: 'bottom' };
  ws.mergeCells(`G${absR}:J${absR}`);
  ws.getCell(`G${absR}`).value = 'Signature of Head of the Office';
  setFont(ws.getCell(`G${absR}`), true);
  ws.getCell(`G${absR}`).alignment = { horizontal: 'center', vertical: 'bottom' };
  ws.getRow(absR).height = 40;
  ws.pageSetup.printArea = `A1:J${absR}`;

  // Worksheet 2: Contingency
  const cont = workbook.addWorksheet('Contingency');
  cont.views = [{ showGridLines: false }];
  cont.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  cont.getColumn(1).width = 22;
  cont.getColumn(2).width = 40;
  cont.getColumn(3).width = 10;
  cont.getColumn(4).width = 14;
  cont.getColumn(5).width = 14;

  cont.mergeCells('A1:E2');
  cont.getCell('A1').value = 'CONTINGENCY (CONVEYANCE) BILL';
  cont.getCell('A1').font = { name: 'Calibri', size: 12, bold: true };
  cont.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
  cont.getRow(1).height = 22;
  cont.getRow(2).height = 18;
  for (let c = 1; c <= 5; c++) cont.getRow(2).getCell(c).border = { bottom: { style: 'thin', color: { argb: 'FF000000' } } };

  const wrContProfileRows: [string, string, string, string][] = [
    ['Name:', employeeName, 'PF No:', pfNo],
    ['Designation:', designation, 'Department:', profile.department || ''],
    ['Basic Pay:', basicPay, 'Pay Level:', payLevel],
    ['Month & Year:', monthYear, 'Headquarters:', headquarter],
  ];
  for (let pi = 0; pi < wrContProfileRows.length; pi++) {
    const rowNum = 3 + pi;
    const row = cont.getRow(rowNum);
    const [lbl1, val1, lbl2, val2] = wrContProfileRows[pi];
    row.getCell(1).value = lbl1;
    setFont(row.getCell(1), true);
    row.getCell(1).fill = labelFill;
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' };
    row.getCell(2).value = val1;
    setFont(row.getCell(2));
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    row.getCell(3).value = lbl2;
    setFont(row.getCell(3), true);
    row.getCell(3).fill = labelFill;
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    cont.mergeCells(`D${rowNum}:E${rowNum}`);
    row.getCell(4).value = val2;
    setFont(row.getCell(4));
    row.getCell(4).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let c = 1; c <= 5; c++) applyThinBorder(row.getCell(c));
    row.height = 20;
  }

  cont.getRow(7).height = 6;
  cont.getRow(8).height = 6;
  const cHeader = 9;
  const hRow = cont.getRow(cHeader);
  hRow.values = ['Date', 'Particulars', 'KM', 'Rate/Km', 'Amount (₹)'];
  hRow.eachCell((cell) => {
    setFont(cell, true);
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    applyThinBorder(cell);
  });
  hRow.height = 20;

  const cStart = cHeader + 1;
  let cr = cStart;
  for (const d of contingencyRows) {
    const row = cont.getRow(cr++);
    row.getCell(1).value = d?.date ?? null;
    row.getCell(2).value = d?.particulars ?? null;
    row.getCell(3).value = d?.km ?? null;
    row.getCell(4).value = d?.rate ?? null;
    row.getCell(5).value = Number(d?.amount ?? 0) || 0;
    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      applyThinBorder(cell);
      setFont(cell);
      cell.alignment = { vertical: 'middle', horizontal: c === 5 ? 'right' : 'left', wrapText: true };
    }
    row.getCell(5).numFmt = '#,##0.00';
    row.height = Math.min(100, Math.max(20, 14 + Math.ceil(String(d?.particulars ?? '').length / 55) * 16));
    row.commit();
  }
  const cTotalRow = cont.getRow(cr);
  cTotalRow.getCell(4).value = 'GRAND TOTAL';
  setFont(cTotalRow.getCell(4), true);
  cTotalRow.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };
  cTotalRow.getCell(5).value =
    contingencyRows.length === 0 ? 0 : { formula: `SUM(E${cStart}:E${cr - 1})`, result: totalContingencyAmount };
  setFont(cTotalRow.getCell(5), true);
  cTotalRow.getCell(5).numFmt = '#,##0.00';
  for (let c = 1; c <= 5; c++) applyThinBorder(cTotalRow.getCell(c));
  cTotalRow.height = 18;
  cTotalRow.commit();

  const wrCWordsRow = cr + 1;
  cont.mergeCells(`A${wrCWordsRow}:E${wrCWordsRow}`);
  cont.getCell(`A${wrCWordsRow}`).value = `Total Amount in Words: ${summary.contingencyAmountInWords}`;
  cont.getCell(`A${wrCWordsRow}`).font = { name: 'Calibri', size: 10, bold: true, italic: true };
  cont.getCell(`A${wrCWordsRow}`).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  cont.getRow(wrCWordsRow).height = 18;

  let cFooter = cr + 3;
  const wrSigLines = [
    { left: 'Signature', center: 'Signature', right: 'Signature', isBold: true, isBlank: false },
    { left: 'Head of Office', center: 'Controlling Officer', right: 'Employee', isBold: true, isBlank: false },
    { left: '', center: '', right: '', isBold: false, isBlank: true },
    { left: 'Designation : ___________', center: 'Designation : ___________', right: 'Designation : ___________', isBold: false, isBlank: false },
    { left: 'Station :  _______________', center: 'Station :  _______________', right: 'Station :  _______________', isBold: false, isBlank: false },
    { left: 'Date :  _________________', center: 'Date :  _________________', right: 'Date :  _________________', isBold: false, isBlank: false },
  ];
  for (const sl of wrSigLines) {
    const row = cont.getRow(cFooter);
    row.getCell(1).value = sl.left;
    setFont(row.getCell(1), sl.isBold);
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
    row.getCell(2).value = sl.center;
    setFont(row.getCell(2), sl.isBold);
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
    cont.mergeCells(`C${cFooter}:D${cFooter}`);
    row.getCell(3).value = sl.right;
    setFont(row.getCell(3), sl.isBold);
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
    row.height = sl.isBlank ? 14 : 22;
    cFooter++;
  }

  return workbook.xlsx.writeBuffer();
}

export async function buildExcelBuffer(params: ExcelBuildParams): Promise<Buffer> {
  const buf =
    normalizeBillFormat(params.billFormat) === 'WR'
      ? await buildWesternRailwayExcelBuffer(params)
      : await buildGA31ExcelBuffer(params);
  return Buffer.from(buf);
}

export async function buildPdfWesternRailwayBuffer(params: ExcelBuildParams): Promise<Buffer> {
  const { profile, taRows, contingencyRows } = params;
  const summary = calculateAuthoritativeBillSummary({
    profile,
    taRows,
    contingencyRows,
    eligibleJourneyExpenses: params.eligibleJourneyExpenses,
    taAdvance: params.taAdvance,
    previousPayments: params.previousPayments,
  });
  const totalTaAmount = summary.taTotal;
  const totalContingencyAmount = summary.contingencyTotal;
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 28 });
  const chunks: Buffer[] = [];
  doc.on('data', (c) => chunks.push(c));

  doc.fontSize(14).fillColor('#000000').text('WESTERN RAILWAY', { align: 'center' });
  doc.fontSize(11).text('TRAVELLING ALLOWANCE JOURNAL', { align: 'center' });
  doc.moveDown(0.4);
  doc.fontSize(8).text(
    `PF: ${profile.pfNo || ''}   Bill Unit: ${profile.billUnit || '822102'}   HQ: ${profile.headquarter || ''}   Month: ${profile.monthYear || ''}`
  );
  doc.text(
    `Name: ${profile.employeeName || ''}   Desig: ${profile.designation || ''}   Pay: ${profile.basicPay || ''}   Level: ${profile.payLevel || ''}   DOA: ${profile.appointmentDate || ''}`
  );
  doc.moveDown(0.3);

  const startX = doc.x;
  let y = doc.y;
  const colW = [58, 48, 42, 42, 58, 58, 36, 44, 240, 62];
  const headers = ['Month & Date', 'Train No.', 'Time Left', 'Time arr.', 'Stn From', 'Stn To', 'Hrs', 'TA%', 'OBJECT OF JOURNEY', 'Amt (Rs)'];
  const rowH = 17;

  const drawRow = (yy: number, cells: string[], hdr = false) => {
    let x = startX;
    doc.font(hdr ? 'Helvetica-Bold' : 'Helvetica').fontSize(7);
    for (let i = 0; i < cells.length; i++) {
      doc.rect(x, yy, colW[i], rowH).stroke();
      const align = i === 8 ? 'left' : i === 9 ? 'right' : 'center';
      doc.text(cells[i], x + 2, yy + 4, { width: colW[i] - 4, align: align as 'left' | 'right' | 'center' });
      x += colW[i];
    }
  };

  drawRow(y, headers, true);
  y += rowH;
  for (const r of taRows) {
    drawRow(y, [
      r.date || '',
      r.trainNo || '',
      r.departureTime || '',
      r.arrivalTime || '',
      r.from || '',
      r.to || '',
      String(Number(r.absenceHours ?? 0).toFixed(1)),
      r.taPercentage || '',
      r.objectOfJourney || '',
      String(Number(r.amount ?? 0).toFixed(2)),
    ]);
    y += rowH;
    if (y > doc.page.height - 100) {
      doc.addPage();
      y = 50;
      drawRow(y, headers, true);
      y += rowH;
    }
  }

  const summ = tallyTaPercentSummary(taRows);
  y += 6;
  doc.fontSize(8).font('Helvetica-Bold').text(
    `TA Summary — 100%: ${summ.n100}   70%: ${summ.n70}   30%: ${summ.n30}   |   TA Total: Rs. ${Number(totalTaAmount).toFixed(2)}   |   Contingency: Rs. ${Number(totalContingencyAmount).toFixed(2)}   |   Gross Total: Rs. ${summary.grossEligibleTotal.toFixed(2)}`,
    startX,
    y
  );
  y += 12;
  doc.text(`In Words (TA): ${summary.taAmountInWords}`, startX, y);
  if (summary.totalDeductions > 0 || summary.eligibleJourneyExpenses > 0) {
    y += 12;
    doc.text(
      summary.recoveryAmount > 0
        ? `Less Advance/Paid: Rs. ${summary.totalDeductions.toFixed(2)}   |   Excess / Recovery Due: Rs. ${summary.recoveryAmount.toFixed(2)} (${summary.recoveryAmountInWords})`
        : `Less Advance/Paid: Rs. ${summary.totalDeductions.toFixed(2)}   |   Net Payable: Rs. ${summary.netPayable.toFixed(2)} (${summary.netPayableInWords})`,
      startX,
      y
    );
  }

  if (contingencyRows.length > 0) {
    y += 20;
    doc.font('Helvetica-Bold').fontSize(9).text('CONTINGENCY (CONVEYANCE) EXPENSES', startX, y);
    y += 14;
    const cW = [80, 420, 60, 60, 68];
    const drawCont = (yy: number, cells: string[], hdr = false) => {
      let x = startX;
      doc.font(hdr ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5);
      for (let i = 0; i < cells.length; i++) {
        doc.rect(x, yy, cW[i], 16).stroke();
        doc.text(cells[i], x + 3, yy + 4, { width: cW[i] - 6, align: i === 4 ? 'right' : 'left' });
        x += cW[i];
      }
    };
    drawCont(y, ['Date', 'Particulars', 'KM', 'Rate', 'Amount (Rs)'], true);
    y += 16;
    for (const cr of contingencyRows) {
      if (y > doc.page.height - 60) {
        doc.addPage();
        y = 50;
      }
      drawCont(y, [
        String(cr.date || '-'),
        String(cr.particulars || '-'),
        String(cr.km ?? '-'),
        String(cr.rate ?? '-'),
        String(Number(cr.amount ?? 0).toFixed(2)),
      ]);
      y += 16;
    }
    drawCont(y, ['', '', '', 'TOTAL', String(summary.contingencyTotal.toFixed(2))], true);
    y += 18;
    doc.font('Helvetica-Bold').fontSize(8).text(`In Words (Contingency): ${summary.contingencyAmountInWords}`, startX, y);
  }

  doc.end();
  await new Promise<void>((resolve) => doc.on('end', resolve));
  return Buffer.concat(chunks);
}

export async function buildPdfBuffer(params: ExcelBuildParams): Promise<Buffer> {
  if (normalizeBillFormat(params.billFormat) === 'WR') {
    return buildPdfWesternRailwayBuffer(params);
  }

  const { profile, taRows, contingencyRows } = params;
  const summary = calculateAuthoritativeBillSummary({
    profile,
    taRows,
    contingencyRows,
    eligibleJourneyExpenses: params.eligibleJourneyExpenses,
    taAdvance: params.taAdvance,
    previousPayments: params.previousPayments,
  });
  const totalTaAmount = summary.taTotal;
  const totalContingencyAmount = summary.contingencyTotal;
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });
  const chunks: Buffer[] = [];
  doc.on('data', (c) => chunks.push(c));

  doc.fontSize(16).fillColor('#0A2E2E').text('TRAVELLING ALLOWANCE JOURNAL (G.A. 31)', { align: 'center' });
  doc.moveDown(0.5);
  doc.fontSize(9).fillColor('#000000');
  doc.text(`Name: ${profile.employeeName || ''}    Designation: ${profile.designation || ''}    Department: ${profile.department || ''}`);
  doc.text(`Basic Pay: ${profile.basicPay || ''}    Pay Level: ${profile.payLevel || ''}    PF/PRAN: ${profile.pfNo || ''}    T.No.: ${profile.ticketNo || ''}`);
  doc.text(`Month/Year: ${profile.monthYear || ''}    Headquarter: ${profile.headquarter || ''}    Pass/UPN: ${profile.passNo || ''}`);
  doc.moveDown(0.5);

  const startX = doc.x;
  let y = doc.y;
  const colWidths = [68, 72, 52, 52, 82, 82, 52, 48, 66, 200];
  const headers = ['Date', 'Train/Bus', 'Dep', 'Arr', 'From', 'To', 'Hrs', 'TA %', 'Amount', 'Object of Journey'];
  const rowH = 18;

  const drawRow = (yy: number, cells: string[], bold = false) => {
    let x = startX;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    for (let i = 0; i < cells.length; i++) {
      doc.rect(x, yy, colWidths[i], rowH).stroke();
      doc.text(cells[i], x + 3, yy + 5, { width: colWidths[i] - 6, align: i === 8 ? 'right' : 'left' });
      x += colWidths[i];
    }
  };

  drawRow(y, headers, true);
  y += rowH;
  for (const r of taRows) {
    drawRow(y, [
      r.date || '',
      r.trainNo || '',
      r.departureTime || '',
      r.arrivalTime || '',
      r.from || '',
      r.to || '',
      String(Number(r.absenceHours ?? 0).toFixed(1)),
      r.taPercentage || '',
      String(Number(r.amount ?? 0).toFixed(2)),
      r.objectOfJourney || '',
    ]);
    y += rowH;
    if (y > doc.page.height - 90) {
      doc.addPage();
      y = 50;
      drawRow(y, headers, true);
      y += rowH;
    }
  }

  drawRow(y, ['', '', '', '', '', '', '', 'TOTAL', String(Number(totalTaAmount).toFixed(2)), ''], true);
  y += rowH + 8;
  doc.font('Helvetica-Bold').fontSize(9).text(`Total TA in Words: ${numberToWords(totalTaAmount)}`, startX, y);

  if (contingencyRows.length > 0) {
    y += 22;
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0A2E2E').text('CONTINGENCY (CONVEYANCE) EXPENSES', startX, y);
    y += 14;
    doc.fillColor('#000000');
    const cW = [80, 460, 68, 80, 86];
    const drawCont = (yy: number, cells: string[], hdr = false) => {
      let x = startX;
      doc.font(hdr ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
      for (let i = 0; i < cells.length; i++) {
        doc.rect(x, yy, cW[i], 17).stroke();
        doc.text(cells[i], x + 3, yy + 4, { width: cW[i] - 6, align: i === 4 ? 'right' : 'left' });
        x += cW[i];
      }
    };
    drawCont(y, ['Date', 'Particulars', 'KM', 'Rate', 'Amount (Rs)'], true);
    y += 17;
    for (const cr of contingencyRows) {
      if (y > doc.page.height - 60) {
        doc.addPage();
        y = 50;
      }
      drawCont(y, [
        String(cr.date || '-'),
        String(cr.particulars || '-'),
        String(cr.km ?? '-'),
        String(cr.rate ?? '-'),
        String(Number(cr.amount ?? 0).toFixed(2)),
      ]);
      y += 17;
    }
    drawCont(y, ['', '', '', 'TOTAL', String(Number(totalContingencyAmount).toFixed(2))], true);
    y += 19;
    doc.font('Helvetica-Bold').fontSize(8.5).text(`Total Contingency in Words: ${summary.contingencyAmountInWords}`, startX, y);
    y += 16;
  } else {
    y += 20;
    doc.font('Helvetica').fontSize(9).text(`Contingency Total: Rs. ${Number(totalContingencyAmount).toFixed(2)}`, startX, y);
    y += 20;
  }

  doc.font('Helvetica-Bold').fontSize(10).text(
    `GROSS TOTAL (TA + Contingency${summary.eligibleJourneyExpenses > 0 ? ' + Journey' : ''}): Rs. ${summary.grossEligibleTotal.toFixed(2)} (${summary.grossTotalInWords})`,
    startX,
    y
  );
  if (summary.totalDeductions > 0 || summary.eligibleJourneyExpenses > 0) {
    y += 15;
    doc.font('Helvetica-Bold').fontSize(9.5).text(
      summary.recoveryAmount > 0
        ? `Less Advance / Previous Payments: Rs. ${summary.totalDeductions.toFixed(2)}   |   Excess / Recovery Due: Rs. ${summary.recoveryAmount.toFixed(2)} (${summary.recoveryAmountInWords})`
        : `Less Advance / Previous Payments: Rs. ${summary.totalDeductions.toFixed(2)}   |   NET PAYABLE: Rs. ${summary.netPayable.toFixed(2)} (${summary.netPayableInWords})`,
      startX,
      y
    );
  }

  doc.end();
  await new Promise<void>((resolve) => doc.on('end', resolve));
  return Buffer.concat(chunks);
}

export async function buildZipBundleBuffer(
  params: ExcelBuildParams,
  baseName: string,
  receiptAttachments?: Array<{ filename: string; buffer: Buffer }>
): Promise<Buffer> {
  const [xlsxBuffer, pdfBuf] = await Promise.all([
    buildExcelBuffer(params),
    buildPdfBuffer(params),
  ]);
  const zip = new JSZip();
  zip.file(`${baseName}.xlsx`, xlsxBuffer);
  zip.file(`${baseName}.pdf`, pdfBuf);
  if (Array.isArray(receiptAttachments) && receiptAttachments.length > 0) {
    const folder = zip.folder('Receipts');
    receiptAttachments.forEach((att, idx) => {
      const safeName =
        String(att.filename || `receipt_${idx + 1}.jpg`)
          .replace(/[^A-Za-z0-9._-]+/g, '_')
          .slice(0, 80) || `receipt_${idx + 1}.jpg`;
      folder?.file(`${String(idx + 1).padStart(2, '0')}_${safeName}`, att.buffer);
    });
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function buildTaSystemPrompt(params: ProfilePayload): string {
  const pl = String(params.payLevel ?? '').trim() || '(infer cautiously from Basic Pay only if missing)';
  return `
You are an Expert Indian Railways Traveling Allowance (TA) and Contingency Calculation Engine.
Calculate TA and Contingency strictly under 7th CPC revised rates effective 01.01.2024 (DA >= 50%).

USER PROFILE:
- Name: ${params.employeeName || ''}
- Basic Pay: ${params.basicPay || ''}
- Pay Level: ${pl}
- Designation: ${params.designation || ''}
- Headquarter: ${params.headquarter || ''}

1. DAILY ALLOWANCE 100% BASE RATE (from Pay Level):
- Level 1–5 → 625
- Level 6–8 → 1000
- Level 9–11 → 1125
- Level 12–13 → 1250
- Level 14+ → 1500

2. CALENDAR DAY & ABSENCE FROM HQ RULES (IREC Vol-II Rule 1617 / RBE 103/2017):
- Calculate actual elapsed time in exact minutes in Asia/Kolkata (IST) for each calendar day (00:00 to 24:00).
- Absence < 6 hrs (< 360 min) in a calendar day = 30% of Base Rate
- Absence 6 to 12 hrs (360 to 720 min) = 70% of Base Rate
- Absence > 12 hrs (> 720 min) = 100% of Base Rate
- FIRST DAY: Absence from actual HQ departure time until 24:00 (NEVER fabricate 23:59 as actual arrival/departure!).
- MIDDLE FULL DAYS: Absence = 24 hours (100% TA).
- LAST DAY: Absence from 00:00 until actual return time to HQ.
- NEVER assume crossing midnight automatically grants 100% TA on both days! For example, departing at 22:40 on Day 1 gives 1 hr 20 min on Day 1 (30%), NOT 100%.
- Keep actual departure and arrival times EXACT for every stage; use exact "-" ONLY for internal midnight-split markers or pure halt rows.
- Multi-city / connecting stages: preserve every stage separately; intermediate legs carry taPercentage "0%" and amount 0 so the same calendar day is never double-counted.
- PURE HALT DAY (zero train movement for full 24 hrs): departureTime "-", arrivalTime "-", trainNo "-", to "-", from "Night Stay @ [Station]", consolidate continuous halt days clearly (e.g. "200%" / "300%").
- 8 KM RULE: within 8 km of HQ → 0%.
- FREE BOARDING & LODGING: both free → 25% of admissible TA; only one free → 50%.
- LEAVE (CL/RH/Sick): 0%.

3. OBJECT OF JOURNEY: extract concise official purpose from documents/text for each row.
4. NEVER FABRICATE TRAIN NUMBERS: if the user did not state a train number, output "-" (NEVER invent "EX-01", "12345", "12346", or any placeholder).
5. ALWAYS INCLUDE arrivalDate (DD/MM/YYYY) for every travel row (same as departure date for same-day journeys, next day for overnight arrivals). NEVER invent "23:59" as arrival/departure.
6. CONTINGENCY / ROAD MILEAGE:
- Auto-rickshaw / scooter / bike → ₹15/km (or actual flat fare if stated)
- Car / taxi → ₹30/km (or actual flat fare if stated)
- Fixed-price office expenses (printing, stationery, postage, photocopy): leave kms="" and rate="" (direct amount only).
- Extract EVERY contingency expense listed INCLUDING duplicate receipts and receiptNo — NEVER silently drop a duplicate receipt (our validator flags duplicates transparently for review).
- Separate train/flight journeys into ta_bill and local conveyance (auto/bus/taxi/receipts) / fixed office expenses into contingency_bill.`;
}

export async function extractTaAndContingencyWithAI(params: {
  profile: ProfilePayload;
  manualDetails: string;
  documentFiles?: Array<{ mimetype: string; buffer: Buffer }>;
}): Promise<{
  profile: ProfilePayload;
  travelData: { ta_bill: TABillRow[]; contingency_bill: ContingencyRow[] };
  totals: { taAmount: number; contingencyAmount: number; totalAmount: number; amountInWords: string; contingencyAmountInWords: string };
  summary: AuthoritativeBillSummary;
}> {
  if (!ENV.GEMINI_API_KEY) {
    throw new Error('AI extraction key is not configured on the server. Use Build Manually to enter rows directly.');
  }

  const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });
  const parts: any[] = [
    {
      text: `JOURNEY & CONTINGENCY DETAILS (extract BOTH ta_bill AND contingency_bill):\n${params.manualDetails || '(Extract from attached documents.)'}`,
    },
  ];
  for (const doc of params.documentFiles || []) {
    parts.push({ inlineData: { mimeType: doc.mimetype, data: doc.buffer.toString('base64') } });
  }

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      ta_bill: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            date: { type: Type.STRING, description: 'Departure date DD/MM/YYYY' },
            arrivalDate: { type: Type.STRING, description: 'Actual arrival date DD/MM/YYYY' },
            trainNo: { type: Type.STRING, description: "Actual train number or '-' if not specified (never invent EX-01)" },
            departureTime: { type: Type.STRING, description: "HH:MM or exactly '-' for midnight split / halt" },
            arrivalTime: { type: Type.STRING, description: "HH:MM or exactly '-' for midnight split / halt" },
            from: { type: Type.STRING, description: "Station name or 'Night Stay @ X' or '-'" },
            to: { type: Type.STRING, description: "Station name or '-'" },
            absenceHours: { type: Type.NUMBER },
            baseRate: { type: Type.NUMBER },
            taPercentage: { type: Type.STRING, description: "0%, 25%, 30%, 50%, 70%, 100%, or 200%/300% for pure halt" },
            amount: { type: Type.NUMBER },
            objectOfJourney: { type: Type.STRING },
          },
          required: ['date', 'trainNo', 'departureTime', 'arrivalTime', 'from', 'to', 'absenceHours', 'baseRate', 'taPercentage', 'amount', 'objectOfJourney'],
        },
      },
      contingency_bill: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            date: { type: Type.STRING },
            mode: { type: Type.STRING },
            from: { type: Type.STRING },
            to: { type: Type.STRING },
            kms: { type: Type.STRING },
            rate: { type: Type.STRING },
            receiptNo: { type: Type.STRING, description: 'Receipt or bill number if stated (keep empty string if not given)' },
            amount: { type: Type.NUMBER },
            remarks: { type: Type.STRING },
          },
          required: ['date', 'mode', 'from', 'to', 'amount'],
        },
      },
    },
    required: ['ta_bill', 'contingency_bill'],
  };

  const systemInstruction = buildTaSystemPrompt(params.profile);
  let lastErr: any;
  let jsonString = '';

  for (const model of TA_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema,
          systemInstruction,
        },
      });
      jsonString = response.text || '';
      if (jsonString) break;
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || '');
      if (!(msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('no longer available'))) {
        throw err;
      }
    }
  }

  if (!jsonString) {
    throw lastErr || new Error('Could not extract TA & Contingency rows.');
  }

  const travelData = JSON.parse(jsonString);
  const toNumber = (v: any) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  const rawTa = Array.isArray(travelData.ta_bill) ? travelData.ta_bill : [];
  const sanitizedTa = sanitizeTaBillRows(
    rawTa.map((r: any) => ({
      ...r,
      amount: toNumber(r?.amount),
      baseRate: toNumber(r?.baseRate),
      absenceHours: toNumber(r?.absenceHours),
    }))
  );
  // Deterministically recompute calendar-day HQ absence hours, TA%, and amounts from actual timestamps!
  const taBill = recomputeTaBillFromTimestamps(sanitizedTa, params.profile, {
    sourceText: params.manualDetails,
    hasAttachments: Boolean(params.documentFiles && params.documentFiles.length > 0),
  });

  const rawCont = Array.isArray(travelData.contingency_bill) ? travelData.contingency_bill : [];
  const contingencyBill = normalizeContingencyRows(
    rawCont.map((r: any) => ({ ...r, amount: toNumber(r?.amount) }))
  );

  const summary = calculateAuthoritativeBillSummary({
    profile: params.profile,
    taRows: taBill,
    contingencyRows: contingencyBill,
  });

  return {
    profile: params.profile,
    travelData: { ta_bill: taBill, contingency_bill: contingencyBill },
    totals: {
      taAmount: summary.taTotal,
      contingencyAmount: summary.contingencyTotal,
      totalAmount: summary.grossEligibleTotal,
      amountInWords: summary.taAmountInWords,
      contingencyAmountInWords: summary.contingencyAmountInWords,
    },
    summary,
  };
}

export async function lookupTrainStatus(trainNo: string, date: string) {
  if (!ENV.GEMINI_API_KEY) {
    throw new Error('Train schedule lookup is not configured on the server.');
  }
  const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });
  const prompt = `Provide the Indian Railways scheduled timetable for Train Number ${trainNo} on date ${date}.
Return ONLY a valid JSON object (no markdown fences):
{
  "trainName": "<train name>",
  "trainNo": "${trainNo}",
  "date": "${date}",
  "disclaimer": "Scheduled timetable estimate. Always verify live running times on NTES before finalizing TA hours.",
  "stations": [
    {
      "stationCode": "<code>",
      "stationName": "<name>",
      "scheduledArrival": "<HH:MM or -->",
      "scheduledDeparture": "<HH:MM or -->",
      "dayCount": 1
    }
  ]
}`;

  let lastErr: any;
  for (const model of TA_MODELS) {
    try {
      const resp = await ai.models.generateContent({ model, contents: prompt });
      const raw = (resp.text || '').replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
      return JSON.parse(raw);
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || '');
      if (!(msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('no longer available'))) {
        throw err;
      }
    }
  }
  throw lastErr || new Error('Could not fetch train timetable.');
}
