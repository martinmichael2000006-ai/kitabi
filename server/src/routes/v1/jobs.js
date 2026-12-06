/* كتابي: POST /api/v1/jobs/weekly-report: تشغيل التقرير الأسبوعي من cron خارجي (Render Cron Job / cron-job.org / GitHub Actions).
   محمي بسر في الهيدر x-cron-secret (CRON_SECRET). لو CRON_SECRET مش متحدد الـ route مش بيتركّب (404). */
import { Router } from 'express';
import { timingSafeEqual, createHash } from 'node:crypto';
import { AppError } from '../../utils/AppError.js';

const digest = (s) => createHash('sha256').update(String(s)).digest();

export default function jobsRoutes({ emailJobs, jobsCfg }) {
  const router = Router();
  if (!jobsCfg?.cronSecret) return router;
  const expected = digest(jobsCfg.cronSecret);

  router.post('/weekly-report', async (req, res) => {
    const got = req.get('x-cron-secret');
    if (!got || !timingSafeEqual(digest(got), expected)) throw new AppError(401, 'UNAUTHORIZED', 'Invalid cron secret');
    const force = req.query.force === 'true';
    try {
      const data = await emailJobs.weeklyReport({ force });
      res.status(202).json({ data });
    } catch (err) {
      if (err?.code === 'MAIL_DISABLED' || err?.code === 'NO_RECIPIENTS') throw new AppError(409, err.code, err.message);
      throw err;
    }
  });
  return router;
}
