import express from 'express';
import { registerAndOnboard, loginUser, getCurrentSession } from '../controllers/authController';
import { authenticateJWT } from '../middlewares/auth';

const router = express.Router();

router.post('/register', registerAndOnboard);
router.post('/login', loginUser);
router.get('/me', authenticateJWT, getCurrentSession);

export default router;
