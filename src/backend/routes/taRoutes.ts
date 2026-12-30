import express, { Response } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { authenticateJWT, optionalAuth, type AuthRequest } from '../middlewares/auth';
import { requireDb } from '../middlewares/security';
import { isDbConnected } from '../config/db';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { TABillHistory } from '../models/TABillHistory';
import {
  buildExcelBuffer,
  buildPdfBuffer,
  buildZipBundleBuffer,
  calculateAuthoritativeBillSummary,
  extractTaAndContingencyWithAI,
  lookupTrainStatus,
  normalizeBillFormat,
  recomputeTaBillFromTimestamps,
  snapshotForHistory,
  type ContingencyRow,
  type ProfilePayload,
  type TABillRow,
} from '../services/taBillGeneratorService';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per ticket/receipt file
    files: 10,
  },
});

function gradePayToPayLevel(gp?: string): string {
  const map: Record<string, string> = {
    '1800': 'Level 1',
    '1900': 'Level 2',
    '2000': 'Level 3',
    '2400': 'Level 4',
    '2800': 'Level 5',
    '4200': 'Level 6',
    '4600': 'Level 7',
    '4800': 'Level 8',
    '5400': 'Level 9',
  };
  return gp && map[gp] ? map[gp] : 'Level 2';
}

// GET /api/ta/profile — Auto-fill TA Studio from user's IRMutual profile + saved TA defaults
router.get('/profile', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const [user, tr] = await Promise.all([
      User.findById(req.user!.userId).select('name hrmsId initialAppointment taProfile').lean(),
      TransferRequest.findOne({ userId: req.user!.userId }).sort({ updatedAt: -1 }).lean(),
    ]);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const tp = (user as any).taProfile || {};
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const doa = user.initialAppointment?.date
      ? new Date(user.initialAppointment.date).toISOString().slice(0, 10)
      : '';

    return res.json({
      employeeName: user.name || '',
      designation: tr?.post || user.initialAppointment?.post || '',
      department: tr?.department || user.initialAppointment?.department || '',
      appointmentDate: doa,
      basicPay: tp.basicPay || '',
      payLevel: tp.payLevel || gradePayToPayLevel(tr?.gradePay),
      pfNo: tp.pfNo || '',
      ticketNo: tp.ticketNo || '',
      passNo: tp.passNo || '',
      headquarter: tp.headquarter || (tr?.station && tr.station !== 'Unspecified' ? tr.station : tr?.division || ''),
      billUnit: tp.billUnit || '',
      billFormatPreference: normalizeBillFormat(tp.billFormatPreference),
      savedRoutes: Array.isArray(tp.savedRoutes) ? tp.savedRoutes : [],
      monthYear: defaultMonth,
    });
  } catch (err: any) {
    next(err);
  }
});

