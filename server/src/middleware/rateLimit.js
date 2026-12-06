/* كتابي: ثلاث حدود: عام لكل الطلبات، وأشد على الكتابة (POST/PUT/PATCH/DELETE)، وللرفع بالمستخدم. المفتاح = IP (إلا الرفع).
   الـ IP الحقيقي من trust proxy = 1 (Render). العدّاد في الذاكرة، فمناسب لنسخة واحدة؛
   لو اتشغّل أكتر من نسخة لازم store مشترك (Redis). الرد: 429 {error:{code:'RATE_LIMITED'}} + Retry-After. */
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
