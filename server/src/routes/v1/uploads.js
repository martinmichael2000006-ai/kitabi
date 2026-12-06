/* كتابي: /api/v1/uploads */
import { Router } from 'express';
import { createImageUpload } from '../../middleware/upload.js';
import { createUploadsController } from '../../controllers/uploads.js';

export default function uploadsRoutes({ requireAuth, requireNotBanned, uploadLimiter, cloudinary }) {
  const router = Router();
  const c = createUploadsController({ cloudinary });
  // الترتيب مقصود: توثيق وحظر وحد الرفع الأول، وبعدين قراءة الملف (عشان طلب مرفوض مياكلش ذاكرة)
  router.post('/image', requireAuth, requireNotBanned, uploadLimiter, createImageUpload(), c.image);
  return router;
}