// PUT /api/ta/profile — Save TA defaults (PF No, Basic Pay, Pay Level, HQ, Bill Unit, Format, Saved Routes)
router.put('/profile', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const b = req.body || {};
    const taProfileUpdate: Record<string, any> = {
      'taProfile.basicPay': String(b.basicPay || '').trim().slice(0, 20),
      'taProfile.payLevel': String(b.payLevel || '').trim().slice(0, 20),
      'taProfile.pfNo': String(b.pfNo || '').trim().slice(0, 40),
      'taProfile.ticketNo': String(b.ticketNo || '').trim().slice(0, 40),
      'taProfile.passNo': String(b.passNo || '').trim().slice(0, 40),
      'taProfile.headquarter': String(b.headquarter || '').trim().slice(0, 80),
      'taProfile.billUnit': String(b.billUnit || '').trim().slice(0, 20),
      'taProfile.billFormatPreference': normalizeBillFormat(b.billFormatPreference),
    };

    if (Array.isArray(b.savedRoutes)) {
      taProfileUpdate['taProfile.savedRoutes'] = b.savedRoutes
        .slice(0, 20)
        .filter((r: any) => r && String(r.from || '').trim() && String(r.to || '').trim())
        .map((r: any, idx: number) => ({
          id: String(r.id || `rt-${Date.now()}-${idx}`).trim().slice(0, 60),
          label: String(r.label || `${r.from} ↔ ${r.to}`).trim().slice(0, 80),
          trainNo: String(r.trainNo || '').trim().slice(0, 20),
          from: String(r.from || '').trim().slice(0, 60),
          to: String(r.to || '').trim().slice(0, 60),
          depTime: String(r.depTime || '').trim().slice(0, 10),
          arrTime: String(r.arrTime || '').trim().slice(0, 10),
          returnTrainNo: String(r.returnTrainNo || '').trim().slice(0, 20),
          returnDepTime: String(r.returnDepTime || '').trim().slice(0, 10),
          returnArrTime: String(r.returnArrTime || '').trim().slice(0, 10),
          purpose: String(r.purpose || '').trim().slice(0, 160),
        }));
    }

    const updated = await User.findByIdAndUpdate(
      req.user!.userId,
      { $set: taProfileUpdate },
      { new: true, select: 'taProfile' }
    ).lean();
    return res.json({ message: 'TA profile defaults saved.', taProfile: (updated as any)?.taProfile || {} });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/ta/preview — Extract structured TA + Contingency rows from journey text & uploaded receipts/PDFs
router.post(
  '/preview',
  optionalAuth,
  upload.fields([{ name: 'documents', maxCount: 10 }]),
  async (req: AuthRequest, res: Response) => {
    try {
      const files = (req.files as { [fieldname: string]: Express.Multer.File[] }) || {};
      const documentFiles = (files['documents'] || []).map((f) => ({
        mimetype: f.mimetype,
        buffer: f.buffer,
      }));

      const manualDetails = String(req.body?.manualDetails || '').trim();
      if (!manualDetails && documentFiles.length === 0) {
        return res.status(400).json({
          message: 'Please enter journey details or attach at least one ticket/order image or PDF.',
        });
      }

      const profile: ProfilePayload = {
        employeeName: String(req.body?.employeeName || '').trim(),
        basicPay: String(req.body?.basicPay || '').trim(),
        payLevel: String(req.body?.payLevel || 'Level 2').trim(),
        designation: String(req.body?.designation || '').trim(),
        department: String(req.body?.department || '').trim(),
        appointmentDate: String(req.body?.appointmentDate || '').trim(),
        pfNo: String(req.body?.pfNo || '').trim(),
        ticketNo: String(req.body?.ticketNo || '').trim(),
        passNo: String(req.body?.passNo || '').trim(),
        headquarter: String(req.body?.headquarter || '').trim(),
        monthYear: String(req.body?.monthYear || '').trim(),
        billUnit: String(req.body?.billUnit || '').trim() || undefined,
        billFormatPreference: normalizeBillFormat(req.body?.billFormat),
      };

      const result = await extractTaAndContingencyWithAI({
        profile,
        manualDetails,
        documentFiles,
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({
        message: err?.message || 'Could not process TA journey details right now.',
      });
    }
  }
);

// POST /api/ta/recalculate — Deterministically recompute HQ absence hours, TA% & amounts from timestamps
router.post('/recalculate', optionalAuth, (req: AuthRequest, res: Response) => {
  try {
    const body = req.body || {};
    const profile: ProfilePayload = body.profile || {};
    const taRows = (Array.isArray(body.taRows) ? body.taRows : []) as TABillRow[];
    const contingencyRows = (Array.isArray(body.contingencyRows) ? body.contingencyRows : []) as ContingencyRow[];
    const recomputedTaRows = recomputeTaBillFromTimestamps(taRows, profile);
    const summary = calculateAuthoritativeBillSummary({
      profile,
      taRows: recomputedTaRows,
      contingencyRows,
      eligibleJourneyExpenses: body.eligibleJourneyExpenses,
      taAdvance: body.taAdvance,
      previousPayments: body.previousPayments,
      otherAdjustments: body.otherAdjustments,
    });
    return res.json({ taRows: recomputedTaRows, summary });
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || 'Recalculation failed.' });
  }
});

// POST /api/ta/validate — Single authoritative calculation, rule metadata & validation endpoint
router.post('/validate', optionalAuth, (req: AuthRequest, res: Response) => {
  try {
    const body = req.body || {};
    const profile: ProfilePayload = body.profile || {};
    const taRows = (Array.isArray(body.taRows) ? body.taRows : Array.isArray(body.travelData?.ta_bill) ? body.travelData.ta_bill : []) as TABillRow[];
    const contingencyRows = (Array.isArray(body.contingencyRows) ? body.contingencyRows : Array.isArray(body.travelData?.contingency_bill) ? body.travelData.contingency_bill : []) as ContingencyRow[];
    const summary = calculateAuthoritativeBillSummary({
      profile,
      taRows,
      contingencyRows,
      eligibleJourneyExpenses: body.eligibleJourneyExpenses,
      taAdvance: body.taAdvance,
      previousPayments: body.previousPayments,
      otherAdjustments: body.otherAdjustments,
    });
    return res.json(summary);
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || 'Validation failed.' });
  }
});

