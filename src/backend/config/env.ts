import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 24) {
    return secret;
  }
  if (isProduction) {
    throw new Error('FATAL: JWT_SECRET environment variable (min 24 chars) is required in production.');
  }
  console.warn(
    '⚠️  JWT_SECRET is missing or shorter than 24 chars. Using a process-ephemeral random secret for local development only (tokens reset on restart).'
  );
  return crypto.randomBytes(48).toString('hex');
}

const adminHrmsIds = (process.env.ADMIN_HRMS_IDS || '')
  .split(',')
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean);

const primaryAdminId = (process.env.ADMIN_HRMS_ID || adminHrmsIds[0] || '').trim().toUpperCase();

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PRODUCTION: isProduction,
  PORT: parseInt(process.env.PORT || '3000', 10),
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  JWT_SECRET: resolveJwtSecret(),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  ADMIN_JWT_EXPIRES_IN: process.env.ADMIN_JWT_EXPIRES_IN || '12h',
  ADMIN_HRMS_ID: primaryAdminId,
  ADMIN_PASSWORD: (process.env.ADMIN_PASSWORD || '').trim(),
  ADMIN_NAME: (process.env.ADMIN_NAME || 'Portal Administrator').trim(),
  ADMIN_SECURITY_PIN: (process.env.ADMIN_SECURITY_PIN || '').trim(),
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  ADMIN_HRMS_IDS: primaryAdminId && !adminHrmsIds.includes(primaryAdminId)
    ? [primaryAdminId, ...adminHrmsIds]
    : adminHrmsIds,
  TELEGRAM_WEBHOOK_SECRET: (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim(),
  GOOGLE_SITE_VERIFICATION: (process.env.GOOGLE_SITE_VERIFICATION || '').trim(),
  APP_URL: (
    process.env.APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    (isProduction || Boolean(process.env.RENDER) ? 'https://irmutual.in' : 'http://localhost:3000')
  ).trim(),
} as const;
