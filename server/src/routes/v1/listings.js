/* كتابي: /api/v1/listings */
import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { createListingsController } from '../../controllers/listings.js';
import { listListingsQuery, listingStatsQuery, createListingBody, listingIdParams, updateListingStatusBody } from '../../schemas/listings.js';

export default function listingsRoutes({ requireAuth, requireRole, requireNotBanned, db, cloudinary, logger }) {
  const router = Router();
  const c = createListingsController({ db, cloudinary, logger });
  const adminListings = requireRole('listings');
  // scope=all (كل العروض بكل حالاتها وبيانات البائعين) للأدمن بصلاحية listings بس
  const scopeAll = (req, res, next) => (req.valid.query.scope === 'all' ? adminListings(req, res, next) : next());

  router.get('/', requireAuth, validate({ query: listListingsQuery }), scopeAll, c.list);
  router.get('/stats', requireAuth, adminListings, validate({ query: listingStatsQuery }), c.stats);
  router.post('/', requireAuth, validate({ body: createListingBody }), requireNotBanned, c.create);
  router.patch('/:id/status', requireAuth, adminListings, validate({ params: listingIdParams, body: updateListingStatusBody }), c.updateStatus);
  return router;
}