// POST /api/ta/render — Generate official Excel (.xlsx), PDF (.pdf), or ZIP bundle & persist history for logged-in users
router.post('/render', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const {
      profile: rawProfile,
      travelData,
      format,
      billFormat: bodyBillFormat,
      taAdvance,
      previousPayments,
      eligibleJourneyExpenses,
      confirmWarnings,
      receiptAttachments,
    } = req.body || {};
    const taRows = (Array.isArray(travelData?.ta_bill) ? travelData.ta_bill : []) as TABillRow[];
    const contingencyRows = (Array.isArray(travelData?.contingency_bill) ? travelData.contingency_bill : []) as ContingencyRow[];

    const billFormat = normalizeBillFormat(bodyBillFormat ?? rawProfile?.billFormatPreference);
    const profile: ProfilePayload = { ...(rawProfile || {}), billFormatPreference: billFormat };

    const summary = calculateAuthoritativeBillSummary({
      profile,
      taRows,
      contingencyRows,
      eligibleJourneyExpenses,
      taAdvance,
      previousPayments,
    });

    if (summary.validation.hasErrors) {
      return res.status(422).json({
        message: summary.validation.errors[0]?.message || 'Bill contains validation errors that must be fixed before export.',
        validation: summary.validation,
      });
    }

    if (summary.validation.requiresConfirmation && confirmWarnings === false) {
      return res.status(409).json({
        message: 'Please review and confirm validation warnings (period mismatch or suspected duplicate receipt) before exporting.',
        requiresConfirmation: true,
        validation: summary.validation,
      });
    }

    const totalTaAmount = summary.taTotal;
    const totalContingencyAmount = summary.contingencyTotal;

    const recordHistory = async () => {
      if (!req.user?.userId || !isDbConnected()) return;
      try {
        await TABillHistory.create({
          userId: req.user.userId,
          employeeName: profile.employeeName || '',
          designation: profile.designation || '',
          department: profile.department || '',
          pfNo: profile.pfNo || '',
          monthYear: profile.monthYear || '',
          billFormat,
          generatedDate: new Date(),
          totalAmount: summary.grossEligibleTotal,
          taAmount: totalTaAmount,
          contingencyAmount: totalContingencyAmount,
          taAdvance: summary.taAdvance,
          previousPayments: summary.previousPayments,
          netPayable: summary.netPayable,
          recoveryAmount: summary.recoveryAmount,
          validationSummary: {
            hasErrors: summary.validation.hasErrors,
            hasWarnings: summary.validation.hasWarnings,
            ruleId: summary.ruleMetadata.ruleId,
            warningCount: summary.validation.warnings.length,
          },
          journeyCount: taRows.length,
          contingencyCount: contingencyRows.length,
          snapshot: snapshotForHistory(profile, { ta_bill: taRows, contingency_bill: contingencyRows }),
        });
      } catch {
        // Never fail download if history save hiccups
      }
    };

    const safeName = (profile.employeeName || 'Generated').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40) || 'Generated';
    const baseName = `TA_Bill_${billFormat}_${safeName}`;
    const buildArgs = {
      profile,
      taRows,
      contingencyRows,
      totalTaAmount,
      totalContingencyAmount,
      eligibleJourneyExpenses: summary.eligibleJourneyExpenses,
      taAdvance: summary.taAdvance,
      previousPayments: summary.previousPayments,
      billFormat,
    };

    if (format === 'zip') {
      const parsedReceipts: Array<{ filename: string; buffer: Buffer }> = [];
      if (Array.isArray(receiptAttachments)) {
        for (const item of receiptAttachments.slice(0, 5)) {
          if (!item || typeof item.dataBase64 !== 'string') continue;
          const cleanB64 = item.dataBase64.includes(',')
            ? item.dataBase64.split(',').pop() || ''
            : item.dataBase64;
          if (!cleanB64) continue;
          const buf = Buffer.from(cleanB64, 'base64');
          if (buf.length > 0 && buf.length <= 2 * 1024 * 1024) {
            parsedReceipts.push({
              filename: String(item.name || `receipt_${parsedReceipts.length + 1}.jpg`).slice(0, 80),
              buffer: buf,
            });
          }
        }
      }
      const zipBuf = await buildZipBundleBuffer(buildArgs, baseName, parsedReceipts);
      await recordHistory();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.zip"`);
      return res.send(zipBuf);
    }

    if (format === 'pdf') {
      const pdfBuf = await buildPdfBuffer(buildArgs);
      await recordHistory();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.pdf"`);
      return res.send(pdfBuf);
    }

    const xlsxBuf = await buildExcelBuffer(buildArgs);
    await recordHistory();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.xlsx"`);
    return res.send(xlsxBuf);
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || 'Failed to generate TA bill file.' });
  }
});

