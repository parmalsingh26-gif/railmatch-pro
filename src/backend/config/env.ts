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

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PRODUCTION: isProduction,
  PORT: parseInt(process.env.PORT || '3000', 10),
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  JWT_SECRET: resolveJwtSecret(),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  ADMIN_HRMS_IDS: (process.env.ADMIN_HRMS_IDS || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean),
  APP_URL: (process.env.APP_URL || 'http://localhost:3000').trim(),
} as const;
