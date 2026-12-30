import crypto from 'node:crypto';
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
import { runAutoMatchForUser, triggerMatchingAlertsForListing } from '../services/alertService';

const BCRYPT_ROUNDS = 10;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const h1 = crypto.createHash('sha256').update(String(provided)).digest();
  const h2 = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(h1, h2);
}

/**
 * Ensures the .env-configured primary Admin account exists and stays in sync
 * with ENV.ADMIN_HRMS_ID / ENV.ADMIN_PASSWORD (zero manual signup required).
 */
export async function ensureEnvAdminUser() {
  if (!ENV.ADMIN_HRMS_ID || ENV.ADMIN_PASSWORD.length < 6) {
    return null;
  }
  try {
    const adminId = ENV.ADMIN_HRMS_ID.toUpperCase();
    let adminUser = await User.findOne({ hrmsId: adminId }).select('+password');
    const passwordHash = await bcrypt.hash(ENV.ADMIN_PASSWORD, BCRYPT_ROUNDS);

    if (!adminUser) {
      adminUser = await User.create({
        hrmsId: adminId,
        name: ENV.ADMIN_NAME || 'Portal Administrator',
        mobile: '9999999999',
        password: passwordHash,
        role: 'admin',
        status: 'Verified',
        isVerified: true,
        failedLoginAttempts: 0,
        lockUntil: null,
      });
      console.log(`🛡️  Admin account synced from .env (${adminId}) — ready for direct sign-in.`);
    } else {
      let dirty = false;
      if (adminUser.role !== 'admin') {
        adminUser.role = 'admin';
        dirty = true;
      }
      if (adminUser.status === 'Suspended') {
        adminUser.status = 'Verified';
        dirty = true;
      }
      if (!adminUser.isVerified) {
        adminUser.isVerified = true;
        dirty = true;
      }
      if (!adminUser.password || !(await bcrypt.compare(ENV.ADMIN_PASSWORD, adminUser.password))) {
        adminUser.password = passwordHash;
        dirty = true;
      }
      if (dirty) {
        await adminUser.save();
        console.log(`🛡️  Admin account updated from .env (${adminId}).`);
      }
    }
    return adminUser;
  } catch (err: any) {
    console.warn('[AdminEnvSync] Skipped:', err?.message || err);
    return null;
  }
}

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

    // Prevent public registration from claiming the reserved .env Admin ID
    if (
      (ENV.ADMIN_HRMS_ID && normalizedHrmsId === ENV.ADMIN_HRMS_ID) ||
      (ENV.ADMIN_PASSWORD.length >= 6 && ENV.ADMIN_HRMS_IDS.includes(normalizedHrmsId))
    ) {
      return res.status(403).json({
        message: 'This HRMS ID is reserved for portal administration. Sign in directly using administrator credentials.',
      });
    }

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
      title: 'Welcome to IRMutual!',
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
    cache.invalidate('matches:');
    cache.invalidate('smart:');

    triggerMatchingAlertsForListing({
      listingId: `hrms-${transferRequest._id}`,
      userId: String(user._id),
      senderName: user.name,
      zone: data.zone,
      division: data.division,
      wantedZones: data.wantedZones,
      wantedDivisions: data.wantedDivisions || [],
      department: normalizedDept,
      post: data.post,
      gradePay: data.gradePay,
      category: data.category,
    }).catch(() => {});

    // Immediately scan directory + 3-way/4-way chains for this newly registered employee
    runAutoMatchForUser(String(user._id), user.hrmsId).catch(() => {});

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
    const isEnvAdminMatch =
      Boolean(ENV.ADMIN_HRMS_ID) &&
      ENV.ADMIN_PASSWORD.length >= 6 &&
      normalizedHrmsId === ENV.ADMIN_HRMS_ID;

    let user = await User.findOne({ hrmsId: normalizedHrmsId }).select('+password');

    // Zero-signup direct Admin login from .env credentials
    if (!user && isEnvAdminMatch) {
      user = await ensureEnvAdminUser();
    }

    if (!user) {
      return res.status(401).json({ message: 'Invalid HRMS ID or password.' });
    }
    if (user.status === 'Suspended' && !isEnvAdminMatch) {
      return res.status(403).json({ message: 'This account has been suspended by administration.' });
    }
    if (user.lockUntil && new Date(user.lockUntil).getTime() > Date.now()) {
      const minsLeft = Math.max(1, Math.ceil((new Date(user.lockUntil).getTime() - Date.now()) / 60_000));
      return res.status(423).json({
        message: `Account temporarily locked due to multiple failed attempts. Try again in ${minsLeft} minute(s).`,
        lockedUntil: user.lockUntil,
      });
    }
    if (!user.password && !isEnvAdminMatch) {
      return res.status(401).json({
        message: 'This profile was imported without a password. Please contact admin to reset access.',
      });
    }

    const recordFailedAttempt = async (reason: string) => {
      user!.failedLoginAttempts = (user!.failedLoginAttempts || 0) + 1;
      if (user!.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        user!.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        await AuditLog.create({
          actorId: user!._id,
          actorHrmsId: user!.hrmsId,
          action: user!.role === 'admin' ? 'ADMIN_LOGIN_LOCKED' : 'USER_LOGIN_LOCKED',
          meta: { reason, ip: req.ip, userAgent: req.headers['user-agent'] },
        }).catch(() => {});
      } else if (user!.role === 'admin') {
        await AuditLog.create({
          actorId: user!._id,
          actorHrmsId: user!.hrmsId,
          action: reason,
          meta: { attempts: user!.failedLoginAttempts, ip: req.ip, userAgent: req.headers['user-agent'] },
        }).catch(() => {});
      }
      await user!.save();
    };

    const isMatch = isEnvAdminMatch
      ? timingSafeSecretMatch(data.password, ENV.ADMIN_PASSWORD)
      : await bcrypt.compare(data.password, user.password!);

    if (!isMatch) {
      await recordFailedAttempt('ADMIN_LOGIN_FAILED_PASSWORD');
      return res.status(401).json({ message: 'Invalid HRMS ID or password.' });
    }

    // Keep env admin role/status/hash synchronized seamlessly
    if (isEnvAdminMatch) {
      user.role = 'admin';
      user.isVerified = true;
      user.status = 'Verified';
    }

    // 2-Factor Admin Security PIN verification (when configured in .env)
    if (user.role === 'admin' && ENV.ADMIN_SECURITY_PIN.length >= 4) {
      if (!data.adminPin) {
        return res.json({
          requireAdminPin: true,
          message: 'Admin account verified. Enter your Admin Security PIN to complete sign-in.',
        });
      }
      if (!timingSafeSecretMatch(data.adminPin, ENV.ADMIN_SECURITY_PIN)) {
        await recordFailedAttempt('ADMIN_PIN_FAILED');
        return res.status(401).json({ message: 'Invalid Admin Security PIN.' });
      }
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = new Date();
    await user.save();

    if (user.role === 'admin') {
      await AuditLog.create({
        actorId: user._id,
        actorHrmsId: user.hrmsId,
        action: 'ADMIN_LOGIN_SUCCESS',
        meta: { ip: req.ip, userAgent: req.headers['user-agent'], pinUsed: ENV.ADMIN_SECURITY_PIN.length >= 4 },
      }).catch(() => {});
    }

    const transferRequest = await TransferRequest.findOne({ userId: user._id, isActive: true });

    const token = signToken(
      {
        hrmsId: user.hrmsId,
        userId: String(user._id),
        role: user.role,
        name: user.name,
      },
      user.role === 'admin' ? ENV.ADMIN_JWT_EXPIRES_IN : ENV.JWT_EXPIRES_IN
    );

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
    const transferRequest = await TransferRequest.findOne({ userId: user._id }).sort({ updatedAt: -1 });
    return res.json({
      user: serializeUserSafe(user, true),
      transferRequest,
    });
  } catch (err: any) {
    next(err);
  }
};