// GET /api/ta/history — User's saved TA & Contingency bills
router.get('/history', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const bills = await TABillHistory.find({ userId: req.user!.userId })
      .sort({ generatedDate: -1 })
      .limit(100)
      .lean();
    return res.json({
      items: bills.map((b: any) => ({
        _id: String(b._id),
        employeeName: b.employeeName,
        designation: b.designation,
        department: b.department,
        pfNo: b.pfNo,
        monthYear: b.monthYear,
        billFormat: b.billFormat || 'GA31',
        billStatus: b.billStatus || 'Draft',
        voucherNo: b.voucherNo || '',
        submittedDate: b.submittedDate || '',
        remarks: b.remarks || '',
        generatedDate: b.generatedDate,
        taAmount: b.taAmount,
        contingencyAmount: b.contingencyAmount,
        totalAmount: b.totalAmount,
        taAdvance: b.taAdvance || 0,
        previousPayments: b.previousPayments || 0,
        netPayable: typeof b.netPayable === 'number' ? b.netPayable : b.totalAmount,
        recoveryAmount: b.recoveryAmount || 0,
        journeyCount: b.journeyCount,
        contingencyCount: b.contingencyCount,
        hasSnapshot: Boolean(b.snapshot?.travelData),
        taDatesSummary: Array.isArray(b.snapshot?.travelData?.ta_bill)
          ? b.snapshot.travelData.ta_bill.map((r: any) => ({
              date: String(r?.date || ''),
              taPercentage: String(r?.taPercentage || ''),
              amount: Number(r?.amount || 0),
              from: String(r?.from || ''),
              to: String(r?.to || ''),
              trainNo: String(r?.trainNo || ''),
              absenceHours: Number(r?.absenceHours || 0),
            }))
          : [],
      })),
    });
  } catch (err: any) {
    next(err);
  }
});

