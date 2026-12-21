import express from 'express';
import { getMatches, searchTransfers, advancedCheck, simulateEngine, checkRules } from '../controllers/matchController';
import { optionalAuth } from '../middlewares/auth';

const router = express.Router();

router.get('/matches', optionalAuth, getMatches);
router.get('/search', optionalAuth, searchTransfers);
router.post('/rules/advanced-check', advancedCheck);
router.post('/rules/simulate-engine', simulateEngine);
router.post('/rules/check', checkRules);

export default router;
