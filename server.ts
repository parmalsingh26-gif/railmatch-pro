import express from 'express';
import fs from 'fs';
import path from 'path';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { ENV } from './src/backend/config/env';
import { connectDB, disconnectDB, isDbConnected } from './src/backend/config/db';
import { sanitizeRequest, errorHandler, requireDb } from './src/backend/middlewares/security';
import { compressionMiddleware } from './src/backend/middlewares/compression';
import { cache } from './src/backend/services/cacheService';
import { buildSsrSeoPayload } from './src/backend/services/seoSsrService';
import { ensureEnvAdminUser } from './src/backend/controllers/authController';
import { runPeriodicAutoMatchSweep } from './src/backend/services/alertService';
import { getSiteConfig } from './src/backend/models/SiteConfig';
import {
  SEO_CORRIDORS,
  SEO_DIVISIONS,
  SEO_POSTS,
  SEO_ZONES,
  STATIC_SEO_PATHS,
} from './src/data/seoData';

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
import communityRoutes from './src/backend/routes/communityRoutes';
import alertRoutes from './src/backend/routes/alertRoutes';
import taRoutes from './src/backend/routes/taRoutes';
import officeLetterRoutes from './src/backend/routes/officeLetterRoutes';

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
  await ensureEnvAdminUser().catch(() => {});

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
      hsts: ENV.IS_PRODUCTION
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
      frameguard: { action: 'deny' },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  // Restrict unused device APIs while allowing microphone on same origin for Live Voice Sahayak
  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), microphone=(self)'
    );
    next();
  });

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

  // Response gzip compression (zero-dep node:zlib)
  app.use(compressionMiddleware);

  // Route-specific body limits for WhatsApp/Telegram export chunk uploads & dedup checks
  const largeJsonParser = express.json({ limit: '25mb' });
  const mediumJsonParser = express.json({ limit: '15mb' });
  const defaultJsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/community/parse' && req.method === 'POST') {
      return largeJsonParser(req, res, next);
    }
    if (
      (req.path === '/api/community/import' ||
        req.path === '/api/community/check-existing' ||
        req.path === '/api/ta/render' ||
        req.path === '/api/office-letters/history') &&
      req.method === 'POST'
    ) {
      return mediumJsonParser(req, res, next);
    }
    return defaultJsonParser(req, res, next);
  });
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
    skip: (req) => {
      const target = `${req.path || ''} ${req.originalUrl || ''}`;
      return (
        target.includes('/community/parse') ||
        target.includes('/community/import') ||
        target.includes('/community/check-existing')
      );
    },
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
    max: 80,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'AI assistant rate limit reached. Try again shortly.' },
    validate: { xForwardedForHeader: false, default: true },
  });

  // Liveness & readiness probe
  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    res.json({
      status: 'ok',
      dbConnected: isDbConnected(),
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMb: {
        rss: Math.round(mem.rss / (1024 * 1024)),
        heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
      },
      cache: cache.stats(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/', apiLimiter);

  // Public cached portal configuration (banner, quick chips, featured corridors, toggles)
  app.get('/api/config/public', async (_req, res) => {
    const cfg = await getSiteConfig();
    res.json(cfg);
  });

  // Mount API routes cleanly with non-overlapping prefixes
  app.use('/api/auth', authLimiter, requireDb, authRoutes);
  app.use('/api/admin', requireDb, adminRoutes);
  app.use('/api/connections', requireDb, connectionRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/saved-matches', requireDb, savedMatchRoutes);
  app.use('/api/alerts', requireDb, alertRoutes);
  app.use('/api/ta', taRoutes);
  app.use('/api/office-letters', officeLetterRoutes);
  app.use('/api/community', communityRoutes);
  app.use('/api/ai', aiLimiter, aiRoutes);
  app.use('/api', analyticsRoutes);
  app.use('/api', matchRoutes);
  app.use('/api', userRoutes);

  // 404 handler for unknown API routes (prevent returning index.html for bad /api/* calls)
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ message: 'API endpoint not found.' });
  });

  // Resolve canonical public origin (never leak localhost URLs on live custom domains)
  function resolvePublicBaseUrl(req: express.Request): string {
    const envUrl = ENV.APP_URL.replace(/\/$/, '');
    const isLocalEnv = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(envUrl);
    if (envUrl && !isLocalEnv) return envUrl;
    const rawHost = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    if (rawHost && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost)) {
      const proto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
      return `${proto}://${rawHost}`.replace(/\/$/, '');
    }
    return envUrl || 'https://irmutual.in';
  }

  // Dynamic SEO: robots.txt & sitemap.xml (110+ canonical URLs for Google Search Console)
  app.get('/robots.txt', (req, res) => {
    const base = resolvePublicBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /transfers/',
        'Disallow: /api/',
        'Disallow: /admin',
        'Disallow: /dashboard',
        'Disallow: /profile',
        'Disallow: /chats',
        'Disallow: /saved',
        'Disallow: /history',
        'Disallow: /*.env',
        'Disallow: /*.map',
        `Sitemap: ${base}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = resolvePublicBaseUrl(req);
    const cacheKey = `seo:sitemap:${base}`;
    const cachedXml = cache.get<string>(cacheKey);
    if (cachedXml) {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.send(cachedXml);
    }

    const today = new Date().toISOString().slice(0, 10);
    const urls: Array<{ loc: string; priority: string; changefreq: string }> = [
      ...STATIC_SEO_PATHS.map((p) => ({
        loc: `${base}${p.path}`,
        priority: p.priority,
        changefreq: p.changefreq,
      })),
      ...SEO_ZONES.map((z) => ({
        loc: `${base}/transfers/zone/${z.slug}`,
        priority: '0.8',
        changefreq: 'daily',
      })),
      ...SEO_DIVISIONS.map((d) => ({
        loc: `${base}/transfers/division/${d.slug}`,
        priority: '0.8',
        changefreq: 'daily',
      })),
      ...SEO_POSTS.map((p) => ({
        loc: `${base}/transfers/post/${p.slug}`,
        priority: '0.8',
        changefreq: 'daily',
      })),
      ...SEO_CORRIDORS.map((c) => ({
        loc: `${base}/transfers/route/${c.slug}`,
        priority: '0.85',
        changefreq: 'daily',
      })),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) =>
          `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
      )
      .join('\n')}\n</urlset>`;

    cache.set(cacheKey, xml, 600_000);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    return res.send(xml);
  });

  // Frontend serving
  const distPath = path.join(process.cwd(), 'dist');
  const indexPath = path.join(distPath, 'index.html');
  const useStaticDist =
    ENV.IS_PRODUCTION ||
    Boolean(process.env.RENDER) ||
    (fs.existsSync(indexPath) && (process.argv[1] || '').endsWith('server.cjs'));

  if (!useStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath, { maxAge: '7d', index: false }));

    // Never serve index.html for missing static assets (prevents strict MIME errors on stale hashes)
    app.use((req, res, next) => {
      if (
        req.path.startsWith('/assets/') ||
        /\.(?:js|mjs|css|map|svg|png|jpg|jpeg|webp|gif|ico|woff2?|ttf|eot|webmanifest|json|xml|txt)$/i.test(req.path)
      ) {
        return res.status(404).type('text/plain').send('Asset not found');
      }
      return next();
    });

    // Re-read index.html automatically if dist/index.html changes on disk
    let cachedIndex = { mtimeMs: 0, html: '' };
    const getIndexHtml = () => {
      try {
        const stat = fs.statSync(indexPath);
        if (stat.mtimeMs !== cachedIndex.mtimeMs || !cachedIndex.html) {
          cachedIndex = {
            mtimeMs: stat.mtimeMs,
            html: fs.readFileSync(indexPath, 'utf-8'),
          };
        }
        return cachedIndex.html;
      } catch {
        return '';
      }
    };

    const escAttr = (val: string) =>
      String(val || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    app.get('*', async (req, res) => {
      const rawHtml = getIndexHtml();
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('Content-Language', 'en-IN');
      if (!rawHtml) return res.sendFile(indexPath);

      const base = resolvePublicBaseUrl(req);
      const ssr = await buildSsrSeoPayload(req.path, base);
      const safeTitle = escAttr(ssr.title);
      const safeDesc = escAttr(ssr.description);
      const safeUrl = escAttr(ssr.canonicalUrl);
      const safeRobots = escAttr(ssr.robots);

      let html = rawHtml
        .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`)
        .replace(
          /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
          () => `<link rel="canonical" href="${safeUrl}" />`
        )
        .replace(/\s*<link\s+rel="alternate"\s+hreflang="[^"]*"\s+href="[^"]*"\s*\/?>/gi, '')
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
          () => `<meta name="description" content="${safeDesc}" />`
        )
        .replace(
          /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
          () => `<meta name="robots" content="${safeRobots}" />`
        )
        .replace(
          /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
          () => `<meta property="og:url" content="${safeUrl}" />`
        )
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
          () => `<meta property="og:title" content="${safeTitle}" />`
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
          () => `<meta property="og:description" content="${safeDesc}" />`
        )
        .replace(
          /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
          () => `<meta name="twitter:title" content="${safeTitle}" />`
        )
        .replace(
          /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
          () => `<meta name="twitter:description" content="${safeDesc}" />`
        )
        .replace('</head>', () => `    ${ssr.extraHeadHtml}\n  </head>`)
        .replace('<div id="root"></div>', () => `<div id="root">${ssr.rootHtml}</div>`);

      const cfg = await getSiteConfig();
      const verifyCode = (ENV.GOOGLE_SITE_VERIFICATION || cfg.googleSiteVerification || '').trim();
      const safeCode = verifyCode.replace(/[^a-zA-Z0-9_-]/g, '');
      if (safeCode && !html.includes('name="google-site-verification"')) {
        html = html.replace(
          '</head>',
          () => `  <meta name="google-site-verification" content="${safeCode}" />\n  </head>`
        );
      }

      res.status(ssr.status);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    });
  }

  // Centralized error handler (must be last)
  app.use(errorHandler);

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚂 IRMutual (${ENV.NODE_ENV}) running on http://localhost:${PORT}`);
    // Lightweight periodic Auto-Match Radar sweep (only runs if new data arrived)
    const sweepTimer = setInterval(() => {
      runPeriodicAutoMatchSweep().catch(() => {});
    }, 30 * 60 * 1000);
    if (typeof sweepTimer.unref === 'function') sweepTimer.unref();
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
