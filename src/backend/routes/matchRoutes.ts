import express, { Response } from 'express';
import { getMatches, searchTransfers, advancedCheck, simulateEngine, checkRules } from '../controllers/matchController';
import { optionalAuth, type AuthRequest } from '../middlewares/auth';
import { executeSmartSearch } from '../services/smartSearchService';

const router = express.Router();

router.get('/matches', optionalAuth, getMatches);
router.get('/search', optionalAuth, searchTransfers);
router.get('/smart-search', optionalAuth, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 160) : '';
    const from = typeof req.query.from === 'string' ? req.query.from.trim().slice(0, 80) : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to.trim().slice(0, 80) : undefined;
    const direction = typeof req.query.direction === 'string' ? req.query.direction.trim() : undefined;
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : undefined;
    const gradePay = typeof req.query.gradePay === 'string' ? req.query.gradePay.trim() : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : undefined;
    const includeNearby = req.query.includeNearby !== 'false';
    const limit = Math.max(1, Math.min(40, parseInt(String(req.query.limit || '24'), 10) || 24));
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);

    const result = await executeSmartSearch({
      q,
      from,
      to,
      direction,
      department,
      gradePay,
      category,
      includeNearby,
      isAuthenticated: Boolean(req.user),
      limit,
      page,
    });
    return res.json(result);
  } catch (err: any) {
    next(err);
  }
});
router.post('/rules/advanced-check', advancedCheck);
router.post('/rules/simulate-engine', simulateEngine);
router.post('/rules/check', checkRules);

export default router;