// PATCH /api/ta/history/:id/status — Track bill lifecycle status, voucher/CO7 no., submitted date & remarks
router.patch('/history/:id/status', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid bill ID.' });
    }
    const allowedStatuses = new Set(['Draft', 'Submitted', 'Accounts Passed', 'Credited']);
    const b = req.body || {};
    const update: Record<string, any> = {};
    if (b.billStatus !== undefined) {
      if (!allowedStatuses.has(String(b.billStatus))) {
        return res.status(400).json({ message: 'Invalid billStatus.' });
      }
      update.billStatus = String(b.billStatus);
    }
    if (b.voucherNo !== undefined) update.voucherNo = String(b.voucherNo).trim().slice(0, 60);
    if (b.submittedDate !== undefined) update.submittedDate = String(b.submittedDate).trim().slice(0, 30);
    if (b.remarks !== undefined) update.remarks = String(b.remarks).trim().slice(0, 300);

    const updated = await TABillHistory.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId },
      { $set: update },
      { new: true, select: 'billStatus voucherNo submittedDate remarks' }
    ).lean();
    if (!updated) return res.status(404).json({ message: 'Saved TA bill not found.' });
    return res.json({ success: true, ...updated });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/ta/history/:id/file — Rebuild Excel/PDF/ZIP from saved snapshot
router.get('/history/:id/file', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid bill ID.' });
    }
    const bill: any = await TABillHistory.findOne({ _id: req.params.id, userId: req.user!.userId }).lean();
    if (!bill) return res.status(404).json({ message: 'Saved TA bill not found.' });
    if (!bill.snapshot?.travelData) {
      return res.status(404).json({ message: 'No downloadable snapshot stored for this bill.' });
    }

    const profile: ProfilePayload = bill.snapshot.profile || {};
    const taRows: TABillRow[] = bill.snapshot.travelData.ta_bill || [];
    const contingencyRows: ContingencyRow[] = bill.snapshot.travelData.contingency_bill || [];
    const summary = calculateAuthoritativeBillSummary({
      profile,
      taRows,
      contingencyRows,
      taAdvance: bill.taAdvance || 0,
      previousPayments: bill.previousPayments || 0,
    });
    const billFormat = normalizeBillFormat(bill.billFormat || profile.billFormatPreference);
    const buildArgs = {
      profile,
      taRows,
      contingencyRows,
      totalTaAmount: summary.taTotal,
      totalContingencyAmount: summary.contingencyTotal,
      taAdvance: summary.taAdvance,
      previousPayments: summary.previousPayments,
      billFormat,
    };
    const safeName = (bill.employeeName || 'TA_Bill').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40) || 'TA_Bill';
    const baseName = `TA_Bill_${billFormat}_${safeName}`;
    const fmt = String(req.query.format || 'xlsx').toLowerCase();

    if (fmt === 'zip') {
      const zipBuf = await buildZipBundleBuffer(buildArgs, baseName);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.zip"`);
      return res.send(zipBuf);
    }
    if (fmt === 'pdf') {
      const pdfBuf = await buildPdfBuffer(buildArgs);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.pdf"`);
      return res.send(pdfBuf);
    }
    const xlsxBuf = await buildExcelBuffer(buildArgs);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.xlsx"`);
    return res.send(xlsxBuf);
  } catch (err: any) {
    next(err);
  }
});

// DELETE /api/ta/history/:id
router.delete('/history/:id', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid bill ID.' });
    }
    const del = await TABillHistory.findOneAndDelete({ _id: req.params.id, userId: req.user!.userId });
    if (!del) return res.status(404).json({ message: 'Bill not found.' });
    return res.json({ success: true });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/ta/train-status — Verify train timetable for accurate TA hours
router.get('/train-status', optionalAuth, async (req: AuthRequest, res: Response) => {
  const trainNo = String(req.query.trainNo || '').trim().slice(0, 10);
  const date = String(req.query.date || '').trim().slice(0, 15);
  if (!trainNo || !date) {
    return res.status(400).json({ message: 'trainNo and date (DD-MM-YYYY) are required.' });
  }
  try {
    const data = await lookupTrainStatus(trainNo, date);
    return res.json({ source: 'schedule-estimate', data });
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || 'Could not fetch train timetable right now.' });
  }
});

export default router;
