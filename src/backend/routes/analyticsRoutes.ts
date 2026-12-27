import express, { Request, Response } from 'express';
import { TransferRequest } from '../models/TransferRequest';
import { CommunityPost } from '../models/CommunityPost';
import { Connection } from '../models/Connection';
import { SavedMatch } from '../models/SavedMatch';
import { User } from '../models/User';
import { RAILWAY_ZONES, normalizeDepartment } from '../../data/railwayMasterData';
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
        communityPosts: 0,
        verifiedUsers: 0,
        connectionsAccepted: 0,
        completedTransfers: 0,
        zonesCovered: RAILWAY_ZONES.length,
        source: 'offline',
      });
    }

    const [activeRequests, communityPosts, verifiedUsers, connectionsAccepted, pendingConnections, completedTransfers] = await Promise.all([
      TransferRequest.countDocuments({ isActive: true }).maxTimeMS(5000),
      CommunityPost.countDocuments({ isActive: true }).maxTimeMS(5000),
      User.countDocuments({ isVerified: true }).maxTimeMS(5000),
      Connection.countDocuments({ status: 'accepted' }).maxTimeMS(5000),
      Connection.countDocuments({ status: 'pending' }).maxTimeMS(5000),
      TransferRequest.countDocuments({ transferStatus: 'completed' }).maxTimeMS(5000),
    ]);

    const payload = {
      activeRequests,
      communityPosts,
      verifiedUsers,
      connectionsAccepted,
      pendingConnections,
      completedTransfers,
      zonesCovered: RAILWAY_ZONES.length,
      source: 'live',
    };
    cache.set('stats:global', payload, 30_000);
    return res.json(payload);
  } catch (err: any) {
    next(err);
  }
});

