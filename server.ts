import express from 'express';
import path from 'path';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { ENV } from './src/backend/config/env';
import { connectDB, disconnectDB, isDbConnected } from './src/backend/config/db';
import { sanitizeRequest, errorHandler } from './src/backend/middlewares/security';

// Routes
import authRoutes from './src/backend/routes/authRoutes';
import userRoutes from './src/backend/routes/userRoutes';
import matchRoutes from './src/backend/routes/matchRoutes';
import connectionRoutes from './src/backend/routes/connectionRoutes';
import notificationRoutes from './src/backend/routes/notificationRoutes';
import savedMatchRoutes from './src/backend/routes/savedMatchRoutes';
import analyticsRoutes from './src/backend/routes/analyticsRoutes';
import aiRoutes from './src/backend/routes/aiRoutes';
import adminRoutes from './src/backend/routes/adminRoutes';

process.on('unhandledRejection', (reason) => {
  console.error('[UnhandledRejection]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UncaughtException]', err);
});

async function startServer() {
  const app = express();
  const PORT = ENV.PORT;

  await connectDB();

  // Disable X-Powered-By & configure proxy trust
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (allow Vite dev inline scripts in dev, stricter in prod)
  app.use(
    helmet({
      contentSecurityPolicy: ENV.IS_PRODUCTION
        ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'blob:'],
            connectSrc: ["'self'"],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            frameAncestors: ["'none'"],
          },
        }
        : false,
      crossOriginEmbedderPolicy: false,
    })
  );

  // Strict CORS allowlist in production; open localhost in dev
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (!ENV.IS_PRODUCTION) return callback(null, true);
        if (ENV.ALLOWED_ORIGINS.length === 0 || ENV.ALLOWED_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Body parsing + NoSQL operator sanitization
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(sanitizeRequest);

  // Tiered rate limiters
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests. Please wait a moment and try again.' },
    validate: { xForwardedForHeader: false, default: true },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many authentication attempts. Try again in 15 minutes.' },
    validate: { xForwardedForHeader: false, default: true },
  });

  const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'AI assistant rate limit reached. Try again shortly.' },
    validate: { xForwardedForHeader: false, default: true },
  });

  // Liveness & readiness probe
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      dbConnected: isDbConnected(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/', apiLimiter);

  // Mount API routes cleanly with non-overlapping prefixes
  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/connections', connectionRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/saved-matches', savedMatchRoutes);
  app.use('/api/ai', aiLimiter, aiRoutes);
  app.use('/api', analyticsRoutes);
  app.use('/api', userRoutes);
  app.use('/api', matchRoutes);

  // 404 handler for unknown API routes (prevent returning index.html for bad /api/* calls)
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ message: 'API endpoint not found.' });
  });

  // Frontend serving
  if (!ENV.IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, { maxAge: '7d', index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Centralized error handler (must be last)
  app.use(errorHandler);

  const server = app.listen(PORT, () => {
    console.log(`\n🚂 RailMatch Pro (${ENV.NODE_ENV}) running on http://localhost:${PORT}`);
  });

  // Graceful shutdown for zero-downtime restarts (Kubernetes / Cloud Run / PM2)
  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}. Closing server gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
