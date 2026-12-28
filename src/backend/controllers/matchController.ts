import { Request, Response } from 'express';
import { TransferRequest } from '../models/TransferRequest';
import { CommunityPost } from '../models/CommunityPost';
import { getSiteConfig } from '../models/SiteConfig';
import { findMatchCycles, type CandidateEmployee } from '../services/matchmakingService';
import { checkAdvancedEligibility } from '../../../advancedEligibilityChecker';
import { RailwayRuleEngine } from '../../railwayRuleEngine';
import {
  NEARBY_ZONES_MAP,
  escapeRegex,
  evaluatePostCadreCompatibility,
  getAllZonesForDivision,
  getNearbyDivisions,
  normalizeDepartment,
  resolvePostCadre,
  sanitizeEmployeeDisplayName,
} from '../../data/railwayMasterData';
import type { AuthRequest } from '../middlewares/auth';
import { isDbConnected } from '../config/db';
import { handleDbFallbackError, maskPhoneNumber } from '../middlewares/security';
import { cache } from '../services/cacheService';

function mapRequestToCandidate(r: any): CandidateEmployee | null {
  if (!r?.userId) return null;
  const u = r.userId;
  return {
    id: String(r._id),
    userId: String(u._id),
    hrmsId: u.hrmsId,
    name: u.name,
    zone: r.zone,
    division: r.division,
    station: r.station,
    department: normalizeDepartment(r.department),
    post: r.post,
    gradePay: String(r.gradePay),
    category: r.category || 'UR',
    appointedAgainstCategory: u.appointedAgainstCategory || r.category || 'UR',
    recruitmentType: u.recruitmentType || 'Direct Recruitment (RRB/RRC)',
    medicalCategory: u.medicalCategory || 'B1',
    educationalQualifications: Array.isArray(u.educationalQualifications) ? u.educationalQualifications : [],
    probationCompleted: r.probationCompleted ?? true,
    isPromoted: Boolean(r.currentStatus?.isPromoted),
    initialGradePay: String(u.initialAppointment?.gradePay || r.gradePay),
    initialPost: u.initialAppointment?.post || r.post,
    isPwBD: Boolean(u.isPwBD),
    spouseGround: Boolean(u.spouseGround),
    hasQuarters: Boolean(u.hasQuarters),
    hasPendingVigilanceOrDAR: Boolean(u.hasPendingVigilanceOrDAR),
    isVerified: Boolean(u.isVerified),
    listingType: 'hrms',
    wantedZones: Array.isArray(r.wantedZones) ? r.wantedZones : [],
    wantedDivisions: Array.isArray(r.wantedDivisions) ? r.wantedDivisions : [],
    wantedStations: Array.isArray(r.wantedStations) ? r.wantedStations : [],
  };
}

function mapPoolPostToCandidate(p: any, isAuthenticated: boolean, maskGuests: boolean): CandidateEmployee | null {
  if (!p?.zone || !Array.isArray(p.wantedZones) || p.wantedZones.length === 0) return null;
  const rawMob = p.contactMobile ? String(p.contactMobile) : undefined;
  return {
    id: `pool-${p._id}`,
    userId: `pool-user-${p._id}`,
    hrmsId: p.hrmsId || `POOL${String(p._id).slice(-5).toUpperCase()}`,
    name: sanitizeEmployeeDisplayName(p.senderName, p.post, p.division),
    zone: p.zone,
    division: p.division || 'Unspecified',
    station: p.station || 'Unspecified',
    department: normalizeDepartment(p.department),
    post: p.post || 'Unspecified',
    gradePay: String(p.gradePay),
    category: p.category || 'UR',
    appointedAgainstCategory: p.category || 'UR',
    recruitmentType: 'Direct Recruitment (RRB/RRC)',
    medicalCategory: 'B1',
    educationalQualifications: [],
    probationCompleted: true,
    isPromoted: false,
    initialGradePay: String(p.gradePay),
    initialPost: p.post || 'Unspecified',
    isPwBD: false,
    spouseGround: false,
    hasQuarters: false,
    hasPendingVigilanceOrDAR: false,
    isVerified: false,
    listingType: 'pool',
    contactMobile: rawMob ? (!isAuthenticated && maskGuests ? maskPhoneNumber(rawMob) : rawMob) : undefined,
    wantedZones: p.wantedZones,
    wantedDivisions: Array.isArray(p.wantedDivisions) ? p.wantedDivisions : [],
    wantedStations: Array.isArray(p.wantedStations) ? p.wantedStations : [],
  };
}

