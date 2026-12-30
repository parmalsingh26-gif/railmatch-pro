import express from 'express';
import { registerAndOnboard } from '../controllers/authController';
import {
  getUserProfile,
  updateUserProfile,
  updateTransferStatus,
  updateUserPreferences,
} from '../controllers/userController';
import { authenticateJWT, requireOwnerOrAdmin } from '../middlewares/auth';
import { requireDb } from '../middlewares/security';

const router = express.Router();

// Backwards-compatible alias for onboarding registration (requires password, never overwrites existing accounts)
router.post('/onboard', requireDb, registerAndOnboard);
router.patch('/users/me/preferences', requireDb, authenticateJWT, updateUserPreferences);
router.get('/users/:hrmsId', requireDb, authenticateJWT, requireOwnerOrAdmin('hrmsId'), getUserProfile);
router.put('/users/:hrmsId', requireDb, authenticateJWT, requireOwnerOrAdmin('hrmsId'), updateUserProfile);
router.patch(
  '/users/:hrmsId/transfer-status',
  requireDb,
  authenticateJWT,
  requireOwnerOrAdmin('hrmsId'),
  updateTransferStatus
);

export default router;
