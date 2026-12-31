import express, { Response } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import { authenticateJWT, optionalAuth, type AuthRequest } from '../middlewares/auth';
import { requireDb } from '../middlewares/security';
import { isDbConnected } from '../config/db';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { OfficeLetter } from '../models/OfficeLetter';
import { OfficeTemplate } from '../models/OfficeTemplate';
import {
  DEFAULT_OFFICE_TEMPLATES,
  RAILWAY_ORG_OPTIONS,
  draftOfficeLetterWithAI,
  refineOfficeLetterWithAI,
  sanitizeLetterHtml,
  scanOfficeDocumentWithAI,
  type RefineAction,
} from '../services/officeLetterService';

const router = express.Router();

const letterAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Drafting limit reached temporarily. Please wait a few minutes and try again.' },
  validate: { xForwardedForHeader: false, default: true },
});

const ALLOWED_SCAN_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024, // 12 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_SCAN_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WEBP images or PDF files are supported for scanning.'));
    }
  },
});

const REFINE_ACTIONS = new Set<RefineAction>([
  'formal',
  'concise',
  'expand',
  'polite',
  'strict',
  'to-hindi',
  'to-english',
  'translate',
  'custom',
]);

function normalizeFolder(f: any): 'GEN' | 'IW' | 'OW' {
  const s = String(f || 'GEN').toUpperCase();
  if (s === 'IW' || s === 'OW') return s;
  return 'GEN';
}

