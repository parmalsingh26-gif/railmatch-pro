import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ENV } from '../config/env';
import { isDbConnected } from '../config/db';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value: any): any {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const cleaned: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(k) || k.startsWith('$') || k.includes('.')) {
        continue;
      }
      cleaned[k] = sanitizeValue(v);
    }
    return cleaned;
  }
  return value;
}

export const sanitizeRequest = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }
  next();
};

export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Neutralize CSV formula injection (Excel / Sheets)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function maskPhoneNumber(mobile?: string): string {
  if (!mobile || mobile.length < 4) return 'Hidden';
  return `******${mobile.slice(-4)}`;
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: 'Validation failed',
      errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid resource identifier.' });
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    return res.status(409).json({ message: `Duplicate ${field} already exists.` });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Malformed JSON request body.' });
  }

  const status = err?.status || err?.statusCode || 500;
  if (status >= 500) {
    console.error('[ServerError]', err?.message || err);
  }
  return res.status(status).json({
    message: ENV.IS_PRODUCTION && status >= 500 ? 'Internal server error. Please try again.' : err?.message || 'Unexpected error',
  });
}

export function handleDbFallbackError(err: any): boolean {
  const msg = String(err?.message || '');
  return (
    msg.includes('buffering timed out') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('timeout') ||
    msg.includes('Client must be connected') ||
    msg.includes('not connected')
  );
}

export const requireDb = (_req: Request, res: Response, next: NextFunction) => {
  if (!isDbConnected()) {
    return res.status(503).json({
      message: 'Database is currently connecting or unavailable. Please try again in a few seconds.',
      code: 'DB_UNAVAILABLE',
    });
  }
  next();
};

