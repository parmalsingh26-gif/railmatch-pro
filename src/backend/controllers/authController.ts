import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { Notification } from '../models/Notification';
import { AuditLog } from '../models/AuditLog';
import { loginSchema, onboardSchema } from '../utils/validations';
import { signToken, type AuthRequest } from '../middlewares/auth';
import { ENV } from '../config/env';
import { normalizeDepartment } from '../../data/railwayMasterData';
import { cache } from '../services/cacheService';

const BCRYPT_ROUNDS = 10;

export function serializeUserSafe(user: any, includePrivate: boolean = false) {
  const obj = typeof user?.toObject === 'function' ? user.toObject() : { ...user };
  delete obj.password;
  if (!includePrivate && obj.mobile) {
    obj.mobile = `******${String(obj.mobile).slice(-4)}`;
  }
  return obj;
}

export const registerAndOnboard = async (req: Request, res: Response, next: any) => {
  try {
    const data = onboardSchema.parse(req.body);
    const normalizedHrmsId = data.hrmsId.toUpperCase();
    const normalizedDept = normalizeDepartment(data.department);

    const existing = await User.findOne({ hrmsId: normalizedHrmsId });
    if (existing) {
      return res.status(409).json({
        message: `HRMS ID ${normalizedHrmsId} is already registered. Please sign in with your password instead.`,
      });
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const isAdminBootstrap = ENV.ADMIN_HRMS_IDS.includes(normalizedHrmsId);

    const user = await User.create({
      hrmsId: normalizedHrmsId,
      name: data.name,
      mobile: data.mobile,
      password: passwordHash,
      role: isAdminBootstrap ? 'admin' : 'user',
      status: 'Pending Verification',
      isVerified: false,
      recruitmentType: data.recruitmentType,
      medicalCategory: data.medicalCategory,
      appointedAgainstCategory: data.appointedAgainstCategory || data.category,
      educationalQualifications: data.educationalQualifications || [],
      isPwBD: data.isPwBD,
      spouseGround: data.spouseGround,
      hasQuarters: data.hasQuarters,
      initialAppointment: {
        gradePay: data.initialGradePay || data.gradePay,
        post: data.initialPost || data.post,
        department: normalizedDept,
      },
      lastLoginAt: new Date(),
    });

    const transferRequest = await TransferRequest.create({
      userId: user._id,
      zone: data.zone,
      division: data.division,
      station: data.station.toUpperCase(),
      department: normalizedDept,
      post: data.post,
      gradePay: data.gradePay,
      category: data.category,
      wantedZones: data.wantedZones,
      wantedDivisions: data.wantedDivisions || [],
      wantedStations: (data.wantedStations || []).map((s) => s.toUpperCase()),
      probationCompleted: data.probationCompleted,
      currentStatus: { isPromoted: data.isPromoted },
      isActive: true,
    });

    await Notification.create({
      userId: user._id,
      type: 'system',
      title: 'Welcome to RailMatch Pro!',
      message: `Your transfer request (${data.zone} → ${data.wantedZones.join(', ')}) is live. Update your qualifications anytime for more accurate IREM matching.`,
    }).catch(() => {});

    await AuditLog.create({
      actorId: user._id,
      actorHrmsId: user.hrmsId,
      action: 'USER_REGISTERED',
      meta: { zone: data.zone, department: normalizedDept, gradePay: data.gradePay },
    }).catch(() => {});

    cache.invalidate('stats:');
    cache.invalidate('analytics:');

    const token = signToken({
      hrmsId: user.hrmsId,
      userId: String(user._id),
      role: user.role,
      name: user.name,
    });

    return res.status(201).json({
      user: serializeUserSafe(user, true),
      transferRequest,
      token,
    });
  } catch (err: any) {
    next(err);
  }
};

export const loginUser = async (req: Request, res: Response, next: any) => {
  try {
    const data = loginSchema.parse(req.body);
    const normalizedHrmsId = data.hrmsId.toUpperCase();

    const user = await User.findOne({ hrmsId: normalizedHrmsId }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid HRMS ID or password.' });
    }
    if (user.status === 'Suspended') {
      return res.status(403).json({ message: 'This account has been suspended by administration.' });
    }
    if (!user.password) {
      return res.status(401).json({
        message: 'This profile was imported without a password. Please contact admin to reset access.',
      });
    }

    const isMatch = await bcrypt.compare(data.password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid HRMS ID or password.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const transferRequest = await TransferRequest.findOne({ userId: user._id, isActive: true });

    const token = signToken({
      hrmsId: user.hrmsId,
      userId: String(user._id),
      role: user.role,
      name: user.name,
    });

    return res.json({
      user: serializeUserSafe(user, true),
      transferRequest,
      token,
    });
  } catch (err: any) {
    next(err);
  }
};

export const getCurrentSession = async (req: AuthRequest, res: Response, next: any) => {
  try {
    const user = await User.findById(req.user!.userId);
    if (!user) {
      return res.status(404).json({ message: 'Account not found.' });
    }
    if (user.status === 'Suspended') {
      return res.status(403).json({ message: 'This account has been suspended.' });
    }
    const transferRequest = await TransferRequest.findOne({ userId: user._id, isActive: true });
    return res.json({
      user: serializeUserSafe(user, true),
      transferRequest,
    });
  } catch (err: any) {
    next(err);
  }
};
