import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { User } from '../models/User';
import { isDbConnected } from '../config/db';

export interface TokenPayload {
  hrmsId: string;
  userId: string;
  role: 'user' | 'admin';
  name?: string;
}

export interface AuthRequest extends Request {
  user?: TokenPayload;
}

export function signToken(payload: TokenPayload, expiresIn?: string): string {
  return jwt.sign(payload, ENV.JWT_SECRET, {
    expiresIn: (expiresIn || ENV.JWT_EXPIRES_IN) as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

export const authenticateJWT = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: 'Authentication token missing.' });
  }

  try {
    const decoded = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ['HS256'] }) as TokenPayload;
    if (!decoded?.userId || !decoded?.hrmsId) {
      return res.status(403).json({ message: 'Invalid token payload.' });
    }
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired or invalid. Please sign in again.' });
  }
};

export const optionalAuth = (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        req.user = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ['HS256'] }) as TokenPayload;
      } catch {
        // Ignore invalid optional token
      }
    }
  }
  next();
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Forbidden: Administrator access required.' });
  }
  if (!isDbConnected()) {
    return res.status(503).json({ message: 'Database unavailable for admin verification.', code: 'DB_UNAVAILABLE' });
  }
  try {
    // Re-verify live role & account status against MongoDB for instant revocation
    const dbUser = await User.findById(req.user.userId).select('role status').maxTimeMS(3000).lean();
    if (!dbUser || dbUser.role !== 'admin' || dbUser.status === 'Suspended') {
      return res.status(403).json({ message: 'Forbidden: Administrator privileges revoked or inactive.' });
    }
    return next();
  } catch {
    return res.status(500).json({ message: 'Could not verify administrator privileges.' });
  }
};

export const requireOwnerOrAdmin = (paramName: string = 'hrmsId') => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    const targetHrms = String(req.params[paramName] || '').toUpperCase();
    if (req.user.role === 'admin' || req.user.hrmsId.toUpperCase() === targetHrms) {
      return next();
    }
    return res.status(403).json({ message: 'Forbidden: You can only access your own account data.' });
  };
};
