/* كتابي: قراءة متغيرات البيئة والتحقق منها. أي قيمة غلط بتوقف الإقلاع برسالة واضحة بدل ما تبوظ بعدين. */

const NODE_ENVS = ['development', 'production', 'test'];

export class ConfigError extends Error {
  constructor(problems) {
    super('إعدادات غلط:\n' + problems.map((p) => ' - ' + p).join('\n'));
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

function parseOrigin(raw, example = 'https://kitabi.pages.dev') {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return { error: `"${raw}" مش رابط صحيح` };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: `"${raw}" لازم يبدأ بـ http:// أو https://` };
  if (u.username || u.password || u.search || u.hash || u.pathname !== '/') {
    return { error: `"${raw}" لازم يكون أصل بس (دومين ومنفذ من غير مسار)، مثال: ${example}` };
  }
  return { origin: u.origin }; // بيشيل الـ / الأخيرة ويوحّد الحروف زي ما المتصفح بيبعتها
}

// رقم صحيح من env: فاضي = الافتراضي، غير كده لازم أرقام بس وجوه الحدود
function intEnv(env, name, def, min, max, problems) {
  const raw = (env[name] ?? '').trim();
  if (raw === '') return def;
  const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    problems.push(`${name} لازم يكون رقم صحيح من ${min} لـ ${max} (جالي "${raw}")`);
    return def;
  }
  return n;
}

