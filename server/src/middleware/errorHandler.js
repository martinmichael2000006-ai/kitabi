/* كتابي: معالج الأخطاء الموحّد. الشكل دايمًا {error:{code,message}}.
   الـ stack بيتضاف في development بس. أي خطأ مش متوقّع بيرجّع رسالة عامة ومبيسرّبش تفاصيله. */
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', 'Route not found'));
}

function normalize(err) {
  if (err instanceof AppError) return { status: err.status, code: err.code, message: err.message, details: err.details };
  // أخطاء body-parser (express.json)
  if (err?.type === 'entity.parse.failed') return { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
  if (err?.type === 'entity.too.large') return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  // أي 4xx تاني جاي من مكتبة (زي 415): بنحافظ على الحالة وبنخفي رسالتها
  const s = err?.status ?? err?.statusCode;
  if (Number.isInteger(s) && s >= 400 && s < 500) {
    return { status: s, code: s === 400 ? 'BAD_REQUEST' : 'REQUEST_ERROR', message: 'Bad request' };
  }
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' };
}

export function createErrorHandler({ isDevelopment = false, logger = console } = {}) {
  return function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);
    const out = normalize(err);
    if (out.status >= 500 && logger) logger.error(`[error] ${req.method} ${req.path}`, err);
    const body = { error: { code: out.code, message: out.message } };
    if (out.details) body.error.details = out.details;
    if (isDevelopment && err?.stack) body.error.stack = err.stack;
    res.status(out.status).json(body);
  };
}
