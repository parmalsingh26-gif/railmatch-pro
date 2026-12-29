import express, { Response } from 'express';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { CommunityPost } from '../models/CommunityPost';
import { Connection } from '../models/Connection';
import { AuditLog } from '../models/AuditLog';
import { SiteConfig, getSiteConfig } from '../models/SiteConfig';
import { authenticateJWT, requireAdmin, type AuthRequest } from '../middlewares/auth';
import { bulkImportSchema } from '../utils/validations';
import { sanitizeCsvCell } from '../middlewares/security';
import { escapeRegex, normalizeDepartment, sanitizeEmployeeDisplayName } from '../../data/railwayMasterData';
import { computeContentHash, computeDedupKey } from '../services/chatParserService';
import { cache } from '../services/cacheService';
import { ENV } from '../config/env';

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

    const [totalUsers, verifiedUsers, suspendedUsers, totalRequests, activeRequests, activeConnections, communityPostsCount, users, filteredTotal, auditLogs] =
      await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isVerified: true }),
        User.countDocuments({ status: 'Suspended' }),
        TransferRequest.countDocuments(),
        TransferRequest.countDocuments({ isActive: true }),
        Connection.countDocuments({ status: 'accepted' }),
        CommunityPost.countDocuments({ isActive: true }),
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
      communityPostsCount,
      recentUsers: users,
      pagination: { page, limit, total: filteredTotal, hasMore: page * limit < filteredTotal },
      auditLogs,
      securityStatus: {
        adminPinEnabled: ENV.ADMIN_SECURITY_PIN.length >= 4,
        envAdminConfigured: Boolean(ENV.ADMIN_HRMS_ID && ENV.ADMIN_PASSWORD.length >= 6),
        envAdminId: ENV.ADMIN_HRMS_ID || null,
        dbRoleCheckEnabled: true,
        bruteForceLockoutEnabled: true,
        adminSessionTtl: ENV.ADMIN_JWT_EXPIRES_IN,
      },
      cacheStats: cache.stats(),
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

// POST /api/admin/bulk-import - validated fast bulkWrite import (defaults to CommunityPost, never polluting User table)
router.post('/bulk-import', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const { requests } = bulkImportSchema.parse(req.body);
    const target = req.body?.target === 'users' ? 'users' : 'community';

    if (target === 'community') {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      const ops = requests.map((reqData) => {
        const normDept = normalizeDepartment(reqData.department);
        const validMobile = reqData.mobile && /^[6-9]\d{9}$/.test(reqData.mobile) ? reqData.mobile : undefined;
        const rawMessage = `${reqData.name} | ${reqData.zone} (${reqData.division}) -> ${(reqData.wantedZones || []).join(', ')} | ${normDept} ${reqData.post} GP ${reqData.gradePay}`;
        const contentHash = computeContentHash({
          contactMobile: validMobile,
          senderName: reqData.name,
          zone: reqData.zone,
          department: normDept,
          gradePay: reqData.gradePay,
          wantedZones: reqData.wantedZones || [],
          rawMessage,
        });
        return {
          updateOne: {
            filter: { contentHash },
            update: {
              $setOnInsert: {
                contentHash,
                source: 'whatsapp' as const,
                sourceGroup: 'Admin Bulk Import',
                senderName: reqData.name,
                contactMobile: validMobile,
                hrmsId: reqData.hrmsId ? reqData.hrmsId.toUpperCase().slice(0, 12) : undefined,
                zone: reqData.zone,
                division: reqData.division || 'Unspecified',
                station: (reqData.station || 'Unspecified').toUpperCase(),
                department: normDept,
                post: reqData.post || 'Unspecified',
                gradePay: reqData.gradePay,
                category: reqData.category || 'UR',
                wantedZones: reqData.wantedZones || [],
                wantedDivisions: reqData.wantedDivisions || [],
                wantedStations: reqData.wantedStations || [],
                rawMessage,
                confidence: 80,
                postedAt: now,
                importedBy: new mongoose.Types.ObjectId(req.user!.userId),
                isActive: true,
                reportCount: 0,
                reportedBy: [],
                expiresAt,
              },
            },
            upsert: true,
          },
        };
      });

      const bulkRes = await CommunityPost.bulkWrite(ops, { ordered: false });
      const importedCount = bulkRes.upsertedCount || 0;

      await AuditLog.create({
        actorId: req.user!.userId,
        actorHrmsId: req.user!.hrmsId,
        action: 'BULK_IMPORT_COMMUNITY',
        meta: { total: requests.length, importedCount },
      }).catch(() => {});

      cache.invalidate('stats:');
      cache.invalidate('analytics:');
      cache.invalidate('community:');

      return res.json({
        message: `Successfully imported ${importedCount} new community transfer post(s).`,
        importedCount,
      });
    }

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
    res.setHeader('Content-Disposition', 'attachment; filename="irmutual_export.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(csv);
  } catch (err: any) {
    next(err);
  }
});