const EMAIL_RE = /^[^\s@<>",;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}$/;
// "name@x.com" أو "اسم <name@x.com>". من غير CR/LF أو علامات اقتباس (بيمنع حقن الهيدرز)
const FROM_RE = /^(?:[^<>"\r\n]{1,60}\s<([^\s@<>",;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,})>|([^\s@<>",;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}))$/;

export function loadConfig(env = process.env) {
  const problems = [];

  const nodeEnv = (env.NODE_ENV ?? '').trim() || 'development';
  if (!NODE_ENVS.includes(nodeEnv)) problems.push(`NODE_ENV لازم يكون واحد من: ${NODE_ENVS.join(' | ')} (جالي "${nodeEnv}")`);

  const port = intEnv(env, 'PORT', 3000, 1, 65535, problems);

  const origins = new Set();
  for (const part of (env.CORS_ORIGINS ?? '').split(',')) {
    const raw = part.trim();
    if (!raw) continue;
    if (raw === '*') {
      problems.push('CORS_ORIGINS: القيمة * مرفوضة، اكتب الأصول بالاسم');
      continue;
    }
    const r = parseOrigin(raw);
    if (r.error) problems.push('CORS_ORIGINS: ' + r.error);
    else origins.add(r.origin);
  }

  // Supabase: اختياريين وقت الإقلاع (لسه مفيش routes محمية)، لكن requireAuth/requireRole بيرجّعوا 500 لو ناقصين
  let supabaseUrl = null;
  const rawUrl = (env.SUPABASE_URL ?? '').trim();
  if (rawUrl) {
    const r = parseOrigin(rawUrl, 'https://xxxx.supabase.co');
    if (r.error) problems.push('SUPABASE_URL: ' + r.error);
    else supabaseUrl = r.origin;
  }
  // مفتاح service_role: سر بيتخطّى RLS. مبيتطبعش ومبيتحطّش في الكود أبدًا
  const supabaseServiceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim() || null;

  const rateLimit = Object.freeze({
    windowMs: intEnv(env, 'RATE_LIMIT_WINDOW_MS', 15 * 60_000, 1000, 24 * 3600_000, problems),
    max: intEnv(env, 'RATE_LIMIT_MAX', 300, 1, 1_000_000, problems), // كل الطلبات لكل IP في النافذة
    writeMax: intEnv(env, 'RATE_LIMIT_WRITE_MAX', 60, 1, 1_000_000, problems), // POST/PUT/PATCH/DELETE بس
    uploadMax: intEnv(env, 'RATE_LIMIT_UPLOAD_MAX', 20, 1, 1_000_000, problems), // رفع صور لكل مستخدم في الساعة
  });
  // Cloudinary: التلاتة (الاسم والمفتاح والسر) مع بعض أو ولا واحد. السر مبيتطبعش ومبيتحطّش في الكود.
  const cloudName = (env.CLOUDINARY_CLOUD_NAME ?? '').trim();
  const cloudKey = (env.CLOUDINARY_API_KEY ?? '').trim();
  const cloudSecret = (env.CLOUDINARY_API_SECRET ?? '').trim();
  const cloudProvided = [cloudName, cloudKey, cloudSecret].filter(Boolean).length;
  if (cloudProvided > 0 && cloudProvided < 3) problems.push('CLOUDINARY_CLOUD_NAME و CLOUDINARY_API_KEY و CLOUDINARY_API_SECRET لازم يتحطّوا التلاتة مع بعض');
  if (cloudName && !/^[A-Za-z0-9_-]{1,64}$/.test(cloudName)) problems.push('CLOUDINARY_CLOUD_NAME: حروف وأرقام و - _ بس');
  if (cloudKey && !/^[A-Za-z0-9_-]{1,64}$/.test(cloudKey)) problems.push('CLOUDINARY_API_KEY: شكله غلط');
  const cloudFolder = (env.CLOUDINARY_FOLDER ?? '').trim() || 'kitabi/listings';
  if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/.test(cloudFolder) || cloudFolder.length > 100) {
    problems.push('CLOUDINARY_FOLDER: مسار زي kitabi/listings (حروف وأرقام و - _ و / بين الأجزاء، من غير / في الأول أو الآخر)');
  }
  // تحويلة المصغّرة اللي بتتحط في رابط الصورة. فاضية = المصغّرة هي الصورة الأصلية. من غير / عشان مفيش تحويلات متسلسلة.
  const thumbTransform = env.CLOUDINARY_THUMB_TRANSFORM === undefined ? 'c_fill,w_300,h_400,q_auto,f_auto' : env.CLOUDINARY_THUMB_TRANSFORM.trim();
  if (!/^[A-Za-z0-9_,.:-]{0,200}$/.test(thumbTransform)) problems.push('CLOUDINARY_THUMB_TRANSFORM: شكله غلط (مثال: c_fill,w_300,h_400,q_auto,f_auto)');
  const cloudinary = cloudProvided === 3
    ? Object.freeze({ cloudName, apiKey: cloudKey, apiSecret: cloudSecret, folder: cloudFolder, thumbTransform })
    : null;

  const adminCacheTtlMs = intEnv(env, 'ADMIN_CACHE_TTL_MS', 30_000, 0, 3600_000, problems); // 0 = من غير كاش

  // الإيميل (Resend عبر HTTPS؛ SMTP مقفول على خطة Render المجانية). المفتاح والمرسِل مع بعض أو ولا واحد. المفتاح سر.
  const resendKey = (env.RESEND_API_KEY ?? '').trim();
  const mailFrom = (env.MAIL_FROM ?? '').trim();
  if (Boolean(resendKey) !== Boolean(mailFrom)) problems.push('RESEND_API_KEY و MAIL_FROM لازم يتحطّوا مع بعض أو ولا واحد');
  if (resendKey && !/^[A-Za-z0-9_-]{8,200}$/.test(resendKey)) problems.push('RESEND_API_KEY: شكله غلط');
  if (mailFrom && !FROM_RE.test(mailFrom)) problems.push('MAIL_FROM: مثال: كتابي <noreply@yourdomain.com> أو noreply@yourdomain.com');
  const replyTo = (env.MAIL_REPLY_TO ?? '').trim();
  if (replyTo && !EMAIL_RE.test(replyTo)) problems.push('MAIL_REPLY_TO: إيميل واحد صحيح');
  let siteUrl = null;
  const rawSite = (env.SITE_URL ?? '').trim();
  if (rawSite) {
    const r = parseOrigin(rawSite);
    if (r.error) problems.push('SITE_URL: ' + r.error);
    else siteUrl = r.origin;
  }
  const mail = resendKey && mailFrom && !problems.some((p) => p.startsWith('RESEND_') || p.startsWith('MAIL_'))
    ? Object.freeze({ apiKey: resendKey, from: mailFrom, replyTo: replyTo || null, siteUrl })
    : null;

  // التقرير الأسبوعي للأدمن
  const reportEmails = [];
  for (const part of (env.ADMIN_REPORT_EMAILS ?? '').split(',')) {
    const e = part.trim();
    if (!e) continue;
    if (!EMAIL_RE.test(e)) problems.push(`ADMIN_REPORT_EMAILS: "${e}" مش إيميل صحيح`);
    else if (!reportEmails.includes(e.toLowerCase())) reportEmails.push(e.toLowerCase());
  }
  if (reportEmails.length > 10) problems.push('ADMIN_REPORT_EMAILS: 10 إيميلات بحد أقصى');
  const reportTz = (env.REPORT_TZ ?? '').trim() || 'Africa/Cairo';
  try { new Intl.DateTimeFormat('en', { timeZone: reportTz }); } catch { problems.push(`REPORT_TZ: "${reportTz}" مش timezone صحيحة (مثال: Africa/Cairo)`); }
  const scheduleRaw = (env.REPORT_SCHEDULE_ENABLED ?? '').trim().toLowerCase();
  if (scheduleRaw && !['true', 'false'].includes(scheduleRaw)) problems.push('REPORT_SCHEDULE_ENABLED: true أو false');
  const cronSecret = (env.CRON_SECRET ?? '').trim() || null;
  if (cronSecret && cronSecret.length < 24) problems.push('CRON_SECRET: 24 حرف على الأقل');
  const jobs = Object.freeze({
    reportEmails: Object.freeze(reportEmails),
    reportDay: intEnv(env, 'REPORT_DAY', 6, 0, 6, problems), // 0=الأحد ... 6=السبت
    reportHour: intEnv(env, 'REPORT_HOUR', 9, 0, 23, problems),
    reportTz,
    scheduleEnabled: scheduleRaw !== 'false',
    cronSecret,
  });

  if (problems.length) throw new ConfigError(problems);

  return Object.freeze({
    env: nodeEnv,
    isProduction: nodeEnv === 'production',
    isDevelopment: nodeEnv === 'development',
    port,
    corsOrigins: Object.freeze([...origins]),
    supabaseUrl,
    supabaseServiceRoleKey,
    rateLimit,
    cloudinary,
    adminCacheTtlMs,
    mail,
    jobs,
  });
}
