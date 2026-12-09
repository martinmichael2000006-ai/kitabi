/* كتابي: بناء تطبيق Express. createApp(cfg) من غير ما يفتح منفذ، فسهل نختبره. */
import express from 'express';
import createV1Router from './routes/v1/index.js';
import { createMiddleware } from './middleware/index.js';
import { createDb } from './db/supabase.js';
import { createCloudinary } from './services/cloudinary.js';
import { createNotifier } from './services/notifications.js';
import { createJobQueue } from './services/jobQueue.js';
import { createMailer } from './services/mailer.js';
import { createEmailJobs } from './services/emailJobs.js';
import { createScheduler } from './services/scheduler.js';
import { createHub } from './ws/hub.js';
import { notFoundHandler, createErrorHandler } from './middleware/errorHandler.js';

// overrides للاختبار بس: { getKey (JWKS محلي), fetchImpl (Supabase وهمي), cloudinaryFetch (Cloudinary وهمي), ws (إعدادات الـ hub), mailFetch (Resend وهمي), queue (إعدادات الـ queue) }
// app.jobs = الـ queue و app.scheduler = المجدول الأسبوعي (server.js هو اللي بيشغّله)
// الـ WebSocket بيتركّب على سيرفر HTTP بعد app.listen: app.hub.attach(server)
export function createApp(cfg, { logger = console, overrides = {} } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render قدّامه بروكسي واحد

  const mw = createMiddleware(cfg, overrides);
  const db = createDb(cfg, { fetchImpl: overrides.fetchImpl });
  const cloudinary = createCloudinary(cfg.cloudinary, { fetchImpl: overrides.cloudinaryFetch });
  const hub = createHub({ verifyToken: mw.verifyToken, isBanned: mw.access.isBanned, bannedAmong: mw.access.bannedAmong, allowedOrigins: cfg.corsOrigins, logger, ...overrides.ws });
  const notifier = createNotifier({ db, hub, logger });
  app.hub = hub;
  const queue = createJobQueue({ logger, ...overrides.queue });
  const mailer = createMailer(cfg.mail, { fetchImpl: overrides.mailFetch });
  const emailJobs = createEmailJobs({ queue, mailer, db, mailCfg: cfg.mail, jobsCfg: cfg.jobs, logger });
  app.jobs = queue;
  app.emailJobs = emailJobs;
  app.scheduler = createScheduler({
    run: (now) => emailJobs.weeklyReport({ now }),
    day: cfg.jobs?.reportDay ?? 6, hour: cfg.jobs?.reportHour ?? 9, tz: cfg.jobs?.reportTz ?? 'Africa/Cairo', logger,
  });

  app.use(mw.helmet);
  app.use(mw.cors);

  // قبل الـ rate limit عشان فحص Render ما يتحسبش ولا يتحظر
  app.get('/api/health', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: Math.round(process.uptime()) });
  });

  // الـ limiters قبل express.json عشان طلبات الـ JSON الغلط أو الكبيرة تتحسب برضه
  app.use('/api/v1', mw.generalLimiter, mw.writeLimiter);
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', createV1Router({ ...mw, db, cloudinary, hub, notifier, emailJobs, jobsCfg: cfg.jobs, logger }));

  app.use(notFoundHandler);
  app.use(createErrorHandler({ isDevelopment: cfg.isDevelopment, logger }));
  return app;
}