// GET /api/office-letters/profile — returns org options, default templates, and user's saved office profile (if logged in)
router.get('/profile', optionalAuth, async (req: AuthRequest, res: Response, next: any) => {
  try {
    let officeProfile: any = {
      defaultOrgType: 'None',
      customHeader: '',
      bilingualHeader: true,
      defaultSenderName: '',
      defaultDesignation: '',
      defaultDepartment: '',
      defaultLetterPrefix: '',
      signatures: [],
      endorsementPresets: [],
    };

    if (req.user?.userId && isDbConnected() && mongoose.Types.ObjectId.isValid(req.user.userId)) {
      const [user, tr] = await Promise.all([
        User.findById(req.user.userId).select('name initialAppointment officeProfile').lean(),
        TransferRequest.findOne({ userId: req.user.userId }).sort({ updatedAt: -1 }).lean(),
      ]);
      if (user) {
        const op = (user as any).officeProfile || {};
        officeProfile = {
          defaultOrgType: op.defaultOrgType || 'None',
          customHeader: op.customHeader || '',
          bilingualHeader: typeof op.bilingualHeader === 'boolean' ? op.bilingualHeader : true,
          defaultSenderName: op.defaultSenderName || user.name || '',
          defaultDesignation: op.defaultDesignation || tr?.post || user.initialAppointment?.post || '',
          defaultDepartment: op.defaultDepartment || tr?.department || user.initialAppointment?.department || '',
          defaultLetterPrefix: op.defaultLetterPrefix || '',
          signatures: Array.isArray(op.signatures) ? op.signatures : [],
          endorsementPresets: Array.isArray(op.endorsementPresets) ? op.endorsementPresets : [],
        };
      }
    }

    return res.json({
      officeProfile,
      orgOptions: RAILWAY_ORG_OPTIONS,
      defaultTemplates: DEFAULT_OFFICE_TEMPLATES,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/office-letters/profile — save default office letterhead profile
router.put('/profile', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const b = req.body || {};
    const update: Record<string, any> = {
      'officeProfile.defaultOrgType': String(b.defaultOrgType || 'None').trim().slice(0, 80),
      'officeProfile.customHeader': String(b.customHeader || '').trim().slice(0, 240),
      'officeProfile.bilingualHeader': Boolean(b.bilingualHeader),
      'officeProfile.defaultSenderName': String(b.defaultSenderName || '').trim().slice(0, 100),
      'officeProfile.defaultDesignation': String(b.defaultDesignation || '').trim().slice(0, 120),
      'officeProfile.defaultDepartment': String(b.defaultDepartment || '').trim().slice(0, 100),
      'officeProfile.defaultLetterPrefix': String(b.defaultLetterPrefix || '').trim().slice(0, 80),
    };

    if (Array.isArray(b.endorsementPresets)) {
      update['officeProfile.endorsementPresets'] = b.endorsementPresets
        .slice(0, 20)
        .filter((p: any) => p && String(p.label || '').trim() && String(p.copyToText || '').trim())
        .map((p: any, idx: number) => ({
          id: String(p.id || `end-${Date.now()}-${idx}`).trim().slice(0, 60),
          label: String(p.label || '').trim().slice(0, 80),
          copyToText: String(p.copyToText || '').trim().slice(0, 1000),
        }));
    }

    const updated = await User.findByIdAndUpdate(
      req.user!.userId,
      { $set: update },
      { new: true, select: 'officeProfile' }
    ).lean();

    return res.json({
      success: true,
      message: 'Office letterhead defaults saved.',
      officeProfile: (updated as any)?.officeProfile || {},
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/office-letters/signatures — add saved officer signature
router.post('/signatures', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const designation = String(req.body?.designation || '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ message: 'Officer name is required.' });

    const user = await User.findById(req.user!.userId).select('officeProfile');
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const existing = Array.isArray(user.officeProfile?.signatures) ? [...user.officeProfile!.signatures!] : [];
    if (existing.length >= 30) {
      return res.status(400).json({ message: 'Maximum 30 saved signatures allowed.' });
    }
    const newSig = {
      id: crypto.randomBytes(6).toString('hex'),
      name,
      designation,
    };
    existing.push(newSig);

    await User.findByIdAndUpdate(req.user!.userId, { $set: { 'officeProfile.signatures': existing } });
    return res.json({ success: true, signature: newSig, signatures: existing });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/office-letters/signatures/:sigId — remove saved officer signature
router.delete('/signatures/:sigId', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const sigId = String(req.params.sigId || '').trim();
    const user = await User.findById(req.user!.userId).select('officeProfile').lean();
    if (!user) return res.status(404).json({ message: 'User not found.' });
    const existing = Array.isArray((user as any).officeProfile?.signatures)
      ? (user as any).officeProfile.signatures
      : [];
    const nextList = existing.filter((s: any) => String(s.id) !== sigId);
    await User.findByIdAndUpdate(req.user!.userId, { $set: { 'officeProfile.signatures': nextList } });
    return res.json({ success: true, signatures: nextList });
  } catch (err) {
    next(err);
  }
});

// POST /api/office-letters/generate — draft official letter/memo/note/proposal
router.post('/generate', letterAiLimiter, optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body || {};
    const roughPoints = String(b.roughPoints || '').trim();
    if (!roughPoints) {
      return res.status(400).json({ success: false, message: 'Please enter rough points or instructions to draft the document.' });
    }

    const folder = normalizeFolder(b.folder);
    const drafted = await draftOfficeLetterWithAI({
      senderName: String(b.senderName || '').trim().slice(0, 120),
      designation: String(b.designation || '').trim().slice(0, 140),
      receiverName: String(b.receiverName || '').trim().slice(0, 160),
      receiverAddress: String(b.receiverAddress || '').trim().slice(0, 300),
      subject: String(b.subject || '').trim().slice(0, 300),
      reference: String(b.reference || '').trim().slice(0, 300),
      roughPoints: roughPoints.slice(0, 16000),
      userDate: String(b.userDate || '').trim(),
      docType: String(b.docType || 'Letter').trim().slice(0, 40),
      customDocType: String(b.customDocType || '').trim().slice(0, 80),
      manualLetterNo: String(b.manualLetterNo || '').trim().slice(0, 120),
      language: String(b.language || 'English').trim().slice(0, 60),
      tone: String(b.tone || 'Professional').trim().slice(0, 40),
      orgType: String(b.orgType || 'None').trim().slice(0, 80),
      customHeader: String(b.customHeader || '').trim().slice(0, 240),
    });

    let savedId: string | null = null;
    if (req.user?.userId && isDbConnected() && mongoose.Types.ObjectId.isValid(req.user.userId)) {
      try {
        const doc = await OfficeLetter.create({
          userId: new mongoose.Types.ObjectId(req.user.userId),
          folder,
          docType: String(b.docType || 'Letter').trim().slice(0, 40),
          customDocType: String(b.customDocType || '').trim().slice(0, 80),
          orgType: String(b.orgType || 'None').trim().slice(0, 80),
          customHeader: String(b.customHeader || '').trim().slice(0, 240),
          bilingualHeader: Boolean(b.bilingualHeader ?? true),
          language: String(b.language || 'English').trim().slice(0, 60),
          tone: String(b.tone || 'Professional').trim().slice(0, 40),
          letterNo: drafted.letterNo,
          letterDate: drafted.letterDate,
          senderName: String(b.senderName || '').trim().slice(0, 120),
          designation: String(b.designation || '').trim().slice(0, 140),
          receiverName: String(b.receiverName || '').trim().slice(0, 160),
          receiverAddress: String(b.receiverAddress || '').trim().slice(0, 300),
          subject: String(b.subject || '').trim().slice(0, 300) || `${String(b.docType || 'Official Letter').trim()} Draft`,
          reference: String(b.reference || '').trim().slice(0, 300),
          roughPoints: roughPoints.slice(0, 16000),
          finalContent: drafted.html,
          enclosures: String(b.enclosures || '').trim().slice(0, 2000),
          copyTo: String(b.copyTo || '').trim().slice(0, 2000),
          priority: (['Normal', 'Immediate', 'Most Immediate', 'Time-Bound', 'Confidential'].includes(String(b.priority))
            ? String(b.priority)
            : 'Normal') as 'Normal' | 'Immediate' | 'Most Immediate' | 'Time-Bound' | 'Confidential',
          dueDate: String(b.dueDate || '').trim().slice(0, 30),
          dispatchStatus: (['Pending', 'Dispatched', 'Replied', 'Closed'].includes(String(b.dispatchStatus))
            ? String(b.dispatchStatus)
            : 'Pending') as 'Pending' | 'Dispatched' | 'Replied' | 'Closed',
          dispatchMode: (['eOffice', 'Email', 'Post', 'Speed Post', 'By Hand'].includes(String(b.dispatchMode))
            ? String(b.dispatchMode)
            : 'eOffice') as 'eOffice' | 'Email' | 'Post' | 'Speed Post' | 'By Hand',
          fileNo: String(b.fileNo || '').trim().slice(0, 120),
          status: 'Draft' as const,
        });
        savedId = String(doc._id);
      } catch (saveErr) {
        console.warn('[OfficeLetters] history save skipped:', (saveErr as Error)?.message);
      }
    }

    return res.json({
      success: true,
      result: drafted.html,
      letterNo: drafted.letterNo,
      letterDate: drafted.letterDate,
      letterId: savedId,
      saved: Boolean(savedId),
      usedFallback: drafted.usedFallback,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err?.message || 'Could not draft document right now.' });
  }
});

// POST /api/office-letters/refine — 1-click refine/translate/tone-shift existing HTML body
router.post('/refine', letterAiLimiter, optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const html = String(req.body?.html || '').trim();
    const rawAction = String(req.body?.action || 'formal').trim() as RefineAction;
    const action: RefineAction = REFINE_ACTIONS.has(rawAction) ? rawAction : 'formal';
    if (!html) return res.status(400).json({ success: false, message: 'No letter content to refine.' });

    const out = await refineOfficeLetterWithAI({
      html: html.slice(0, 100000),
      action,
      customInstruction: String(req.body?.customInstruction || '').trim().slice(0, 500),
      language: String(req.body?.language || '').trim().slice(0, 60),
    });

    return res.json({
      success: true,
      result: out.html,
      usedFallback: out.usedFallback,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err?.message || 'Could not refine document.' });
  }
});

// POST /api/office-letters/scan — multimodal OCR for uploaded JPG/PNG/WEBP/PDF
router.post('/scan', letterAiLimiter, optionalAuth, upload.single('file'), async (req: AuthRequest, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: 'Please select a JPG, PNG, WEBP image or PDF document.' });
    }
    const result = await scanOfficeDocumentWithAI(file.buffer, file.mimetype);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err?.message || 'Document scan failed.' });
  }
});

