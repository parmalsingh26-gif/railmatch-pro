import express, { Response } from 'express';
import { SavedMatch } from '../models/SavedMatch';
import { User } from '../models/User';
import { authenticateJWT, requireOwnerOrAdmin, type AuthRequest } from '../middlewares/auth';
import { saveMatchSchema } from '../utils/validations';

const router = express.Router();

// GET /api/saved-matches/:hrmsId
router.get('/:hrmsId', authenticateJWT, requireOwnerOrAdmin('hrmsId'), async (req: AuthRequest, res: Response, next: any) => {
  try {
    const user = await User.findOne({ hrmsId: String(req.params.hrmsId).toUpperCase() });
    if (!user) return res.status(404).json({ message: 'User not found' });
    const saved = await SavedMatch.find({ userId: user._id }).sort({ createdAt: -1 }).limit(100).lean();
    return res.json(saved);
  } catch (err: any) {
    next(err);
  }
});

// POST /api/saved-matches - save match for authenticated user ONLY
router.post('/', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const { matchData, note } = saveMatchSchema.parse(req.body);
    const saved = await SavedMatch.create({
      userId: req.user!.userId,
      matchData,
      note,
    });
    return res.status(201).json(saved);
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'Match is already saved.' });
    }
    next(err);
  }
});

// DELETE /api/saved-matches/:id - ownership verified
router.delete('/:id', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const deleted = await SavedMatch.findOneAndDelete({
      _id: req.params.id,
      userId: req.user!.userId,
    });
    if (!deleted) return res.status(404).json({ message: 'Saved match not found.' });
    return res.json({ success: true });
  } catch (err: any) {
    next(err);
  }
});

export default router;
