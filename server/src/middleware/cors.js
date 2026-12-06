/* كتابي: CORS بقائمة بيضاء من CORS_ORIGINS. فاضية = من غير CORS خالص. */
import cors from 'cors';

export function createCors(origins) {
  if (!origins || origins.length === 0) return (req, res, next) => next();
  const allowed = new Set(origins);
  return cors({
    origin: (origin, cb) => cb(null, allowed.has(origin)), // طلب من غير Origin (curl/Render) مش بياخد headers
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: false, // التوثيق بـ Bearer token، مفيش كوكيز
    maxAge: 600,
  });
}