export const getMatches = async (req: AuthRequest, res: Response, next: any) => {
  try {
    if (!isDbConnected()) {
      return res.json({ matches: [], total: 0, groupMatchesCount: 0, source: 'offline' });
    }

    const siteCfg = await getSiteConfig();
    const typeFilter = String(req.query.type || 'all');
    const onlyEligible = req.query.onlyEligible === 'true';
    const includeNearby = req.query.includeNearby === 'true';
    const includePool =
      req.query.includePool !== undefined
        ? req.query.includePool === 'true'
        : Boolean(siteCfg.includePoolInChains);
    const minScore = Math.max(0, Math.min(100, parseInt(String(req.query.minScore || '0'), 10) || 0));
    const maxDepth = Math.max(2, Math.min(4, parseInt(String(req.query.maxDepth || '4'), 10) || 4));
    const scope = String(req.query.scope || (req.user ? 'mine' : 'all'));

    const cacheKey = `matches:${req.user?.userId || 'anon'}:${scope}:${typeFilter}:${onlyEligible}:${includeNearby}:${includePool}:${maxDepth}:${minScore}`;
    const cached = cache.get<any>(cacheKey);
    if (cached) return res.json(cached);

    const userSelectFields =
      'hrmsId name status isVerified recruitmentType medicalCategory appointedAgainstCategory educationalQualifications initialAppointment isPwBD spouseGround hasQuarters hasPendingVigilanceOrDAR';

    const poolCandidates: CandidateEmployee[] = [];
    let rawRequests: any[] = [];
    let rootUserId: string | undefined;
    let groupMatchesCount = 0;

    if (scope === 'mine' && req.user) {
      const myReq = await TransferRequest.findOne({ userId: req.user.userId, isActive: true })
        .populate('userId', userSelectFields)
        .maxTimeMS(5000)
        .lean();

      if (myReq && Array.isArray(myReq.wantedZones) && myReq.wantedZones.length > 0) {
        rootUserId = String(req.user.userId);
        const dept = myReq.department;
        const gp = myReq.gradePay;
        const myZones = Array.from(new Set([myReq.zone, ...getAllZonesForDivision(myReq.division)]));
        const wantedSet = new Set<string>(myReq.wantedZones);
        for (const wd of myReq.wantedDivisions || []) {
          for (const z of getAllZonesForDivision(wd)) wantedSet.add(z);
        }

        const myZonesSet = new Set<string>(myZones);
        if (includeNearby) {
          for (const wd of myReq.wantedDivisions || []) {
            for (const nd of getNearbyDivisions(wd)) wantedSet.add(nd.zone);
          }
          for (const wz of myReq.wantedZones) {
            for (const nz of NEARBY_ZONES_MAP[wz] || []) wantedSet.add(nz);
          }
          for (const nd of getNearbyDivisions(myReq.division, myReq.zone)) {
            myZonesSet.add(nd.zone);
          }
        }

        const wanted = Array.from(wantedSet);
        const expandedMyZones = Array.from(myZonesSet);

        // Expand department filter strictly for officially permitted cross-wing cadres:
        // - Level-1 (GP ₹1800): ANY department (RBE 99/2018 & RBE 67/2025)
        // - ALP Running: Mechanical & Electrical
        // - CCTC / TC / TTE Merged Cadre (RBE 28/2018): Commercial & Operating (Traffic)
        const myCadre = resolvePostCadre(myReq.post, myReq.department, myReq.gradePay);
        const deptFilter: Record<string, any> = myCadre.isLevel1
          ? {}
          : myCadre.cadreId === 'ALP_RUNNING'
            ? { department: { $in: Array.from(new Set(['Mechanical', 'Electrical', dept])) } }
            : myCadre.cadreId === 'CCTC_COMMERCIAL'
              ? { department: { $in: Array.from(new Set(['Commercial', 'Operating (Traffic)', dept])) } }
              : { department: dept };

        const [directPool, outboundPool, inboundPool, bridgePool, gCandidates] = await Promise.all([
          TransferRequest.find({
            isActive: true,
            userId: { $ne: req.user.userId },
            ...deptFilter,
            gradePay: gp,
            zone: { $in: wanted },
            wantedZones: { $in: expandedMyZones },
          })
            .populate('userId', userSelectFields)
            .sort({ updatedAt: -1 })
            .limit(200)
            .maxTimeMS(5000)
            .lean(),
          TransferRequest.find({
            isActive: true,
            userId: { $ne: req.user.userId },
            ...deptFilter,
            gradePay: gp,
            zone: { $in: wanted },
          })
            .populate('userId', userSelectFields)
            .sort({ updatedAt: -1 })
            .limit(300)
            .maxTimeMS(5000)
            .lean(),
          TransferRequest.find({
            isActive: true,
            userId: { $ne: req.user.userId },
            ...deptFilter,
            gradePay: gp,
            wantedZones: { $in: expandedMyZones },
          })
            .populate('userId', userSelectFields)
            .sort({ updatedAt: -1 })
            .limit(300)
            .maxTimeMS(5000)
            .lean(),
          TransferRequest.find({
            isActive: true,
            userId: { $ne: req.user.userId },
            ...deptFilter,
            gradePay: gp,
          })
            .populate('userId', userSelectFields)
            .sort({ updatedAt: -1 })
            .limit(200)
            .maxTimeMS(5000)
            .lean(),
          CommunityPost.find({
            isActive: true,
            ...deptFilter,
            gradePay: gp,
            zone: { $in: wanted },
            wantedZones: { $in: expandedMyZones },
          })
            .select('post department gradePay')
            .limit(300)
            .maxTimeMS(5000)
            .lean(),
        ]);

        groupMatchesCount = gCandidates.filter(
          (gc: any) => evaluatePostCadreCompatibility(myReq, gc).allowed
        ).length;

        // Deduplicate by _id while always keeping myReq in pool
        const seen = new Set<string>();
        for (const r of [myReq, ...directPool, ...outboundPool, ...inboundPool, ...bridgePool]) {
          const id = String(r._id);
          if (!seen.has(id)) {
            seen.add(id);
            rawRequests.push(r);
          }
        }

        // Include compatible directory pool posts directly inside 2-way/3-way/4-way chains
        if (includePool) {
          const rawPoolPosts = await CommunityPost.find({
            isActive: true,
            ...deptFilter,
            gradePay: gp,
            $or: [{ zone: { $in: wanted } }, { wantedZones: { $in: expandedMyZones } }],
          })
            .sort({ confidence: -1, postedAt: -1 })
            .limit(300)
            .maxTimeMS(5000)
            .lean();

          for (const pp of rawPoolPosts) {
            if (!evaluatePostCadreCompatibility(myReq, pp).allowed) continue;
            const mapped = mapPoolPostToCandidate(pp, Boolean(req.user), siteCfg.maskGuestContacts);
            if (mapped) poolCandidates.push(mapped);
          }
        }
      }
    }

    if (rawRequests.length === 0 && !rootUserId) {
      rawRequests = await TransferRequest.find({ isActive: true })
        .populate('userId', userSelectFields)
        .sort({ updatedAt: -1 })
        .limit(800)
        .maxTimeMS(5000)
        .lean();
    }

    const employees = [
      ...rawRequests
        .map(mapRequestToCandidate)
        .filter((c): c is CandidateEmployee => c !== null && c.wantedZones.length > 0),
      ...poolCandidates,
    ];

    let matches = findMatchCycles(employees, {
      maxDepth,
      maxResults: 50,
      rootUserId,
      onlyEligible,
      includeNearby,
      minScore,
      timeBudgetMs: 300,
    });

    if (['2-way', '3-way', '4-way'].includes(typeFilter)) {
      matches = matches.filter((m) => m.type === typeFilter);
    }

    const payload = {
      matches,
      total: matches.length,
      groupMatchesCount,
      includePool,
      scope: rootUserId ? 'mine' : 'all',
    };
    cache.set(cacheKey, payload, 60_000);
    return res.json(payload);
  } catch (err: any) {
    if (handleDbFallbackError(err)) {
      return res.json({ matches: [], total: 0, groupMatchesCount: 0, source: 'offline' });
    }
    next(err);
  }
};

