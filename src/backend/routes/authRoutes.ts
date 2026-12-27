import express from 'express';
import {
  registerAndOnboard,
  loginUser,
  getCurrentSession,
  changePassword,
  forgotPasswordReset,
} from '../controllers/authController';
import { authenticateJWT } from '../middlewares/auth';

const router = express.Router();

router.post('/register', registerAndOnboard);
router.post('/login', loginUser);
router.post('/forgot-password', forgotPasswordReset);
router.post('/change-password', authenticateJWT, changePassword);
router.get('/me', authenticateJWT, getCurrentSession);

export default router;
