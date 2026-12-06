/* كتابي: /api/v1/notifications */
import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { createNotificationsController } from '../../controllers/notifications.js';
import { listNotificationsQuery, notificationIdParams } from '../../schemas/notifications.js';

export default function notificationsRoutes({ requireAuth, db, hub }) {
  const router = Router();
  const c = createNotificationsController({ db, hub });
  router.get('/', requireAuth, validate({ query: listNotificationsQuery }), c.list);
  router.patch('/read-all', requireAuth, c.markAllRead);
  router.patch('/:id/read', requireAuth, validate({ params: notificationIdParams }), c.markRead);
  return router;
}
