import { Response } from 'express';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { updateProfileSchema } from '../utils/validations';
import type { AuthRequest } from '../middlewares/auth';
import { serializeUserSafe } from './authController';
import { normalizeDepartment } from '../../data/railwayMasterData';
import { cache } from '../services/cacheService';

export const getUserProfile = async (req: AuthRequest, res: Response, next: any) => {
  try {
    const hrmsId = String(req.params.hrmsId || '').toUpperCase();
    const user = await User.findOne({ hrmsId });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isOwnerOrAdmin =
      req.user?.role === 'admin' || req.user?.hrmsId.toUpperCase() === hrmsId;

    const transferRequest = await TransferRequest.findOne({ userId: user._id, isActive: true });
    return res.json({
      user: serializeUserSafe(user, isOwnerOrAdmin),
      transferRequest,
    });
  } catch (err: any) {
    next(err);
  }
};

export const updateUserProfile = async (req: AuthRequest, res: Response, next: any) => {
  try {
    const hrmsId = String(req.params.hrmsId || '').toUpperCase();
    const data = updateProfileSchema.parse(req.body);

    const existingUser = await User.findOne({ hrmsId });
    if (!existingUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Explicitly whitelist user fields — never allow role/isVerified/status escalation
    const userUpdate: Record<string, any> = {};
    if (data.name !== undefined) userUpdate.name = data.name;
    if (data.mobile !== undefined) userUpdate.mobile = data.mobile;
    if (data.recruitmentType !== undefined) userUpdate.recruitmentType = data.recruitmentType;
    if (data.medicalCategory !== undefined) userUpdate.medicalCategory = data.medicalCategory;
    if (data.appointedAgainstCategory !== undefined) userUpdate.appointedAgainstCategory = data.appointedAgainstCategory;
    if (data.educationalQualifications !== undefined) userUpdate.educationalQualifications = data.educationalQualifications;
    if (data.isPwBD !== undefined) userUpdate.isPwBD = data.isPwBD;
    if (data.spouseGround !== undefined) userUpdate.spouseGround = data.spouseGround;
    if (data.hasQuarters !== undefined) userUpdate.hasQuarters = data.hasQuarters;
    if (data.hasPendingVigilanceOrDAR !== undefined) userUpdate.hasPendingVigilanceOrDAR = data.hasPendingVigilanceOrDAR;
    if (data.initialGradePay !== undefined) userUpdate['initialAppointment.gradePay'] = data.initialGradePay;
    if (data.initialPost !== undefined) userUpdate['initialAppointment.post'] = data.initialPost;
    if (data.department !== undefined) userUpdate['initialAppointment.department'] = normalizeDepartment(data.department);

    const user = await User.findByIdAndUpdate(
      existingUser._id,
      { $set: userUpdate },
      { new: true, runValidators: true }
    );

    const trUpdate: Record<string, any> = {};
    if (data.zone !== undefined) trUpdate.zone = data.zone;
    if (data.division !== undefined) trUpdate.division = data.division;
    if (data.station !== undefined) trUpdate.station = data.station.toUpperCase();
    if (data.department !== undefined) trUpdate.department = normalizeDepartment(data.department);
    if (data.post !== undefined) trUpdate.post = data.post;
    if (data.gradePay !== undefined) trUpdate.gradePay = data.gradePay;
    if (data.category !== undefined) trUpdate.category = data.category;
    if (data.wantedZones !== undefined) trUpdate.wantedZones = data.wantedZones;
    if (data.wantedDivisions !== undefined) trUpdate.wantedDivisions = data.wantedDivisions;
    if (data.wantedStations !== undefined) trUpdate.wantedStations = data.wantedStations.map((s) => s.toUpperCase());
    if (data.probationCompleted !== undefined) trUpdate.probationCompleted = data.probationCompleted;
    if (data.isPromoted !== undefined) trUpdate['currentStatus.isPromoted'] = data.isPromoted;
    if (data.isActive !== undefined) trUpdate.isActive = data.isActive;

    const transferRequest = await TransferRequest.findOneAndUpdate(
      { userId: existingUser._id },
      { $set: { ...trUpdate, userId: existingUser._id } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    cache.invalidate('stats:');
    cache.invalidate('analytics:');
    cache.invalidate('matches:');

    return res.json({
      user: serializeUserSafe(user, true),
      transferRequest,
    });
  } catch (err: any) {
    next(err);
  }
};
