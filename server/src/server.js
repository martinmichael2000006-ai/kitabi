/* كتابي: تشغيل السيرفر + إيقاف نظيف (Render بيبعت SIGTERM وقت كل نشر). */
import { loadConfig } from './config.js';
import { createApp } from './app.js';

let cfg;
try {
  cfg = loadConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

if (cfg.isProduction && cfg.corsOrigins.length === 0) {
  console.warn('[config] CORS_ORIGINS فاضي في الإنتاج: المتصفح مش هيقدر يكلّم الـ API من الواجهة.');
}

if (cfg.isProduction && (!cfg.supabaseUrl || !cfg.supabaseServiceRoleKey)) {
  console.warn('[config] SUPABASE_URL أو SUPABASE_SERVICE_ROLE_KEY ناقص في الإنتاج: requireAuth/requireRole هيرجّعوا 500.');
}

if (cfg.isProduction && !cfg.cloudinary) {
  console.warn('[config] مفاتيح CLOUDINARY_* ناقصة في الإنتاج: رفع الصور و POST /api/v1/listings هيرجّعوا 500.');
}

const app = createApp(cfg);
const server = app.listen(cfg.port, '0.0.0.0', () => {
  console.log(`[kitabi-api] شغّال (${cfg.env}) على المنفذ ${cfg.port}`);
});
app.hub.attach(server); // WebSocket على /ws، نفس المنفذ

// الإيميلات: لو Resend مش متظبّط الطلبات بتشتغل عادي من غير إيميل
if (!cfg.mail) console.warn('[config] RESEND_API_KEY/MAIL_FROM مش متظبّطين: إيميل تأكيد الطلب والتقرير الأسبوعي متوقّفين.');
else if (!cfg.jobs.reportEmails.length) console.warn('[config] ADMIN_REPORT_EMAILS فاضي: التقرير الأسبوعي متوقّف (إيميل تأكيد الطلب شغّال).');
else if (cfg.jobs.scheduleEnabled) {
  app.scheduler.start();
  console.log(`[scheduler] التقرير الأسبوعي: يوم ${cfg.jobs.reportDay} الساعة ${cfg.jobs.reportHour}:00 (${cfg.jobs.reportTz}). على Render المجاني الخدمة بتنام، استخدم POST /api/v1/jobs/weekly-report من cron خارجي.`);
}
// أطول من مهلة بروكسي Render عشان ما يحصلش 502 متقطّع على اتصالات keep-alive
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`[kitabi-api] ${signal}: بنقفل بهدوء...`);
  const force = setTimeout(() => {
    console.error('[kitabi-api] انتهت المهلة، قفل إجباري');
    process.exit(1);
  }, 10_000);
  force.unref();
  app.hub.close(); // بيقفل اتصالات WebSocket (1001)، وإلا server.close مش هيخلص
  app.scheduler.stop();
  app.jobs.stop(5000).catch(() => {}); // بيستنى الإيميلات اللي بتتبعت دلوقتي، واللي في الطابور/retry بيتلغي
  server.close((err) => process.exit(err ? 1 : 0));
  server.closeIdleConnections();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
