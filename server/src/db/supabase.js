/* كتابي: عميل Supabase بمفتاح service_role (بيتخطّى RLS، فكل التحقق من الصلاحيات في الـ API).
   بيتبني أول استخدام، ولو الإعداد ناقص بيرجّع 500 SERVER_MISCONFIGURED بدل ما يوقّع الإقلاع. */
import { createClient } from '@supabase/supabase-js';
import { AppError } from '../utils/AppError.js';

export function createDb(cfg, { fetchImpl } = {}) {
  let client = null;
  return function db() {
    if (!cfg.supabaseUrl || !cfg.supabaseServiceRoleKey) {
      throw new AppError(500, 'SERVER_MISCONFIGURED', 'Server is not configured');
    }
    client ??= createClient(cfg.supabaseUrl, cfg.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: fetchImpl ? { fetch: fetchImpl } : undefined,
    });
    return client;
  };
}

// بيفك نتيجة supabase-js: أي error من قاعدة البيانات = 500 DB_ERROR (التفاصيل في اللوج بس مش للعميل)
export function unwrap({ data, error, count }) {
  if (error) {
    throw new AppError(500, 'DB_ERROR', 'Database error', {
      cause: Object.assign(new Error(error.message || 'db error'), { code: error.code, details: error.details }),
    });
  }
  return { data, count };
}
