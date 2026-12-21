import express from 'express';
import { registerAndOnboard } from '../controllers/authController';
import { getUserProfile, updateUserProfile } from '../controllers/userController';
import { authenticateJWT, requireOwnerOrAdmin } from '../middlewares/auth';

const router = express.Router();

// Backwards-compatible alias for onboarding registration (requires password, never overwrites existing accounts)
router.post('/onboard', registerAndOnboard);
router.get('/users/:hrmsId', authenticateJWT, requireOwnerOrAdmin('hrmsId'), getUserProfile);
router.put('/users/:hrmsId', authenticateJWT, requireOwnerOrAdmin('hrmsId'), updateUserProfile);

export default router;