export const changePassword = async (req: AuthRequest, res: Response, next: any) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!currentPassword || newPassword.length < 8) {
      return res.status(400).json({ message: 'Current password and a new password (min 8 chars) are required.' });
    }
    if (ENV.ADMIN_HRMS_ID && req.user!.hrmsId.toUpperCase() === ENV.ADMIN_HRMS_ID.toUpperCase()) {
      return res.status(400).json({ message: 'Primary admin password is managed securely in server environment (.env).' });
    }

    const user = await User.findById(req.user!.userId).select('+password');
    if (!user || !user.password) {
      return res.status(404).json({ message: 'Account not found.' });
    }
    const ok = await bcrypt.compare(currentPassword, user.password);
    if (!ok) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    await Notification.create({
      userId: user._id,
      type: 'system',
      title: 'Password Updated',
      message: 'Your account password was changed successfully.',
    }).catch(() => {});

    return res.json({ message: 'Password updated successfully.' });
  } catch (err: any) {
    next(err);
  }
};

export const forgotPasswordReset = async (req: Request, res: Response, next: any) => {
  try {
    const hrmsId = String(req.body?.hrmsId || '').trim().toUpperCase();
    const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
    const currentZone = String(req.body?.currentZone || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!hrmsId || mobile.length !== 10 || !currentZone || newPassword.length < 8) {
      return res.status(400).json({
        message: 'Provide your HRMS ID, 10-digit registered mobile, current zone, and a new password (min 8 chars).',
      });
    }

    if (
      (ENV.ADMIN_HRMS_ID && hrmsId === ENV.ADMIN_HRMS_ID.toUpperCase()) ||
      ENV.ADMIN_HRMS_IDS.includes(hrmsId)
    ) {
      return res.status(403).json({
        message: 'Administrator passwords cannot be reset via self-recovery.',
      });
    }

    const user = await User.findOne({ hrmsId }).select('+password');
    if (!user || user.role === 'admin' || user.status === 'Suspended') {
      return res.status(400).json({ message: 'Details did not match our records.' });
    }

    const storedMobile = String(user.mobile || '').replace(/\D/g, '').slice(-10);
    const tr = await TransferRequest.findOne({ userId: user._id }).sort({ updatedAt: -1 }).lean();
    const zoneMatches = Boolean(tr?.zone && tr.zone.toLowerCase() === currentZone.toLowerCase());

    if (!storedMobile || storedMobile !== mobile || !zoneMatches) {
      return res.status(400).json({ message: 'Details did not match our records.' });
    }

    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    await AuditLog.create({
      actorId: user._id,
      actorHrmsId: user.hrmsId,
      action: 'USER_PASSWORD_SELF_RESET',
      meta: { ip: req.ip },
    }).catch(() => {});

    await Notification.create({
      userId: user._id,
      type: 'system',
      title: 'Password Reset Successful',
      message: 'Your password was reset after verifying your registered mobile and zone.',
    }).catch(() => {});

    return res.json({ message: 'Password reset successfully! You can now sign in with your new password.' });
  } catch (err: any) {
    next(err);
  }
};
