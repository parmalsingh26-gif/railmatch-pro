import express, { Request, Response } from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { Connection } from '../models/Connection';
import { Message } from '../models/Message';
import { User } from '../models/User';
import { TransferRequest } from '../models/TransferRequest';
import { Notification } from '../models/Notification';
import { authenticateJWT, type AuthRequest } from '../middlewares/auth';
import { connectionCreateSchema, connectionRespondSchema, sendMessageSchema } from '../utils/validations';
import { maskPhoneNumber } from '../middlewares/security';
import { realtimeHub } from '../services/realtimeHub';
import { ENV } from '../config/env';

const router = express.Router();

function isParticipant(conn: any, userId: string): boolean {
  return (
    String(conn.requesterId?._id || conn.requesterId) === userId ||
    String(conn.recipientId?._id || conn.recipientId) === userId
  );
}

function redactPhoneInText(text: string, allowPhones: boolean): string {
  if (allowPhones) return text;
  return text.replace(/(?<!\d)[6-9]\d{9}(?!\d)/g, '[Number hidden — share contact]');
}

// =========================================================================
// REAL-TIME SSE STREAM & WEBRTC SIGNALING (registered BEFORE /:id routes!)
// =========================================================================

// POST /api/connections/stream-token — Issues a short-lived 5-min SSE ticket so main JWT never enters URL
router.post('/stream-token', authenticateJWT, (req: AuthRequest, res: Response) => {
  const ticket = jwt.sign(
    { userId: req.user!.userId, hrmsId: req.user!.hrmsId, scope: 'sse' },
    ENV.JWT_SECRET,
    { expiresIn: '5m', algorithm: 'HS256' }
  );
  return res.json({ ticket, expiresIn: 300 });
});

