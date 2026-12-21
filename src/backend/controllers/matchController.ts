import { Request, Response } from 'express';
import { TransferRequest } from '../models/TransferRequest';
import { findMatchCycles, type CandidateEmployee } from '../services/matchmakingService';
import { checkAdvancedEligibility } from '../../../advancedEligibilityChecker';
import { RailwayRuleEngine } from '../../railwayRuleEngine';
import { escapeRegex, normalizeDepartment } from '../../data/railwayMasterData';
import type { AuthRequest } from '../middlewares/auth';
import { isDbConnected } from '../config/db';
import { handleDbFallbackError } from '../middlewares/security';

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
    wantedZones: Array.isArray(r.wantedZones) ? r.wantedZones : [],
    wantedDivisions: Array.isArray(r.wantedDivisions) ? r.wantedDivisions : [],
    wantedStations: Array.isArray(r.wantedStations) ? r.wantedStations : [],
  };
}

export const getMatches = async (req: AuthRequest, res: Response, next: any) => {
  try {
    if (!isDbConnected()) {
      return res.json({ matches: [], total: 0, source: 'offline' });
    }

    const typeFilter = String(req.query.type || 'all');
    const onlyEligible = req.query.onlyEligible === 'true';
    const minScore = Math.max(0, Math.min(100, parseInt(String(req.query.minScore || '0'), 10) || 0));
    const maxDepth = Math.max(2, Math.min(4, parseInt(String(req.query.maxDepth || '4'), 10) || 4));
    const scope = String(req.query.scope || (req.user ? 'mine' : 'all'));

    let poolFilter: Record<string, any> = { isActive: true };
    let rootUserId: string | undefined;

    if (scope === 'mine' && req.user) {
      const myReq = await TransferRequest.findOne({ userId: req.user.userId, isActive: true }).lean();
      if (myReq) {
        poolFilter = {
          isActive: true,
          department: myReq.department,
          gradePay: myReq.gradePay,
        };
        rootUserId = String(req.user.userId);
      }
    }

    // Bounded fetch for safety & low memory footprint
    const requests = await TransferRequest.find(poolFilter)
      .populate('userId', 'hrmsId name status isVerified recruitmentType medicalCategory appointedAgainstCategory educationalQualifications initialAppointment isPwBD spouseGround hasQuarters hasPendingVigilanceOrDAR')
      .sort({ updatedAt: -1 })
      .limit(800)
      .lean();

    const employees = requests
      .map(mapRequestToCandidate)
      .filter((c): c is CandidateEmployee => c !== null && c.wantedZones.length > 0);

    let matches = findMatchCycles(employees, {
      maxDepth,
      maxResults: 50,
      rootUserId,
      onlyEligible,
      minScore,
      timeBudgetMs: 300,
    });

    if (['2-way', '3-way', '4-way'].includes(typeFilter)) {
      matches = matches.filter((m) => m.type === typeFilter);
    }

    return res.json({
      matches,
      total: matches.length,
      scope: rootUserId ? 'mine' : 'all',
    });
  } catch (err: any) {
    if (handleDbFallbackError(err)) {
      return res.json({ matches: [], total: 0, source: 'offline' });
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
    const wantedZone = typeof req.query.wantedZone === 'string' ? req.query.wantedZone.trim() : '';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const gradePay = typeof req.query.gradePay === 'string' ? req.query.gradePay.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const station = typeof req.query.station === 'string' ? req.query.station.trim().slice(0, 60) : '';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(String(req.query.limit || '20'), 10) || 20));

    const query: Record<string, any> = { isActive: true };
    if (zone) query.zone = zone;
    if (wantedZone) query.wantedZones = wantedZone;
    if (department) query.department = normalizeDepartment(department);
    if (gradePay) query.gradePay = gradePay;
    if (category) query.category = category;
    if (station) {
      const safeRegex = new RegExp(escapeRegex(station), 'i');
      query.$or = [{ station: safeRegex }, { division: safeRegex }, { post: safeRegex }];
    }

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
        .lean(),
      TransferRequest.countDocuments(query),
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