// GET /api/admin/community-posts - Admin-only pool listing manager (shows raw source provenance)
router.get('/community-posts', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.max(1, Math.min(50, parseInt(String(req.query.limit || '20'), 10) || 20));
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const reportedOnly = req.query.reportedOnly === 'true';
    const filter: Record<string, any> = {};
    if (reportedOnly) {
      filter.reportCount = { $gt: 0 };
    }
    if (q) {
      const safe = new RegExp(escapeRegex(q), 'i');
      filter.$or = [
        { senderName: safe },
        { zone: safe },
        { division: safe },
        { post: safe },
        { sourceGroup: safe },
      ];
    }
    const [items, total] = await Promise.all([
      CommunityPost.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      CommunityPost.countDocuments(filter),
    ]);
    return res.json({ items, total, page, limit, hasMore: page * limit < total });
  } catch (err: any) {
    next(err);
  }
});

// DELETE /api/admin/community-posts/:id - Admin delete listing from pool
router.delete('/community-posts/:id', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const deleted = await CommunityPost.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Listing not found.' });
    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'ADMIN_DELETE_POOL_POST',
      target: String(req.params.id),
    }).catch(() => {});
    cache.invalidate('stats:');
    cache.invalidate('community:');
    return res.json({ success: true });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/admin/sanitize-pool-names - One-click scrub of channel/group names inside CommunityPost
router.post('/sanitize-pool-names', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const docs = await CommunityPost.find({}, { _id: 1, senderName: 1, post: 1, division: 1 }).lean();
    const ops: any[] = [];
    for (const doc of docs as any[]) {
      const cleaned = sanitizeEmployeeDisplayName(doc.senderName, doc.post, doc.division);
      if (cleaned !== doc.senderName) {
        ops.push({
          updateOne: {
            filter: { _id: doc._id },
            update: { $set: { senderName: cleaned } },
          },
        });
      }
    }
    let updatedCount = 0;
    if (ops.length > 0) {
      const bulkRes = await CommunityPost.bulkWrite(ops, { ordered: false });
      updatedCount = bulkRes.modifiedCount || ops.length;
    }
    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'ADMIN_SANITIZE_POOL_NAMES',
      meta: { scanned: docs.length, updatedCount },
    }).catch(() => {});
    cache.invalidate('community:');
    cache.invalidate('smart:');
    cache.invalidate('matches:');
    return res.json({
      message: `Cleaned ${updatedCount} listing name(s) out of ${docs.length} scanned.`,
      scanned: docs.length,
      updatedCount,
    });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/admin/config - Read live SiteConfig
router.get('/config', async (_req: AuthRequest, res: Response, next: any) => {
  try {
    const cfg = await getSiteConfig();
    return res.json(cfg);
  } catch (err: any) {
    next(err);
  }
});

