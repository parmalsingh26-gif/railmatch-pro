import express, { Response } from 'express';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { Connection } from '../models/Connection';
import { AuditLog } from '../models/AuditLog';
import { authenticateJWT, requireAdmin, type AuthRequest } from '../middlewares/auth';
import { bulkImportSchema } from '../utils/validations';
import { sanitizeCsvCell } from '../middlewares/security';
import { escapeRegex, normalizeDepartment } from '../../data/railwayMasterData';
import { cache } from '../services/cacheService';

const router = express.Router();

// ALL routes in adminRoutes require valid JWT + admin role!
router.use(authenticateJWT, requireAdmin);

// GET /api/admin/dashboard
router.get('/dashboard', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(String(req.query.limit || '15'), 10) || 15));
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 60) : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const userFilter: Record<string, any> = {};
    if (status && ['Pending Verification', 'Verified', 'Suspended', 'Imported'].includes(status)) {
      userFilter.status = status;
    }
    if (search) {
      const safe = new RegExp(escapeRegex(search), 'i');
      userFilter.$or = [{ name: safe }, { hrmsId: safe }];
    }

    const [totalUsers, verifiedUsers, suspendedUsers, totalRequests, activeRequests, activeConnections, users, filteredTotal, auditLogs] =
      await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isVerified: true }),
        User.countDocuments({ status: 'Suspended' }),
        TransferRequest.countDocuments(),
        TransferRequest.countDocuments({ isActive: true }),
        Connection.countDocuments({ status: 'accepted' }),
        User.find(userFilter)
          .select('-password')
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        User.countDocuments(userFilter),
        AuditLog.find().sort({ createdAt: -1 }).limit(15).lean(),
      ]);

    return res.json({
      totalUsers,
      verifiedUsers,
      suspendedUsers,
      totalRequests,
      activeRequests,
      activeMatches: activeConnections,
      recentUsers: users,
      pagination: { page, limit, total: filteredTotal, hasMore: page * limit < filteredTotal },
      auditLogs,
    });
  } catch (err: any) {
    next(err);
  }
});

// PATCH /api/admin/users/:id/status - verify, unverify, suspend, activate
router.patch('/users/:id/status', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const action = String(req.body?.action || '');
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    if (action === 'verify') {
      user.isVerified = true;
      user.status = 'Verified';
    } else if (action === 'unverify') {
      user.isVerified = false;
      user.status = 'Pending Verification';
    } else if (action === 'suspend') {
      if (user.role === 'admin') {
        return res.status(400).json({ message: 'Cannot suspend an administrator account.' });
      }
      user.status = 'Suspended';
      user.isVerified = false;
      await TransferRequest.updateMany({ userId: user._id }, { $set: { isActive: false } });
    } else if (action === 'restore') {
      user.status = user.isVerified ? 'Verified' : 'Pending Verification';
    } else {
      return res.status(400).json({ message: 'Invalid action.' });
    }

    await user.save();
    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: `ADMIN_${action.toUpperCase()}_USER`,
      target: user.hrmsId,
    }).catch(() => {});

    cache.invalidate('stats:');
    cache.invalidate('analytics:');

    return res.json({
      user: { _id: user._id, hrmsId: user.hrmsId, name: user.name, status: user.status, isVerified: user.isVerified },
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/admin/bulk-import - validated bulk import with audit trail
router.post('/bulk-import', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const { requests } = bulkImportSchema.parse(req.body);
    let importedCount = 0;

    for (const reqData of requests) {
      const hrmsId = (reqData.hrmsId || `IMP${Math.random().toString(36).substring(2, 7)}`)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 10);

      let user = await User.findOne({ hrmsId });
      if (!user) {
        user = await User.create({
          hrmsId,
          name: reqData.name,
          mobile: reqData.mobile && /^[6-9]\d{9}$/.test(reqData.mobile) ? reqData.mobile : '9000000000',
          status: 'Imported',
          role: 'user',
          isVerified: false,
        });
      }

      const normDept = normalizeDepartment(reqData.department);
      await TransferRequest.findOneAndUpdate(
        { userId: user._id },
        {
          $set: {
            zone: reqData.zone,
            division: reqData.division,
            station: reqData.station.toUpperCase(),
            department: normDept,
            post: reqData.post,
            gradePay: reqData.gradePay,
            category: reqData.category,
            wantedZones: reqData.wantedZones,
            wantedDivisions: reqData.wantedDivisions,
            wantedStations: reqData.wantedStations,
            isActive: true,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      importedCount++;
    }

    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'BULK_IMPORT',
      meta: { importedCount },
    }).catch(() => {});

    cache.invalidate('stats:');
    cache.invalidate('analytics:');

    return res.json({
      message: `Successfully imported ${importedCount} transfer requests.`,
      importedCount,
    });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/admin/export/csv - admin only, formula-injection sanitized
router.get('/export/csv', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const requests = await TransferRequest.find({ isActive: true })
      .populate('userId', 'name hrmsId mobile status isVerified')
      .sort({ updatedAt: -1 })
      .limit(10_000)
      .lean();

    const headers = [
      'HRMS ID',
      'Name',
      'Mobile',
      'Zone',
      'Division',
      'Station',
      'Department',
      'Post',
      'Grade Pay',
      'Category',
      'Wanted Zones',
      'Status',
    ];

    const rows = requests.map((r: any) => [
      r.userId?.hrmsId || '',
      r.userId?.name || '',
      r.userId?.mobile || '',
      r.zone,
      r.division,
      r.station,
      r.department,
      r.post,
      r.gradePay,
      r.category,
      (r.wantedZones || []).join(' | '),
      r.userId?.status || 'Pending',
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
      .join('\n');

    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'EXPORT_CSV',
      meta: { rowCount: rows.length },
    }).catch(() => {});

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="railmatch_export.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(csv);
  } catch (err: any) {
    next(err);
  }
});

export default router;
