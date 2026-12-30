import express, { Response } from 'express';
import mongoose from 'mongoose';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { authenticateJWT, requireOwnerOrAdmin, type AuthRequest } from '../middlewares/auth';
import { handleDbFallbackError, requireDb } from '../middlewares/security';
import { runAutoMatchForUser } from '../services/alertService';

const router = express.Router();

// POST /api/notifications/scan-now — On-demand Auto-Match Radar scan for signed-in user
router.post('/scan-now', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const scan = await runAutoMatchForUser(req.user!.userId, req.user!.hrmsId);
    const userObjId = new mongoose.Types.ObjectId(req.user!.userId);
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId: userObjId }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId: userObjId, isRead: false }),
    ]);
    return res.json({ ok: true, ...scan, notifications, unreadCount });
  } catch (err: any) {
    next(err);
  }
});

// PATCH /api/notifications/auto-match-preference — Toggle Auto-Match Radar ON/OFF
router.patch('/auto-match-preference', authenticateJWT, requireDb, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const enabled = Boolean(req.body?.enabled);
    const updated = await TransferRequest.findOneAndUpdate(
      { userId: new mongoose.Types.ObjectId(req.user!.userId) },
      { $set: { autoMatchEnabled: enabled } },
      { new: true, sort: { updatedAt: -1 } }
    ).lean();
    if (!updated) {
      return res.status(404).json({ message: 'No active transfer requirement found. Create one first!' });
    }
    return res.json({ ok: true, autoMatchEnabled: updated.autoMatchEnabled !== false });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/notifications/:hrmsId - strictly owner or admin
router.get('/:hrmsId', authenticateJWT, requireOwnerOrAdmin('hrmsId'), async (req: AuthRequest, res: Response, next: any) => {
  try {
    const user = await User.findOne({ hrmsId: String(req.params.hrmsId).toUpperCase() });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId: user._id }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId: user._id, isRead: false }),
    ]);

    return res.json({ notifications, unreadCount });
  } catch (err: any) {
    if (handleDbFallbackError(err)) {
      return res.json({ notifications: [], unreadCount: 0 });
    }
    next(err);
  }
});

// PATCH /api/notifications/:id/read - ownership verified
router.patch('/:id/read', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!notif) return res.status(404).json({ message: 'Notification not found' });
    return res.json({ success: true });
  } catch (err: any) {
    next(err);
  }
});

// PATCH /api/notifications/read-all/:hrmsId
router.patch('/read-all/:hrmsId', authenticateJWT, requireOwnerOrAdmin('hrmsId'), async (req: AuthRequest, res: Response, next: any) => {
  try {
    const user = await User.findOne({ hrmsId: String(req.params.hrmsId).toUpperCase() });
    if (!user) return res.status(404).json({ message: 'User not found' });
    await Notification.updateMany({ userId: user._id, isRead: false }, { $set: { isRead: true } });
    return res.json({ success: true });
  } catch (err: any) {
    next(err);
  }
});

export default router;
