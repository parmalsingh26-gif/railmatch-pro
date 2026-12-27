import express from 'express';
import { registerAndOnboard } from '../controllers/authController';
import { getUserProfile, updateUserProfile } from '../controllers/userController';
import { authenticateJWT, requireOwnerOrAdmin } from '../middlewares/auth';
import { requireDb } from '../middlewares/security';

const router = express.Router();

// Backwards-compatible alias for onboarding registration (requires password, never overwrites existing accounts)
router.post('/onboard', requireDb, registerAndOnboard);
router.get('/users/:hrmsId', requireDb, authenticateJWT, requireOwnerOrAdmin('hrmsId'), getUserProfile);
router.put('/users/:hrmsId', requireDb, authenticateJWT, requireOwnerOrAdmin('hrmsId'), updateUserProfile);

export default router;
