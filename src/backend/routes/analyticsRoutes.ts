import express, { Request, Response } from 'express';
import { TransferRequest } from '../models/TransferRequest';
import { Connection } from '../models/Connection';
import { SavedMatch } from '../models/SavedMatch';
import { User } from '../models/User';
import { RAILWAY_ZONES } from '../../data/railwayMasterData';
import { authenticateJWT, optionalAuth, type AuthRequest } from '../middlewares/auth';
import { cache } from '../services/cacheService';
import { isDbConnected } from '../config/db';

const router = express.Router();

// GET /api/stats - public aggregated stats with caching (NO fake inflation)
router.get('/stats', async (_req: Request, res: Response, next: any) => {
  try {
    const cached = cache.get<any>('stats:global');
    if (cached) return res.json(cached);

    if (!isDbConnected()) {
      return res.json({
        activeRequests: 0,
        verifiedUsers: 0,
        connectionsAccepted: 0,
        zonesCovered: RAILWAY_ZONES.length,
        source: 'offline',
      });
    }

    const [activeRequests, verifiedUsers, connectionsAccepted, pendingConnections] = await Promise.all([
      TransferRequest.countDocuments({ isActive: true }),
      User.countDocuments({ isVerified: true }),
      Connection.countDocuments({ status: 'accepted' }),
      Connection.countDocuments({ status: 'pending' }),
    ]);

    const payload = {
      activeRequests,
      verifiedUsers,
      connectionsAccepted,
      pendingConnections,
      zonesCovered: RAILWAY_ZONES.length,
      source: 'live',
    };
    cache.set('stats:global', payload, 30_000);
    return res.json(payload);
  } catch (err: any) {
    next(err);
  }
});

// GET /api/analytics/zones - real live demand/supply across all 18 zones
router.get('/analytics/zones', async (_req: Request, res: Response, next: any) => {
  try {
    const cached = cache.get<any>('analytics:zones');
    if (cached) return res.json(cached);

    if (!isDbConnected()) {
      return res.json({
        zones: RAILWAY_ZONES.map((z) => ({
          zone: z.name,
          code: z.code,
          hq: z.hq,
          demand: 0,
          supply: 0,
        })),
        totalActive: 0,
        source: 'offline',
      });
    }

    const [supplyAgg, demandAgg, totalActive] = await Promise.all([
      TransferRequest.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$zone', count: { $sum: 1 } } },
      ]),
      TransferRequest.aggregate([
        { $match: { isActive: true } },
        { $unwind: '$wantedZones' },
        { $group: { _id: '$wantedZones', count: { $sum: 1 } } },
      ]),
      TransferRequest.countDocuments({ isActive: true }),
    ]);

    const supplyMap = new Map(supplyAgg.map((x: any) => [x._id, x.count]));
    const demandMap = new Map(demandAgg.map((x: any) => [x._id, x.count]));

    const zones = RAILWAY_ZONES.map((z) => ({
      zone: z.name,
      code: z.code,
      hq: z.hq,
      supply: supplyMap.get(z.name) || 0,
      demand: demandMap.get(z.name) || 0,
    }));

    const payload = { zones, totalActive, source: 'live' };
    cache.set('analytics:zones', payload, 60_000);
    return res.json(payload);
  } catch (err: any) {
    next(err);
  }
});