// PUT /api/admin/config - Save live SiteConfig (no-code portal control)
router.put('/config', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const body = req.body || {};
    const update: Record<string, any> = {};

    if (typeof body.siteName === 'string' && body.siteName.trim()) {
      update.siteName = body.siteName.trim().slice(0, 60);
    }
    if (typeof body.siteTagline === 'string') {
      update.siteTagline = body.siteTagline.trim().slice(0, 140);
    }
    if (body.announcement && typeof body.announcement === 'object') {
      const tone = ['info', 'success', 'warning'].includes(body.announcement.tone)
        ? body.announcement.tone
        : 'info';
      update.announcement = {
        enabled: Boolean(body.announcement.enabled),
        text: String(body.announcement.text || '').trim().slice(0, 280),
        tone,
      };
    }
    if (typeof body.maintenanceMode === 'boolean') update.maintenanceMode = body.maintenanceMode;
    if (typeof body.maskGuestContacts === 'boolean') update.maskGuestContacts = body.maskGuestContacts;
    if (typeof body.defaultIncludeNearby === 'boolean') update.defaultIncludeNearby = body.defaultIncludeNearby;
    if (typeof body.includePoolInChains === 'boolean') update.includePoolInChains = body.includePoolInChains;
    if (typeof body.listingExpiryDays === 'number' && Number.isFinite(body.listingExpiryDays)) {
      update.listingExpiryDays = Math.max(15, Math.min(3650, Math.round(body.listingExpiryDays)));
    }
    if (typeof body.googleSiteVerification === 'string') {
      update.googleSiteVerification = body.googleSiteVerification.trim().slice(0, 140);
    }
    if (Array.isArray(body.quickSuggestions)) {
      update.quickSuggestions = body.quickSuggestions
        .map((s: any) => String(s || '').trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 12);
    }
    if (Array.isArray(body.featuredCorridors)) {
      update.featuredCorridors = body.featuredCorridors
        .filter((c: any) => c && typeof c.label === 'string' && typeof c.query === 'string' && c.label.trim() && c.query.trim())
        .map((c: any) => ({
          label: String(c.label).trim().slice(0, 40),
          query: String(c.query).trim().slice(0, 80),
          tag: String(c.tag || '').trim().slice(0, 24),
        }))
        .slice(0, 20);
    }

    await SiteConfig.findOneAndUpdate(
      { key: 'main' },
      { $set: update },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    cache.invalidate('config:');
    cache.invalidate('smart:');
    cache.invalidate('matches:');

    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'ADMIN_UPDATE_SITE_CONFIG',
      meta: { updatedKeys: Object.keys(update) },
    }).catch(() => {});

    const fresh = await getSiteConfig();
    return res.json({ message: 'Portal settings published live!', config: fresh });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/admin/import-checkpoints - Per-group last message timestamp & total count
