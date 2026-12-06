/* كتابي: /api/v1/orders */
import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { createOrdersController } from '../../controllers/orders.js';
import { listOrdersQuery, createOrderBody, orderIdParams, updateOrderStatusBody } from '../../schemas/orders.js';

export default function ordersRoutes({ requireAuth, requireRole, requireNotBanned, db, access, notifier, emailJobs, logger }) {
  const router = Router();
  const c = createOrdersController({ db, access, notifier, emailJobs, logger });
  const adminOrders = requireRole('orders');
  // scope=all (كل الطلبات) للأدمن بصلاحية orders بس. الباقي طلبات المستخدم نفسه.
  const scopeAll = (req, res, next) => (req.valid.query.scope === 'all' ? adminOrders(req, res, next) : next());

  router.get('/', requireAuth, validate({ query: listOrdersQuery }), scopeAll, c.list);
  router.post('/', requireAuth, validate({ body: createOrderBody }), requireNotBanned, c.create);
  router.get('/:id', requireAuth, validate({ params: orderIdParams }), c.get);
  router.patch('/:id/status', requireAuth, adminOrders, validate({ params: orderIdParams, body: updateOrderStatusBody }), c.updateStatus);
  return router;
}
