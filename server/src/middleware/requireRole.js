/* كتابي: requireRole(...perms). لازم ييجي بعد requireAuth.
   بنفس منطق kitabi_perm: الـ owner يعدّي أي حاجة، وغيره لازم واحدة من الصلاحيات المطلوبة تكون في perms
   (orders listings catalog community reviews users settings team audit).
   requireRole('owner') لـ owner بس (لأن perms بتاعته فاضية). لو نجح: req.admin = { role, perms }.
   لو Supabase مش متاح بيرجّع 503 (بيقفل مش بيفتح). */
import { AppError } from '../utils/AppError.js';
import { hasPerm } from '../services/adminAccess.js';

export function createRequireRole(access) {
  return function requireRole(...perms) {
    if (perms.length === 0 || perms.some((p) => typeof p !== 'string' || !p)) {
      throw new TypeError('requireRole: لازم صلاحية واحدة على الأقل (نص)');
    }
    return async function requireRoleMiddleware(req, res, next) {
      try {
        if (!req.user?.id) throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
        const admin = await access.getAdmin(req.user.id);
        if (!hasPerm(admin, perms)) throw AppError.forbidden('Insufficient permissions', 'FORBIDDEN');
        req.admin = admin;
        next();
      } catch (err) {
        next(err);
      }
    };
  };
}