export const searchTransfers = async (req: Request, res: Response, next: any) => {
  try {
    if (!isDbConnected()) {
      return res.json({ items: [], total: 0, page: 1, limit: 20, hasMore: false, source: 'offline' });
    }

    const zone = typeof req.query.zone === 'string' ? req.query.zone.trim() : '';
    const division = typeof req.query.division === 'string' ? req.query.division.trim() : '';
    const wantedZone = typeof req.query.wantedZone === 'string' ? req.query.wantedZone.trim() : '';
    const wantedDivision = typeof req.query.wantedDivision === 'string' ? req.query.wantedDivision.trim() : '';
    const includeNearby = req.query.includeNearby === 'true';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const gradePay = typeof req.query.gradePay === 'string' ? req.query.gradePay.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const station = typeof req.query.station === 'string' ? req.query.station.trim().slice(0, 60) : '';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(String(req.query.limit || '20'), 10) || 20));

    const query: Record<string, any> = { isActive: true };
    const andClauses: any[] = [];

    if (zone && !includeNearby) query.zone = zone;
    if (division) {
      if (includeNearby) {
        const nearby = getNearbyDivisions(division, zone || undefined).map((d) => d.division);
        const divRegexes = [division, ...nearby].map((d) => new RegExp(escapeRegex(d), 'i'));
        query.division = { $in: divRegexes };
      } else {
        query.division = new RegExp(escapeRegex(division), 'i');
      }
    } else if (zone && includeNearby) {
      query.zone = { $in: [zone, ...(NEARBY_ZONES_MAP[zone] || [])] };
    }

    if (wantedZone && !wantedDivision) {
      query.wantedZones = includeNearby ? { $in: [wantedZone, ...(NEARBY_ZONES_MAP[wantedZone] || [])] } : wantedZone;
    }
    if (wantedDivision) {
      if (includeNearby) {
        const nearbyWanted = getNearbyDivisions(wantedDivision, wantedZone || undefined).map((d) => d.division);
        const wDivRegexes = [wantedDivision, ...nearbyWanted].map((d) => new RegExp(escapeRegex(d), 'i'));
        andClauses.push({
          $or: [
            { wantedDivisions: { $in: wDivRegexes } },
            ...(wantedZone ? [{ wantedZones: wantedZone }] : []),
          ],
        });
      } else {
        andClauses.push({
          $or: [
            { wantedDivisions: new RegExp(escapeRegex(wantedDivision), 'i') },
            ...(wantedZone ? [{ wantedZones: wantedZone, wantedDivisions: { $size: 0 } }] : []),
          ],
        });
      }
    }

    if (department) query.department = normalizeDepartment(department);
    if (gradePay) query.gradePay = gradePay;
    if (category) query.category = category;
    if (station) {
      const safeRegex = new RegExp(escapeRegex(station), 'i');
      andClauses.push({ $or: [{ station: safeRegex }, { division: safeRegex }, { post: safeRegex }] });
    }
    if (andClauses.length > 0) query.$and = andClauses;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      TransferRequest.find(query)
        .populate(
          'userId',
          'name hrmsId status isVerified recruitmentType medicalCategory appointedAgainstCategory educationalQualifications initialAppointment isPwBD spouseGround hasQuarters hasPendingVigilanceOrDAR'
        )
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .maxTimeMS(5000)
        .lean(),
      TransferRequest.countDocuments(query).maxTimeMS(5000),
    ]);

    return res.json({
      items,
      total,
      page,
      limit,
      hasMore: skip + items.length < total,
    });
  } catch (err: any) {
    if (handleDbFallbackError(err)) {
      return res.json({ items: [], total: 0, page: 1, limit: 20, hasMore: false, source: 'offline' });
    }
    next(err);
  }
};

