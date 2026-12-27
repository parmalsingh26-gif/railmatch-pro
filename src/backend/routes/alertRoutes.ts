import express, { Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { authenticateJWT, type AuthRequest } from '../middlewares/auth';
import { requireDb } from '../middlewares/security';
import { SearchAlert } from '../models/SearchAlert';
import { parseNaturalTransferQuery } from '../services/smartSearchService';

const router = express.Router();

const createAlertSchema = z.object({
  query: z.string().trim().min(2).max(160),
  label: z.string().trim().min(2).max(120).optional(),
  fromZone: z.string().trim().max(80).optional(),
  fromDivision: z.string().trim().max(80).optional(),
  toZone: z.string().trim().max(80).optional(),
  toDivision: z.string().trim().max(80).optional(),
  department: z.string().trim().max(80).optional(),
  post: z.string().trim().max(80).optional(),
  gradePay: z.string().trim().max(12).optional(),
  category: z.string().trim().max(12).optional(),
});

// GET /api/alerts — fetch signed-in user's active search alerts
router.get('/', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const alerts = await SearchAlert.find({ userId: req.user!.userId, isActive: true })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ alerts });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/alerts — create a new auto-match alert (max 10 per user)
router.post('/', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const parsedBody = createAlertSchema.parse(req.body);
    const activeCount = await SearchAlert.countDocuments({
      userId: req.user!.userId,
      isActive: true,
    });
    if (activeCount >= 10) {
      return res.status(400).json({ message: 'You can keep up to 10 active match alerts. Remove an older alert first.' });
    }

    const qLower = parsedBody.query.toLowerCase();
    const existing = await SearchAlert.findOne({
      userId: req.user!.userId,
      isActive: true,
      query: new RegExp(`^${parsedBody.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    }).lean();
    if (existing) {
      return res.json({ alert: existing, duplicate: true, message: 'This match alert is already active.' });
    }

    const interpreted = parseNaturalTransferQuery(parsedBody.query);
    const alert = await SearchAlert.create({
      userId: req.user!.userId,
      hrmsId: req.user!.hrmsId,
      label: parsedBody.label || parsedBody.query,
      query: parsedBody.query,
      fromZone: parsedBody.fromZone || interpreted.fromLocation?.zone || '',
      fromDivision: parsedBody.fromDivision || interpreted.fromLocation?.division || '',
      toZone:
        parsedBody.toZone ||
        interpreted.toLocation?.zone ||
        interpreted.targetLocation?.zone ||
        '',
      toDivision:
        parsedBody.toDivision ||
        interpreted.toLocation?.division ||
        interpreted.targetLocation?.division ||
        '',
      department: parsedBody.department || interpreted.department || '',
      post: parsedBody.post || interpreted.post || '',
      gradePay: parsedBody.gradePay || interpreted.gradePay || '',
      category: parsedBody.category || interpreted.category || '',
      isActive: true,
    });

    return res.status(201).json({
      alert,
      message: `Match alert created for "${alert.label}". You will be notified whenever a matching listing arrives.`,
    });
  } catch (err: any) {
    next(err);
  }
});

// DELETE /api/alerts/:id — remove user's own alert
router.delete('/:id', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid alert ID.' });
    }
    const deleted = await SearchAlert.findOneAndDelete({
      _id: id,
      userId: req.user!.userId,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Alert not found.' });
    }
    return res.json({ deleted: true, id });
  } catch (err: any) {
    next(err);
  }
});

export default router;
