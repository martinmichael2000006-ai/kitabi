/* كتابي: validate({ body, query, params }) بـ zod. النتيجة المنضّفة في req.valid.{body,query,params}
   (في Express 5 مينفعش نكتب فوق req.query). الغلط = 400 VALIDATION_ERROR + details:[{path,message}]. */
import { AppError } from '../utils/AppError.js';

export function validate(schemas) {
  return function validateMiddleware(req, res, next) {
    const valid = {};
    const details = [];
    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const r = schema.safeParse(req[part] ?? {});
      if (r.success) valid[part] = r.data;
      else for (const i of r.error.issues) details.push({ in: part, path: i.path.join('.'), message: i.message });
    }
    if (details.length) return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request', { details }));
    req.valid = valid;
    next();
  };
}
