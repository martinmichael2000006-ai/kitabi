/* كتابي: بديل kitabi_assert_ok للـ API. الـ API بيكلّم Supabase بـ service_role فـ auth.uid() بيبقى null
   جوه الـ RPC، يعني فحص الحظر اللي في SQL مش هيشتغل. حطّه بعد requireAuth على أي مسار كتابة. */
import { AppError } from '../utils/AppError.js';

export function createRequireNotBanned(access) {
  return async function requireNotBanned(req, res, next) {
    try {
      if (!req.user?.id) throw AppError.unauthorized('Authentication required', 'UNAUTHORIZED');
      if (await access.isBanned(req.user.id)) throw AppError.forbidden('Account is banned', 'BANNED');
      next();
    } catch (err) {
      next(err);
    }
  };
}