// GET /api/office-letters/history — list user's saved letters
router.get('/history', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const query: Record<string, any> = {
      isDeletedForUser: { $ne: true },
      userId: new mongoose.Types.ObjectId(req.user!.userId),
    };
    const items = await OfficeLetter.find(query).sort({ updatedAt: -1 }).limit(200).lean();
    return res.json({ success: true, letters: items });
  } catch (err) {
    next(err);
  }
});

// POST /api/office-letters/history — save edits or manual letter to history
router.post('/history', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const b = req.body || {};
    const sanitizedContent = sanitizeLetterHtml(String(b.finalContent || ''));
    const payload = {
      folder: normalizeFolder(b.folder),
      docType: String(b.docType || 'Letter').trim().slice(0, 40),
      customDocType: String(b.customDocType || '').trim().slice(0, 80),
      orgType: String(b.orgType || 'None').trim().slice(0, 80),
      customHeader: String(b.customHeader || '').trim().slice(0, 240),
      bilingualHeader: Boolean(b.bilingualHeader ?? true),
      language: String(b.language || 'English').trim().slice(0, 60),
      tone: String(b.tone || 'Professional').trim().slice(0, 40),
      letterNo: String(b.letterNo || '').trim().slice(0, 120),
      letterDate: String(b.letterDate || '').trim().slice(0, 40),
      senderName: String(b.senderName || '').trim().slice(0, 120),
      designation: String(b.designation || '').trim().slice(0, 140),
      receiverName: String(b.receiverName || '').trim().slice(0, 160),
      receiverAddress: String(b.receiverAddress || '').trim().slice(0, 300),
      subject: String(b.subject || '').trim().slice(0, 300) || 'Untitled Official Letter',
      reference: String(b.reference || '').trim().slice(0, 300),
      roughPoints: String(b.roughPoints || '').slice(0, 16000),
      finalContent: sanitizedContent,
      enclosures: String(b.enclosures || '').trim().slice(0, 2000),
      copyTo: String(b.copyTo || '').trim().slice(0, 2000),
      priority: (['Normal', 'Immediate', 'Most Immediate', 'Time-Bound', 'Confidential'].includes(String(b.priority))
        ? String(b.priority)
        : 'Normal') as 'Normal' | 'Immediate' | 'Most Immediate' | 'Time-Bound' | 'Confidential',
      dueDate: String(b.dueDate || '').trim().slice(0, 30),
      dispatchStatus: (['Pending', 'Dispatched', 'Replied', 'Closed'].includes(String(b.dispatchStatus))
        ? String(b.dispatchStatus)
        : 'Pending') as 'Pending' | 'Dispatched' | 'Replied' | 'Closed',
      dispatchMode: (['eOffice', 'Email', 'Post', 'Speed Post', 'By Hand'].includes(String(b.dispatchMode))
        ? String(b.dispatchMode)
        : 'eOffice') as 'eOffice' | 'Email' | 'Post' | 'Speed Post' | 'By Hand',
      fileNo: String(b.fileNo || '').trim().slice(0, 120),
      status: (b.status === 'Final' ? 'Final' : 'Draft') as 'Draft' | 'Final',
    };

    const letterId = String(b.letterId || '').trim();
    if (letterId && mongoose.Types.ObjectId.isValid(letterId)) {
      const existing = await OfficeLetter.findById(letterId);
      if (existing && (String(existing.userId) === req.user!.userId || req.user!.role === 'admin')) {
        Object.assign(existing, payload);
        await existing.save();
        return res.json({ success: true, letter: existing, updated: true });
      }
    }

    const created = await OfficeLetter.create({
      userId: new mongoose.Types.ObjectId(req.user!.userId),
      ...payload,
    });
    return res.json({ success: true, letter: created, updated: false });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/office-letters/history/:id/tracking — update Dak Register dispatch tracking metadata
router.patch('/history/:id/tracking', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid letter ID.' });

    const letter = await OfficeLetter.findById(id);
    if (!letter || letter.isDeletedForUser) return res.status(404).json({ message: 'Letter not found.' });
    if (String(letter.userId) !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed.' });
    }

    const b = req.body || {};
    if (b.dispatchStatus !== undefined && ['Pending', 'Dispatched', 'Replied', 'Closed'].includes(String(b.dispatchStatus))) {
      letter.dispatchStatus = b.dispatchStatus;
    }
    if (b.priority !== undefined && ['Normal', 'Immediate', 'Most Immediate', 'Time-Bound', 'Confidential'].includes(String(b.priority))) {
      letter.priority = b.priority;
    }
    if (b.dispatchMode !== undefined && ['eOffice', 'Email', 'Post', 'Speed Post', 'By Hand'].includes(String(b.dispatchMode))) {
      letter.dispatchMode = b.dispatchMode;
    }
    if (b.folder !== undefined) {
      letter.folder = normalizeFolder(b.folder);
    }
    if (b.dueDate !== undefined) letter.dueDate = String(b.dueDate).trim().slice(0, 30);
    if (b.fileNo !== undefined) letter.fileNo = String(b.fileNo).trim().slice(0, 120);

    await letter.save();
    return res.json({ success: true, letter });
  } catch (err) {
    next(err);
  }
});