// GET /api/analytics/insights - personalized match probability & action plan
router.get('/analytics/insights', optionalAuth, async (req: AuthRequest, res: Response, next: any) => {
  try {
    if (!isDbConnected() || !req.user) {
      return res.json({
        probabilityScore: 0,
        demandForMyZone: 0,
        supplyInWantedZones: 0,
        directMutualCount: 0,
        recommendations: [
          'Complete your profile with educational qualifications (ITI/Diploma/B.Tech) to avoid false reversion warnings.',
          'Select multiple wanted divisions/zones to unlock 3-way and 4-way chain matches.',
          'Keep your medical category and recruitment type accurate for valid IREM Para 226 matching.',
        ],
        topOrigins: [],
        topDestinations: [],
        source: isDbConnected() ? 'guest' : 'offline',
      });
    }

    const myReq = await TransferRequest.findOne({ userId: req.user.userId, isActive: true }).lean();
    if (!myReq) {
      return res.json({
        probabilityScore: 0,
        demandForMyZone: 0,
        supplyInWantedZones: 0,
        directMutualCount: 0,
        recommendations: ['Create an active transfer request to generate personalized insights.'],
        topOrigins: [],
        topDestinations: [],
        source: 'live',
      });
    }

    const [demandForMyZone, supplyInWantedZones, directMutualCount, topOrigins, topDestinations] = await Promise.all([
      TransferRequest.countDocuments({
        isActive: true,
        department: myReq.department,
        gradePay: myReq.gradePay,
        wantedZones: myReq.zone,
      }),
      TransferRequest.countDocuments({
        isActive: true,
        department: myReq.department,
        gradePay: myReq.gradePay,
        zone: { $in: myReq.wantedZones },
      }),
      TransferRequest.countDocuments({
        isActive: true,
        userId: { $ne: req.user.userId },
        department: myReq.department,
        gradePay: myReq.gradePay,
        zone: { $in: myReq.wantedZones },
        wantedZones: myReq.zone,
      }),
      TransferRequest.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$zone', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
      TransferRequest.aggregate([
        { $match: { isActive: true } },
        { $unwind: '$wantedZones' },
        { $group: { _id: '$wantedZones', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
    ]);

    const user = await User.findById(req.user.userId).lean();
    let score = 20;
    score += Math.min(35, directMutualCount * 12);
    score += Math.min(20, demandForMyZone * 4);
    score += Math.min(15, supplyInWantedZones * 3);
    if (user?.isVerified) score += 5;
    if ((user?.educationalQualifications || []).length > 0) score += 5;
    const probabilityScore = Math.min(98, score);

    const recommendations: string[] = [];
    if (myReq.wantedZones.length < 3) {
      recommendations.push(`You currently selected ${myReq.wantedZones.length} wanted zone(s). Adding adjacent zones improves 2-way & 3-way match odds significantly.`);
    }
    if ((user?.educationalQualifications || []).length === 0) {
      recommendations.push('Add your educational qualifications (e.g. 10th, ITI, Diploma, Graduate) so promotee vs direct-recruit reversion rules are evaluated accurately.');
    }
    if (directMutualCount > 0) {
      recommendations.push(`Good news: ${directMutualCount} potential direct mutual match(es) exist in your department & GP right now. Visit AI Matchmaker to connect.`);
    } else {
      recommendations.push('No direct 2-way partner yet in your exact zone pair. Enable 3-way / 4-way chain searches in AI Matchmaker.');
    }
    if (!user?.isVerified) {
      recommendations.push('Your profile is pending verification. Verified profiles rank higher in match cycles and build trust.');
    }

    return res.json({
      probabilityScore,
      demandForMyZone,
      supplyInWantedZones,
      directMutualCount,
      recommendations,
      topOrigins: topOrigins.map((o: any) => ({ zone: o._id, count: o.count })),
      topDestinations: topDestinations.map((d: any) => ({ zone: d._id, count: d.count })),
      source: 'live',
    });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/history - real user activity timeline
router.get('/history', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const userId = req.user!.userId;
    const [user, transferRequest, connections, savedMatches] = await Promise.all([
      User.findById(userId).lean(),
      TransferRequest.findOne({ userId }).sort({ createdAt: -1 }).lean(),
      Connection.find({ $or: [{ requesterId: userId }, { recipientId: userId }] })
        .populate('requesterId', 'name hrmsId')
        .populate('recipientId', 'name hrmsId')
        .sort({ updatedAt: -1 })
        .limit(20)
        .lean(),
      SavedMatch.find({ userId }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const events: Array<{ id: string; action: string; description: string; status: 'completed' | 'pending' | 'in-progress' | 'failed'; date: Date }> = [];

    if (user) {
      events.push({
        id: `reg-${user._id}`,
        action: 'Account Created',
        description: `Registered on RailMatch Pro with HRMS ID ${user.hrmsId}.`,
        status: 'completed',
        date: user.createdAt,
      });
      if (user.isVerified) {
        events.push({
          id: `ver-${user._id}`,
          action: 'Profile Verified',
          description: 'Your HRMS profile has been verified by administration.',
          status: 'completed',
          date: user.updatedAt,
        });
      }
    }

    if (transferRequest) {
      events.push({
        id: `tr-${transferRequest._id}`,
        action: transferRequest.isActive ? 'Transfer Request Active' : 'Transfer Request Paused',
        description: `${transferRequest.zone} (${transferRequest.division}) → ${transferRequest.wantedZones.join(', ')} • ${transferRequest.department} GP ₹${transferRequest.gradePay}`,
        status: transferRequest.isActive ? 'in-progress' : 'pending',
        date: transferRequest.createdAt,
      });
    }

    for (const c of connections as any[]) {
      const amRequester = String(c.requesterId?._id) === userId;
      const partner = amRequester ? c.recipientId : c.requesterId;
      const statusMap: Record<string, 'completed' | 'pending' | 'in-progress' | 'failed'> = {
        accepted: 'completed',
        pending: 'pending',
        declined: 'failed',
        cancelled: 'failed',
      };
      events.push({
        id: `conn-${c._id}`,
        action:
          c.status === 'accepted'
            ? `Connected with ${partner?.name || 'Partner'}`
            : c.status === 'pending'
              ? amRequester
                ? `Connection Request Sent to ${partner?.name || 'Partner'}`
                : `Connection Request Received from ${partner?.name || 'Partner'}`
              : `Connection ${c.status} (${partner?.name || 'Partner'})`,
        description: `${c.matchType} transfer inquiry • HRMS ${partner?.hrmsId || ''}`,
        status: statusMap[c.status] || 'pending',
        date: c.updatedAt || c.createdAt,
      });
    }

    for (const s of savedMatches as any[]) {
      events.push({
        id: `saved-${s._id}`,
        action: `Saved ${String(s.matchData?.type || '').toUpperCase()} Match`,
        description: `Match Score ${s.matchData?.matchScore ?? 0}% bookmarked for review.`,
        status: 'completed',
        date: s.createdAt,
      });
    }

    events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return res.json({ events });
  } catch (err: any) {
    next(err);
  }
});

export default router;