// GET /api/connections/events?ticket=... — Authenticated Server-Sent Events stream for WebRTC signaling & live chat
router.get('/events', (req: Request, res: Response) => {
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';
  if (!ticket) {
    return res.status(401).json({ message: 'Stream ticket required.' });
  }
  let decoded: any;
  try {
    decoded = jwt.verify(ticket, ENV.JWT_SECRET, { algorithms: ['HS256'] });
    if (decoded?.scope !== 'sse' || !decoded?.userId) {
      return res.status(403).json({ message: 'Invalid stream ticket.' });
    }
  } catch {
    return res.status(401).json({ message: 'Stream ticket expired.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const cleanup = realtimeHub.registerClient(String(decoded.userId), res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, userId: decoded.userId })}\n\n`);

  req.on('close', () => {
    cleanup();
  });
});

// POST /api/connections/:id/signal — Relay WebRTC SDP/ICE/typing strictly between accepted participants
const ALLOWED_SIGNAL_TYPES = new Set(['offer', 'answer', 'ice', 'typing', 'peer_ready']);

router.post('/:id/signal', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const myId = req.user!.userId;
    const { type, data } = req.body || {};
    if (typeof type !== 'string' || !ALLOWED_SIGNAL_TYPES.has(type)) {
      return res.status(400).json({ message: 'Invalid signal type.' });
    }
    const serialized = JSON.stringify(data ?? {});
    if (serialized.length > 32_768) {
      return res.status(413).json({ message: 'Signal payload too large.' });
    }

    const conn = await Connection.findById(req.params.id).select('requesterId recipientId status').lean();
    if (!conn) return res.status(404).json({ message: 'Connection not found.' });
    if (!isParticipant(conn, myId)) {
      return res.status(403).json({ message: 'Forbidden: Not a participant in this connection.' });
    }
    if (conn.status !== 'accepted') {
      return res.status(400).json({ message: 'Live signaling requires an accepted connection.' });
    }

    const otherUserId = String(conn.requesterId) === myId ? String(conn.recipientId) : String(conn.requesterId);
    const delivered = realtimeHub.sendToUser(otherUserId, 'webrtc_signal', {
      connectionId: String(conn._id),
      fromUserId: myId,
      type,
      data: data ?? null,
    });

    return res.json({ ok: true, delivered: delivered > 0 });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/connections - list all connections for current user
router.get('/', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const myId = req.user!.userId;
    const connections = await Connection.find({
      $or: [{ requesterId: myId }, { recipientId: myId }],
    })
      .populate('requesterId', 'hrmsId name mobile status isVerified')
      .populate('recipientId', 'hrmsId name mobile status isVerified')
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(100)
      .lean();

    const partnerUserIds = connections.map((c: any) =>
      String(c.requesterId._id) === myId ? c.recipientId._id : c.requesterId._id
    );

    const partnerRequests = await TransferRequest.find({
      userId: { $in: partnerUserIds },
      isActive: true,
    }).lean();
    const trByUserId = new Map(partnerRequests.map((tr: any) => [String(tr.userId), tr]));

    const connIds = connections.map((c: any) => c._id);
    const lastMessages = await Message.aggregate([
      { $match: { connectionId: { $in: connIds } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$connectionId',
          text: { $first: '$text' },
          createdAt: { $first: '$createdAt' },
          unreadCount: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$isRead', false] }, { $ne: ['$senderId', new mongoose.Types.ObjectId(myId)] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);
    const msgMap = new Map(lastMessages.map((m: any) => [String(m._id), m]));

    const items = connections.map((c: any) => {
      const amRequester = String(c.requesterId._id) === myId;
      const partner = amRequester ? c.recipientId : c.requesterId;
      const tr: any = trByUserId.get(String(partner._id));
      const bothSharedContact = Boolean(c.requesterSharedContact && c.recipientSharedContact);
      const lastMsg = msgMap.get(String(c._id));

      return {
        _id: c._id,
        status: c.status,
        matchType: c.matchType,
        matchId: c.matchId,
        direction: amRequester ? 'outgoing' : 'incoming',
        reversionAccepted: c.reversionAccepted,
        iSharedContact: amRequester ? c.requesterSharedContact : c.recipientSharedContact,
        partnerSharedContact: amRequester ? c.recipientSharedContact : c.requesterSharedContact,
        contactUnlocked: bothSharedContact,
        partnerOnline: realtimeHub.isUserOnline(String(partner._id)),
        partner: {
          _id: partner._id,
          hrmsId: partner.hrmsId,
          name: partner.name,
          isVerified: partner.isVerified,
          mobile: bothSharedContact ? partner.mobile : maskPhoneNumber(partner.mobile),
          zone: tr?.zone || 'N/A',
          division: tr?.division || 'N/A',
          station: tr?.station || 'N/A',
          department: tr?.department || 'N/A',
          post: tr?.post || 'N/A',
          gradePay: tr?.gradePay || 'N/A',
          category: tr?.category || 'N/A',
        },
        lastMessage: lastMsg?.text || c.message || 'Connection created',
        lastMessageAt: lastMsg?.createdAt || c.updatedAt,
        unreadCount: lastMsg?.unreadCount || 0,
        createdAt: c.createdAt,
      };
    });

    return res.json({ connections: items });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/connections - initiate connection request
router.post('/', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const data = connectionCreateSchema.parse(req.body);
    const myId = req.user!.userId;
    const targetHrmsId = data.targetHrmsId.toUpperCase();

    if (targetHrmsId === req.user!.hrmsId.toUpperCase()) {
      return res.status(400).json({ message: 'You cannot connect with yourself.' });
    }

    const target = await User.findOne({ hrmsId: targetHrmsId });
    if (!target) {
      return res.status(404).json({ message: 'Target employee not found.' });
    }
    if (target.status === 'Suspended') {
      return res.status(400).json({ message: 'This account is currently unavailable.' });
    }

    const existing = await Connection.findOne({
      $or: [
        { requesterId: myId, recipientId: target._id },
        { requesterId: target._id, recipientId: myId },
      ],
    });

    if (existing) {
      if (existing.status === 'pending' || existing.status === 'accepted') {
        return res.status(409).json({
          message: existing.status === 'accepted' ? 'Already connected!' : 'Connection request already pending.',
          connectionId: existing._id,
          status: existing.status,
        });
      }
      existing.requesterId = new mongoose.Types.ObjectId(myId);
      existing.recipientId = target._id as mongoose.Types.ObjectId;
      existing.status = 'pending';
      existing.matchType = data.matchType;
      existing.matchId = data.matchId;
      existing.message = data.message;
      existing.reversionAccepted = data.reversionAccepted;
      existing.requesterSharedContact = false;
      existing.recipientSharedContact = false;
      await existing.save();

      await Notification.create({
        userId: target._id,
        type: 'match_request',
        title: 'New Transfer Connection Request',
        message: `${req.user!.name || req.user!.hrmsId} wants to connect for a ${data.matchType} mutual transfer.`,
        relatedMatchId: data.matchId,
      }).catch(() => {});

      realtimeHub.sendToUser(String(target._id), 'connection_update', {
        connectionId: String(existing._id),
        status: 'pending',
      });

      return res.status(201).json({ connection: existing, message: 'Connection request sent.' });
    }

    const connection = await Connection.create({
      requesterId: myId,
      recipientId: target._id,
      status: 'pending',
      matchType: data.matchType,
      matchId: data.matchId,
      message: data.message,
      reversionAccepted: data.reversionAccepted,
    });

    await Notification.create({
      userId: target._id,
      type: 'match_request',
      title: 'New Transfer Connection Request',
      message: `${req.user!.name || req.user!.hrmsId} sent a ${data.matchType} mutual transfer request.`,
      relatedMatchId: data.matchId,
    }).catch(() => {});

    realtimeHub.sendToUser(String(target._id), 'connection_update', {
      connectionId: String(connection._id),
      status: 'pending',
    });

    return res.status(201).json({ connection, message: 'Connection request sent.' });
  } catch (err: any) {
    next(err);
  }
});

// PATCH /api/connections/:id - accept / decline / cancel / share_contact
router.patch('/:id', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const { action } = connectionRespondSchema.parse(req.body);
    const myId = req.user!.userId;

    const conn = await Connection.findById(req.params.id);
    if (!conn) return res.status(404).json({ message: 'Connection not found.' });
    if (!isParticipant(conn, myId)) {
      return res.status(403).json({ message: 'Forbidden: Not a participant in this connection.' });
    }

    const amRequester = String(conn.requesterId) === myId;
    const otherUserId = amRequester ? conn.recipientId : conn.requesterId;

    if (action === 'accept') {
      if (amRequester) return res.status(400).json({ message: 'Only the recipient can accept a request.' });
      conn.status = 'accepted';
      await Notification.create({
        userId: otherUserId,
        type: 'connection_accepted',
        title: 'Connection Accepted!',
        message: `${req.user!.name || req.user!.hrmsId} accepted your mutual transfer request. You can now chat securely.`,
      }).catch(() => {});
    } else if (action === 'decline') {
      if (amRequester) return res.status(400).json({ message: 'Only the recipient can decline a request.' });
      conn.status = 'declined';
    } else if (action === 'cancel') {
      if (!amRequester) return res.status(400).json({ message: 'Only the sender can cancel a request.' });
      conn.status = 'cancelled';
    } else if (action === 'share_contact') {
      if (conn.status !== 'accepted') {
        return res.status(400).json({ message: 'Accept the connection before sharing contact details.' });
      }
      if (amRequester) conn.requesterSharedContact = true;
      else conn.recipientSharedContact = true;
      if (conn.requesterSharedContact && conn.recipientSharedContact) {
        await Notification.create({
          userId: otherUserId,
          type: 'status_update',
          title: 'Contact Unlocked!',
          message: `Both you and ${req.user!.name || req.user!.hrmsId} shared contact numbers.`,
        }).catch(() => {});
      }
    }

    await conn.save();

    realtimeHub.sendToUser(String(otherUserId), 'connection_update', {
      connectionId: String(conn._id),
      status: conn.status,
      action,
    });

    return res.json({ connection: conn });
  } catch (err: any) {
    next(err);
  }
});

// GET /api/connections/:id/messages
router.get('/:id/messages', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const myId = req.user!.userId;
    const conn = await Connection.findById(req.params.id);
    if (!conn) return res.status(404).json({ message: 'Connection not found.' });
    if (!isParticipant(conn, myId)) {
      return res.status(403).json({ message: 'Forbidden.' });
    }

    const messages = await Message.find({ connectionId: conn._id })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    const readRes = await Message.updateMany(
      { connectionId: conn._id, senderId: { $ne: myId }, isRead: false },
      { $set: { isRead: true } }
    );

    if ((readRes.modifiedCount || 0) > 0) {
      const otherUserId = String(conn.requesterId) === myId ? String(conn.recipientId) : String(conn.requesterId);
      realtimeHub.sendToUser(otherUserId, 'read_receipt', {
        connectionId: String(conn._id),
      });
    }

    const unlocked = Boolean(conn.requesterSharedContact && conn.recipientSharedContact);

    return res.json({
      messages: messages.map((m: any) => ({
        _id: m._id,
        from: String(m.senderId) === myId ? 'me' : 'them',
        text: redactPhoneInText(m.text, unlocked),
        createdAt: m.createdAt,
        isRead: Boolean(m.isRead),
      })),
      contactUnlocked: unlocked,
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/connections/:id/messages
router.post('/:id/messages', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const { text } = sendMessageSchema.parse(req.body);
    const clientMsgId = typeof req.body?.clientMsgId === 'string' ? req.body.clientMsgId.slice(0, 80) : undefined;
    const myId = req.user!.userId;
    const conn = await Connection.findById(req.params.id);
    if (!conn) return res.status(404).json({ message: 'Connection not found.' });
    if (!isParticipant(conn, myId)) {
      return res.status(403).json({ message: 'Forbidden.' });
    }
    if (conn.status !== 'accepted') {
      return res.status(400).json({ message: 'Connection must be accepted before sending messages.' });
    }

    const unlocked = Boolean(conn.requesterSharedContact && conn.recipientSharedContact);
    const safeText = redactPhoneInText(text, unlocked);

    const msg = await Message.create({
      connectionId: conn._id,
      senderId: myId,
      text: safeText,
    });

    conn.lastMessageAt = new Date();
    await conn.save();

    const otherUserId = String(conn.requesterId) === myId ? String(conn.recipientId) : String(conn.requesterId);

    // Push instant message via SSE stream
    realtimeHub.sendToUser(otherUserId, 'new_message', {
      connectionId: String(conn._id),
      message: {
        _id: String(msg._id),
        clientMsgId,
        from: 'them',
        text: msg.text,
        createdAt: msg.createdAt,
      },
    });

    await Notification.create({
      userId: otherUserId,
      type: 'message',
      title: `New message from ${req.user!.name || req.user!.hrmsId}`,
      message: safeText.slice(0, 120),
    }).catch(() => {});

    return res.status(201).json({
      message: {
        _id: msg._id,
        clientMsgId,
        from: 'me',
        text: msg.text,
        createdAt: msg.createdAt,
      },
    });
  } catch (err: any) {
    next(err);
  }
});

export default router;
