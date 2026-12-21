import express, { Response } from 'express';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { authenticateJWT, requireOwnerOrAdmin, type AuthRequest } from '../middlewares/auth';
import { handleDbFallbackError } from '../middlewares/security';

const router = express.Router();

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