export const advancedCheck = (req: Request, res: Response, next: any) => {
  try {
    const { userA, userB } = req.body || {};
    if (!userA || !userB) {
      return res.status(400).json({ message: 'Both userA and userB profiles are required.' });
    }
    return res.json(checkAdvancedEligibility(userA, userB));
  } catch (err: any) {
    next(err);
  }
};

export const simulateEngine = (req: Request, res: Response, next: any) => {
  try {
    const { userA, userB } = req.body || {};
    if (!userA || !userB) {
      return res.status(400).json({ message: 'Both userA and userB profiles are required.' });
    }
    return res.json(RailwayRuleEngine.evaluateMatch(userA, userB));
  } catch (err: any) {
    next(err);
  }
};

export const checkRules = (req: Request, res: Response) => {
  const { gradePay, category, probation, medicalCategory, recruitmentType, hasPendingVigilanceOrDAR } = req.body || {};
  const issues: string[] = [];
  const warnings: string[] = [];
  let eligible = true;

  if (probation === 'In Progress') {
    eligible = false;
    issues.push('Transfer requests are normally barred during the probation period (IREM Vol-I Para 226).');
  }
  if (hasPendingVigilanceOrDAR) {
    eligible = false;
    issues.push('Employees facing pending vigilance / major-penalty D&AR proceedings cannot be relieved (RBE 203/2019).');
  }
  if (recruitmentType === 'Sports Quota' || recruitmentType === 'Cultural Quota') {
    warnings.push(`${recruitmentType} employees typically need minimum 5 years service & GM approval (RBE 10/2018).`);
  }
  if (category && ['SC', 'ST'].includes(category)) {
    warnings.push(`Category ${category}: Must swap within the same reservation roster unless appointed on own merit against an UR vacancy (RBE 131/2017 & 22/2018).`);
  }
  warnings.push('Bottom Seniority Rule: You will take the seniority of the junior-most among the two employees; withdrawal after order issue is strictly prohibited (RBE 131/2017 & 08/2019).');

  return res.json({
    eligible,
    gradePay,
    category,
    medicalCategory,
    issues,
    warnings,
  });
};
