/* كتابي: ثلاث حدود: عام لكل الطلبات، وأشد على الكتابة (POST/PUT/PATCH/DELETE)، وللرفع بالمستخدم. المفتاح = IP (إلا الرفع).
   الـ IP الحقيقي من trust proxy = 1 (Render). الرد: 429 {error:{code:'RATE_LIMITED'}} + Retry-After.

   حدود التصميم (العدّاد في ذاكرة العملية، store افتراضي من express-rate-limit):
   1) per-process: كل نسخة من السيرفر ليها عدّاد لوحدها. N نسخ = الحد الفعلي N أضعاف (الحد لكل IP × N في أسوأ حالة)، لأن مفيش مشاركة بينهم.
      لو اتشغّل أكتر من نسخة لازم store مشترك (Redis). متغطّى بـ test/ratelimit-limits.test.js (نسختين = عدّادين مستقلين).
   2) بيتصفّر مع أي إعادة تشغيل أو نشر أو نوم الخدمة (Render المجاني بينام بعد خمول)، فمهاجم يقدر يستفيد من إعادة التشغيل. مفيش حفظ على القرص.
   3) نافذة ثابتة (fixed window) مش منزلقة: النافذة بتبدأ من أول طلب للمفتاح وبتتصفّر كلها بعد windowMs، فممكن يعدّي لحد 2× الحد حوالين لحظة التصفير
      (آخر الحد في آخر النافذة + الحد كله في أول اللي بعدها). متغطّى بالجزء الخاص بالتصفير في نفس الاختبار.
   4) المفتاح IP: ناس كتير ورا NAT واحد (شبكة جامعة/شركة موبايل) بيتشاركوا نفس الحد، وعكسه مستخدم بيغيّر IP بيحصل على حد جديد.
      IPv6 بيتجمّع على مستوى prefix عن طريق ipKeyGenerator مش العنوان الكامل. لو trust proxy اتغيّر (عدد بروكسيات غير 1) الـ IP ممكن يبقى مزوّر من X-Forwarded-For.
   5) general/write بيتحسبوا قبل requireAuth (في app.js) فالطلب المرفوض 401 بيستهلك من الحد برضه. الرفع الأوحد اللي بالمستخدم، وبيتحسب بعد requireAuth،
      ونافذته ساعة ثابتة مش من RATE_LIMIT_WINDOW_MS.
   6) مش بيغطي: /api/health (قبل الـ limiter عن قصد) ولا اتصالات WebSocket (/ws بتتعالج من upgrade قبل Express): الـ hub عنده حدوده (اتصالات لكل مستخدم،
      إجمالي الاتصالات، رسائل لكل اتصال)، لكن محاولات الاتصال/المصادقة الفاشلة مش محدودة بـ IP.
   7) الذاكرة: مدخل واحد لكل مفتاح نشط في النافذة، بيتنضّف بعد انتهائها (حسب توثيق express-rate-limit، مش متحقق منه بالتجربة هنا). هجوم بعدد IPs كبير بيكبّر الذاكرة مؤقتًا.
   الحدود دي مش بديل عن حدود الـ SQL (kitabi_place_order وغيره بيحدّوا لكل مستخدم/ساعة في Postgres)، دي بتبقى باقية بعد إعادة التشغيل وبتشتغل حتى لو الطلب جه من Supabase مباشرة. */
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const DEFAULTS = { windowMs: 15 * 60_000, max: 300, writeMax: 60, uploadMax: 20 };

function make({ windowMs, limit, skip, keyGenerator = (req) => ipKeyGenerator(req.ip ?? '') }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip,
    keyGenerator,
    handler: (req, res, next) => next(new AppError(429, 'RATE_LIMITED', 'Too many requests, try again later')),
  });
}

export function createLimiters(opts = {}) {
  const { windowMs, max, writeMax, uploadMax } = { ...DEFAULTS, ...opts };
  return {
    generalLimiter: make({ windowMs, limit: max }),
    writeLimiter: make({ windowMs, limit: writeMax, skip: (req) => SAFE_METHODS.has(req.method) }),
    // رفع الصور بيكلّف (Cloudinary): حد لكل مستخدم في الساعة. حطّه بعد requireAuth (لو مفيش req.user بيرجع للـ IP).
    uploadLimiter: make({ windowMs: 3600_000, limit: uploadMax, keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? '') }),
  };
}