// POST /api/office-letters/next-number — generate sequential official Railway file/letter number
router.post('/next-number', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const folder = normalizeFolder(req.body?.folder);
    const rawPrefix = String(req.body?.prefix || '').trim().replace(/\/+$/, '');
    const year = new Date().getFullYear();

    let prefix = rawPrefix;
    let seq = 1;

    if (req.user?.userId && isDbConnected() && mongoose.Types.ObjectId.isValid(req.user.userId)) {
      const userDoc = await User.findById(req.user.userId).select('officeProfile.defaultLetterPrefix').lean();
      if (!prefix && (userDoc as any)?.officeProfile?.defaultLetterPrefix) {
        prefix = String((userDoc as any).officeProfile.defaultLetterPrefix).trim().replace(/\/+$/, '');
      }
      const count = await OfficeLetter.countDocuments({
        userId: new mongoose.Types.ObjectId(req.user.userId),
        folder,
        isDeletedForUser: { $ne: true },
      });
      seq = count + 1;
    }

    const basePrefix = prefix || 'IR/EST';
    const nextNumber = `${basePrefix}/${year}/${folder}-${String(seq).padStart(4, '0')}`;
    return res.json({ success: true, nextNumber, seq, folder, year });
  } catch {
    const folder = normalizeFolder(req.body?.folder);
    const year = new Date().getFullYear();
    return res.json({ success: true, nextNumber: `IR/EST/${year}/${folder}-0001`, seq: 1, folder, year });
  }
});