router.get('/import-checkpoints', async (_req: AuthRequest, res: Response, next: any) => {
  try {
    const checkpoints = await CommunityPost.aggregate([
      {
        $group: {
          _id: '$sourceGroup',
          source: { $first: '$source' },
          count: { $sum: 1 },
          lastPostedAt: { $max: '$postedAt' },
          lastImportedAt: { $max: '$createdAt' },
        },
      },
      { $sort: { lastImportedAt: -1 } },
      { $limit: 25 },
      {
        $project: {
          _id: 0,
          sourceGroup: '$_id',
          source: 1,
          count: 1,
          lastPostedAt: 1,
          lastImportedAt: 1,
        },
      },
    ]);
    return res.json({ checkpoints });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/admin/deduplicate-pool - Backfill dedupKeys & remove semantic duplicates in CommunityPost
router.post('/deduplicate-pool', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const docs = await CommunityPost.find(
      {},
      {
        _id: 1,
        dedupKey: 1,
        hrmsId: 1,
        contactMobile: 1,
        senderName: 1,
        zone: 1,
        division: 1,
        department: 1,
        gradePay: 1,
        wantedZones: 1,
        wantedDivisions: 1,
        confidence: 1,
        postedAt: 1,
      }
    ).lean();

    const groups = new Map<string, any[]>();
    const backfillOps: any[] = [];

    for (const d of docs as any[]) {
      const key =
        d.dedupKey && d.dedupKey.length >= 12
          ? d.dedupKey
          : computeDedupKey({
              hrmsId: d.hrmsId,
              contactMobile: d.contactMobile,
              senderName: d.senderName,
              zone: d.zone,
              division: d.division,
              department: d.department,
              gradePay: d.gradePay,
              wantedZones: d.wantedZones || [],
              wantedDivisions: d.wantedDivisions || [],
            });
      if (!d.dedupKey) {
        backfillOps.push({
          updateOne: {
            filter: { _id: d._id },
            update: { $set: { dedupKey: key } },
          },
        });
      }
      let arr = groups.get(key);
      if (!arr) {
        arr = [];
        groups.set(key, arr);
      }
      arr.push(d);
    }

    if (backfillOps.length > 0) {
      await CommunityPost.bulkWrite(backfillOps, { ordered: false });
    }

    const idsToDelete: any[] = [];
    for (const arr of groups.values()) {
      if (arr.length <= 1) continue;
      // Keep the highest-confidence, newest post
      arr.sort((a, b) => {
        const confDiff = (b.confidence || 0) - (a.confidence || 0);
        if (confDiff !== 0) return confDiff;
        return new Date(b.postedAt || 0).getTime() - new Date(a.postedAt || 0).getTime();
      });
      for (let i = 1; i < arr.length; i++) {
        idsToDelete.push(arr[i]._id);
      }
    }

    if (idsToDelete.length > 0) {
      await CommunityPost.deleteMany({ _id: { $in: idsToDelete } });
    }

    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'ADMIN_DEDUPLICATE_POOL',
      meta: { scanned: docs.length, backfilledKeys: backfillOps.length, duplicatesRemoved: idsToDelete.length },
    }).catch(() => {});

    cache.invalidate('stats:');
    cache.invalidate('community:');
    cache.invalidate('smart:');
    cache.invalidate('matches:');
    cache.invalidate('analytics:');

    return res.json({
      message: `Scanned ${docs.length} listings. Removed ${idsToDelete.length} duplicate(s) and updated ${backfillOps.length} fingerprint(s).`,
      scanned: docs.length,
      backfilledKeys: backfillOps.length,
      duplicatesRemoved: idsToDelete.length,
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/admin/community-posts - Manual Add Listing from Admin Panel
router.post('/community-posts', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const b = req.body || {};
    const zone = String(b.zone || '').trim();
    const department = normalizeDepartment(String(b.department || 'Operating (Traffic)'));
    const gradePay = String(b.gradePay || '1800').trim();
    const wantedZones = Array.isArray(b.wantedZones)
      ? b.wantedZones.map((z: any) => String(z).trim()).filter(Boolean)
      : String(b.wantedZones || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!zone) return res.status(400).json({ message: 'Current Zone is required.' });

    const division = String(b.division || 'Unspecified').trim();
    const station = String(b.station || 'Unspecified').trim().toUpperCase();
    const post = String(b.post || 'Unspecified').trim();
    const category = ['UR', 'OBC', 'SC', 'ST', 'EWS'].includes(b.category) ? b.category : 'UR';
    const senderName = String(b.senderName || `${post} • ${division}`).trim().slice(0, 80);
    const cleanMob = String(b.contactMobile || '').replace(/\D/g, '').slice(-10);
    const validMobile = /^[6-9]\d{9}$/.test(cleanMob) ? cleanMob : undefined;
    const wantedDivisions = Array.isArray(b.wantedDivisions)
      ? b.wantedDivisions.map((d: any) => String(d).trim()).filter(Boolean)
      : String(b.wantedDivisions || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const rawMessage = `${senderName} | ${zone} (${division}) -> ${wantedZones.join(', ')} | ${department} ${post} GP ${gradePay}`.slice(0, 2000);

    const contentHash = computeContentHash({
      contactMobile: validMobile,
      senderName,
      zone,
      department,
      gradePay,
      wantedZones,
      rawMessage,
    });
    const dedupKey = computeDedupKey({
      contactMobile: validMobile,
      senderName,
      zone,
      division,
      department,
      gradePay,
      wantedZones,
      wantedDivisions,
    });

    const siteCfg = await getSiteConfig();
    const expiresAt = new Date(Date.now() + (siteCfg.listingExpiryDays || 1825) * 24 * 60 * 60 * 1000);

    const created = await CommunityPost.create({
      contentHash,
      dedupKey,
      source: 'manual',
      sourceGroup: 'Admin Direct Entry',
      senderName,
      contactMobile: validMobile,
      zone,
      division,
      station,
      department,
      post,
      gradePay,
      category,
      wantedZones,
      wantedDivisions,
      wantedStations: [],
      rawMessage,
      confidence: 100,
      postedAt: new Date(),
      importedBy: new mongoose.Types.ObjectId(req.user!.userId),
      isActive: true,
      reportCount: 0,
      reportedBy: [],
      expiresAt,
    });

    cache.invalidate('stats:');
    cache.invalidate('community:');
    cache.invalidate('smart:');
    cache.invalidate('matches:');

    return res.status(201).json({ item: created, message: 'Listing added successfully.' });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'An identical listing already exists in the directory.' });
    }
    next(err);
  }
});

