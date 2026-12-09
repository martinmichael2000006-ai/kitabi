/* كتابي: خطأ متوقّع بيتحوّل لرد JSON موحّد {error:{code,message}}.
   الـ message بتوصل للعميل زي ما هي، فمتحطش فيها أسرار. الواجهة بتترجم بالـ code. */
export class AppError extends Error {
  constructor(status, code, message, options = {}) {
    if (!Number.isInteger(status) || status < 400 || status > 599) throw new TypeError('AppError: status لازم يكون 400..599');
    if (typeof code !== 'string' || !code) throw new TypeError('AppError: code مطلوب');
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.isOperational = true;
    if (options.details) this.details = options.details; // اختياري: تفاصيل التحقق (مصفوفة {path,message}) بتوصل للعميل
  }

  static badRequest(message = 'Bad request', code = 'BAD_REQUEST') { return new AppError(400, code, message); }
  static unauthorized(message = 'Authentication required', code = 'UNAUTHORIZED') { return new AppError(401, code, message); }
  static forbidden(message = 'Forbidden', code = 'FORBIDDEN') { return new AppError(403, code, message); }
  static notFound(message = 'Not found', code = 'NOT_FOUND') { return new AppError(404, code, message); }
  static conflict(message = 'Conflict', code = 'CONFLICT') { return new AppError(409, code, message); }
}