// PATCH /api/office-letters/history/:id/favorite — toggle star
router.patch('/history/:id/favorite', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid letter ID.' });

    const letter = await OfficeLetter.findById(id);
    if (!letter || letter.isDeletedForUser) return res.status(404).json({ message: 'Letter not found.' });
    if (String(letter.userId) !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed.' });
    }

    letter.isFavorite = !letter.isFavorite;
    await letter.save();
    return res.json({ success: true, isFavorite: letter.isFavorite });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/office-letters/history/:id — soft delete
router.delete('/history/:id', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid letter ID.' });

    const letter = await OfficeLetter.findById(id);
    if (!letter) return res.status(404).json({ message: 'Letter not found.' });
    if (String(letter.userId) !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed.' });
    }

    letter.isDeletedForUser = true;
    await letter.save();
    return res.json({ success: true, message: 'Letter removed from history.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/office-letters/templates — system defaults + user's personal templates
router.get('/templates', optionalAuth, async (req: AuthRequest, res: Response, next: any) => {
  try {
    let mine: any[] = [];
    if (req.user?.userId && isDbConnected() && mongoose.Types.ObjectId.isValid(req.user.userId)) {
      mine = await OfficeTemplate.find({
        userId: new mongoose.Types.ObjectId(req.user.userId),
        isDefault: { $ne: true },
      })
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean();
    }
    return res.json({
      success: true,
      system: DEFAULT_OFFICE_TEMPLATES,
      mine,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/office-letters/templates — save personal template
router.post('/templates', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    if (!title) return res.status(400).json({ message: 'Template title is required.' });

    const doc = await OfficeTemplate.create({
      userId: new mongoose.Types.ObjectId(req.user!.userId),
      title,
      category: String(req.body?.category || 'Custom').trim().slice(0, 40),
      docType: String(req.body?.docType || 'Letter').trim().slice(0, 40),
      subject: String(req.body?.subject || '').trim().slice(0, 300),
      roughPoints: String(req.body?.roughPoints || '').trim().slice(0, 10000),
      isDefault: false,
    });
    return res.json({ success: true, template: doc });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/office-letters/templates/:id — delete personal template
router.delete('/templates/:id', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ message: 'Invalid template ID.' });

    const tpl = await OfficeTemplate.findById(id);
    if (!tpl) return res.status(404).json({ message: 'Template not found.' });
    if (tpl.isDefault) return res.status(403).json({ message: 'Cannot delete built-in template.' });
    if (String(tpl.userId) !== req.user!.userId && req.user!.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed.' });
    }

    await OfficeTemplate.deleteOne({ _id: tpl._id });
    return res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Multer error handler scoped to this router
router.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err && (err instanceof multer.MulterError || /Only JPG/i.test(err.message || ''))) {
    return res.status(400).json({ success: false, message: err.message });
  }
  next(err);
});

export default router;