// PATCH /api/admin/community-posts/:id - Inline Edit any listing in CommunityPost
router.patch('/community-posts/:id', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const doc = await CommunityPost.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Listing not found.' });

    const b = req.body || {};
    if (typeof b.senderName === 'string' && b.senderName.trim()) doc.senderName = b.senderName.trim().slice(0, 80);
    if (typeof b.zone === 'string' && b.zone.trim()) doc.zone = b.zone.trim();
    if (typeof b.division === 'string') doc.division = b.division.trim() || 'Unspecified';
    if (typeof b.station === 'string') doc.station = (b.station.trim() || 'Unspecified').toUpperCase();
    if (typeof b.department === 'string' && b.department.trim()) doc.department = normalizeDepartment(b.department);
    if (typeof b.post === 'string') doc.post = b.post.trim() || 'Unspecified';
    if (typeof b.gradePay === 'string' && b.gradePay.trim()) doc.gradePay = b.gradePay.trim();
    if (b.category && ['UR', 'OBC', 'SC', 'ST', 'EWS'].includes(b.category)) doc.category = b.category;
    if (typeof b.isActive === 'boolean') doc.isActive = b.isActive;
    if (b.contactMobile !== undefined) {
      const cleanMob = String(b.contactMobile || '').replace(/\D/g, '').slice(-10);
      doc.contactMobile = /^[6-9]\d{9}$/.test(cleanMob) ? cleanMob : undefined;
    }
    if (b.wantedZones !== undefined) {
      doc.wantedZones = Array.isArray(b.wantedZones)
        ? b.wantedZones.map((z: any) => String(z).trim()).filter(Boolean)
        : String(b.wantedZones || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    }
    if (b.wantedDivisions !== undefined) {
      doc.wantedDivisions = Array.isArray(b.wantedDivisions)
        ? b.wantedDivisions.map((d: any) => String(d).trim()).filter(Boolean)
        : String(b.wantedDivisions || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    }

    doc.dedupKey = computeDedupKey({
      hrmsId: doc.hrmsId,
      contactMobile: doc.contactMobile,
      senderName: doc.senderName,
      zone: doc.zone,
      division: doc.division,
      department: doc.department,
      gradePay: doc.gradePay,
      wantedZones: doc.wantedZones,
      wantedDivisions: doc.wantedDivisions,
    });

    await doc.save();

    cache.invalidate('stats:');
    cache.invalidate('community:');
    cache.invalidate('smart:');
    cache.invalidate('matches:');

    return res.json({ item: doc, message: 'Listing updated.' });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/admin/users/:id/unlock - Unlock a brute-force locked account
router.post('/users/:id/unlock', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { failedLoginAttempts: 0, lockUntil: null } },
      { new: true }
    ).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found.' });

    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'ADMIN_UNLOCK_USER',
      target: user.hrmsId,
    }).catch(() => {});

    return res.json({ user, message: `Account ${user.hrmsId} unlocked.` });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/admin/users/:id/reset-password - Admin assisted temporary password reset for non-admin users
router.post('/users/:id/reset-password', async (req: AuthRequest, res: Response, next: any) => {
  try {
    const newPassword = String(req.body?.newPassword || '').trim();
    if (newPassword.length < 8) {
      return res.status(400).json({ message: 'Temporary password must be at least 8 characters.' });
    }
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found.' });
    if (target.role === 'admin') {
      return res.status(403).json({ message: 'Admin passwords cannot be reset from this panel.' });
    }
    const bcryptMod = await import('bcryptjs');
    target.password = await bcryptMod.default.hash(newPassword, 10);
    target.failedLoginAttempts = 0;
    target.lockUntil = null;
    await target.save();

    await AuditLog.create({
      actorId: req.user!.userId,
      actorHrmsId: req.user!.hrmsId,
      action: 'ADMIN_RESET_USER_PASSWORD',
      target: target.hrmsId,
    }).catch(() => {});

    return res.json({ message: `Temporary password set for ${target.hrmsId}.` });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/admin/cache/clear - Clear server LRU cache on demand
router.post('/cache/clear', async (req: AuthRequest, res: Response) => {
  cache.clear();
  await AuditLog.create({
    actorId: req.user!.userId,
    actorHrmsId: req.user!.hrmsId,
    action: 'ADMIN_CLEAR_CACHE',
  }).catch(() => {});
  return res.json({ message: 'Server cache cleared successfully.', cacheStats: cache.stats() });
});

export default router;
