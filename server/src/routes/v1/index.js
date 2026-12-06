/* كتابي: /api/v1. deps = { requireAuth, requireRole, requireNotBanned, uploadLimiter, access, db, cloudinary, hub, notifier, emailJobs, jobsCfg, logger } */
import { Router } from 'express';
import ordersRoutes from './orders.js';
import listingsRoutes from './listings.js';
import uploadsRoutes from './uploads.js';
import notificationsRoutes from './notifications.js';
import jobsRoutes from './jobs.js';

export default function createV1Router(deps) {
  const router = Router();
  router.use('/orders', ordersRoutes(deps));
  router.use('/listings', listingsRoutes(deps));
  router.use('/uploads', uploadsRoutes(deps));
  router.use('/notifications', notificationsRoutes(deps));
  router.use('/jobs', jobsRoutes(deps));
  return router;
}