// GET /api/analytics/zones - REAL live demand/supply combining BOTH TransferRequest AND CommunityPost
router.get('/analytics/zones', async (req: Request, res: Response, next: any) => {
  try {
    const deptRaw = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const gradePay = typeof req.query.gradePay === 'string' ? req.query.gradePay.trim() : '';
    const department = deptRaw ? normalizeDepartment(deptRaw) : '';

    const cacheKey = `analytics:zones:${department || 'all'}:${gradePay || 'all'}`;
    const cached = cache.get<any>(cacheKey);
    if (cached) return res.json(cached);

    if (!isDbConnected()) {
      return res.json({
        zones: RAILWAY_ZONES.map((z) => ({
          zone: z.name,
          code: z.code,
          hq: z.hq,
          demand: 0,
          supply: 0,
          netPressure: 0,
          pressureRatio: 0,
        })),
        topDivisions: [],
        topCorridors: [],
        departmentBreakdown: [],
        gradePayBreakdown: [],
        hrmsCount: 0,
        poolCount: 0,
        totalActive: 0,
        source: 'offline',
      });
    }

    const baseMatch: Record<string, any> = { isActive: true };
    if (department) baseMatch.department = department;
    if (gradePay) baseMatch.gradePay = gradePay;

    const corridorPipeline = [
      { $match: { ...baseMatch, zone: { $ne: 'Unspecified' } } },
      { $unwind: '$wantedZones' },
      { $match: { wantedZones: { $nin: ['', 'Unspecified'] } } },
      {
        $group: {
          _id: { fromZone: '$zone', toZone: '$wantedZones' },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 as const } },
      { $limit: 20 },
    ];

    const divSupplyPipeline = [
      { $match: { ...baseMatch, division: { $nin: ['', 'Unspecified'] } } },
      { $group: { _id: '$division', count: { $sum: 1 } } },
    ];

    const divDemandPipeline = [
      { $match: baseMatch },
      { $unwind: '$wantedDivisions' },
      { $match: { wantedDivisions: { $nin: ['', 'Unspecified'] } } },
      { $group: { _id: '$wantedDivisions', count: { $sum: 1 } } },
    ];

    const [
      trSupply,
      trDemand,
      cpSupply,
      cpDemand,
      trCount,
      cpCount,
      trCorridors,
      cpCorridors,
      trDivSupply,
      cpDivSupply,
      trDivDemand,
      cpDivDemand,
      trDepts,
      cpDepts,
      trGps,
      cpGps,
    ] = await Promise.all([
      TransferRequest.aggregate([{ $match: baseMatch }, { $group: { _id: '$zone', count: { $sum: 1 } } }]),
      TransferRequest.aggregate([{ $match: baseMatch }, { $unwind: '$wantedZones' }, { $group: { _id: '$wantedZones', count: { $sum: 1 } } }]),
      CommunityPost.aggregate([{ $match: baseMatch }, { $group: { _id: '$zone', count: { $sum: 1 } } }]),
      CommunityPost.aggregate([{ $match: baseMatch }, { $unwind: '$wantedZones' }, { $group: { _id: '$wantedZones', count: { $sum: 1 } } }]),
      TransferRequest.countDocuments(baseMatch).maxTimeMS(5000),
      CommunityPost.countDocuments(baseMatch).maxTimeMS(5000),
      TransferRequest.aggregate(corridorPipeline),
      CommunityPost.aggregate(corridorPipeline),
      TransferRequest.aggregate(divSupplyPipeline),
      CommunityPost.aggregate(divSupplyPipeline),
      TransferRequest.aggregate(divDemandPipeline),
      CommunityPost.aggregate(divDemandPipeline),
      TransferRequest.aggregate([{ $match: baseMatch }, { $group: { _id: '$department', count: { $sum: 1 } } }]),
      CommunityPost.aggregate([{ $match: baseMatch }, { $group: { _id: '$department', count: { $sum: 1 } } }]),
      TransferRequest.aggregate([{ $match: baseMatch }, { $group: { _id: '$gradePay', count: { $sum: 1 } } }]),
      CommunityPost.aggregate([{ $match: baseMatch }, { $group: { _id: '$gradePay', count: { $sum: 1 } } }]),
    ]);

    const addInto = (target: Map<string, number>, rows: any[]) => {
      for (const r of rows) {
        const key = String(r?._id || '').trim();
        if (!key || key === 'Unspecified') continue;
        target.set(key, (target.get(key) || 0) + (Number(r.count) || 0));
      }
    };

    const supplyMap = new Map<string, number>();
    const demandMap = new Map<string, number>();
    addInto(supplyMap, trSupply);
    addInto(supplyMap, cpSupply);
    addInto(demandMap, trDemand);
    addInto(demandMap, cpDemand);

    const zones = RAILWAY_ZONES.map((z) => {
      const supply = supplyMap.get(z.name) || 0;
      const demand = demandMap.get(z.name) || 0;
      return {
        zone: z.name,
        code: z.code,
        hq: z.hq,
        supply,
        demand,
        netPressure: demand - supply,
        pressureRatio: Number((demand / Math.max(1, supply)).toFixed(2)),
      };
    });

    // Merge corridors
    const corridorMap = new Map<string, { fromZone: string; toZone: string; count: number }>();
    for (const row of [...trCorridors, ...cpCorridors]) {
      const fromZone = String(row?._id?.fromZone || '').trim();
      const toZone = String(row?._id?.toZone || '').trim();
      if (!fromZone || !toZone || fromZone === toZone) continue;
      const key = `${fromZone}→${toZone}`;
      const existing = corridorMap.get(key);
      if (existing) existing.count += Number(row.count) || 0;
      else corridorMap.set(key, { fromZone, toZone, count: Number(row.count) || 0 });
    }
    const topCorridors = Array.from(corridorMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Merge divisions
    const divSupplyMap = new Map<string, number>();
    const divDemandMap = new Map<string, number>();
    addInto(divSupplyMap, trDivSupply);
    addInto(divSupplyMap, cpDivSupply);
    addInto(divDemandMap, trDivDemand);
    addInto(divDemandMap, cpDivDemand);

    const allDivNames = new Set([...divSupplyMap.keys(), ...divDemandMap.keys()]);
    const topDivisions = Array.from(allDivNames)
      .map((division) => {
        const supply = divSupplyMap.get(division) || 0;
        const demand = divDemandMap.get(division) || 0;
        return { division, supply, demand, total: supply + demand };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 12);

    // Merge departments & grade pays
    const deptMap = new Map<string, number>();
    addInto(deptMap, trDepts);
    addInto(deptMap, cpDepts);
    const departmentBreakdown = Array.from(deptMap.entries())
      .map(([name, count]) => ({ department: name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const gpMap = new Map<string, number>();
    addInto(gpMap, trGps);
    addInto(gpMap, cpGps);
    const gradePayBreakdown = Array.from(gpMap.entries())
      .map(([gp, count]) => ({ gradePay: gp, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const payload = {
      zones,
      topDivisions,
      topCorridors,
      departmentBreakdown,
      gradePayBreakdown,
      hrmsCount: trCount || 0,
      poolCount: cpCount || 0,
      totalActive: (trCount || 0) + (cpCount || 0),
      source: 'live',
    };
    cache.set(cacheKey, payload, 60_000);
    return res.json(payload);
  } catch (err: any) {
    next(err);
  }
});

// GET /api/analytics/insights - personalized match probability & action plan (includes CommunityPost pool)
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

    const [
      trDemandForMe,
      cpDemandForMe,
      trSupplyWanted,
      cpSupplyWanted,
      trDirect,
      cpDirect,
      topOrigins,
      topDestinations,
    ] = await Promise.all([
      TransferRequest.countDocuments({
        isActive: true,
        department: myReq.department,
        gradePay: myReq.gradePay,
        wantedZones: myReq.zone,
      }),
      CommunityPost.countDocuments({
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
      CommunityPost.countDocuments({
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
      CommunityPost.countDocuments({
        isActive: true,
        department: myReq.department,
        gradePay: myReq.gradePay,
        zone: { $in: myReq.wantedZones },
        wantedZones: myReq.zone,
      }),
      CommunityPost.aggregate([
        { $match: { isActive: true, zone: { $ne: 'Unspecified' } } },
        { $group: { _id: '$zone', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
      CommunityPost.aggregate([
        { $match: { isActive: true } },
        { $unwind: '$wantedZones' },
        { $group: { _id: '$wantedZones', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
    ]);

    const demandForMyZone = (trDemandForMe || 0) + (cpDemandForMe || 0);
    const supplyInWantedZones = (trSupplyWanted || 0) + (cpSupplyWanted || 0);
    const directMutualCount = (trDirect || 0) + (cpDirect || 0);

    const user = await User.findById(req.user.userId).lean();
    let score = 20;
    score += Math.min(35, directMutualCount * 10);
    score += Math.min(20, demandForMyZone * 2);
    score += Math.min(15, supplyInWantedZones * 2);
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
      recommendations.push(`Good news: ${directMutualCount} potential direct mutual match(es) exist across the live directory for your department & GP right now.`);
    } else {
      recommendations.push('No direct 2-way partner yet in your exact zone pair. Enable 3-way / 4-way chain searches in Mutual Matches.');
    }
    if (!user?.isVerified) {
      recommendations.push('Your profile is pending verification. Verified profiles rank higher in match cycles.');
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
        description: `Registered on IRMutual with HRMS ID ${user.hrmsId}.`,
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
