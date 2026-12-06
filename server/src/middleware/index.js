/* كتابي: بيبني كل الـ middleware من الإعدادات في مكان واحد. */
import { createAdminAccess } from '../services/adminAccess.js';
import { createRequireAuth, createTokenVerifier } from './requireAuth.js';
import { createRequireRole } from './requireRole.js';
import { createRequireNotBanned } from './requireNotBanned.js';
import { createLimiters } from './rateLimit.js';
import { createCors } from './cors.js';
import { createHelmet } from './security.js';

export function createMiddleware(cfg, overrides = {}) {
  const access =
    overrides.access ??
    createAdminAccess({
      supabaseUrl: cfg.supabaseUrl,
      serviceRoleKey: cfg.supabaseServiceRoleKey,
      cacheTtlMs: cfg.adminCacheTtlMs,
      fetchImpl: overrides.fetchImpl,
    });
  const verifyToken = createTokenVerifier({ supabaseUrl: cfg.supabaseUrl, getKey: overrides.getKey });
  return {
    access, // للـ controllers اللي محتاجة تعرف دور المستخدم جوه الـ handler
    helmet: createHelmet(),
    cors: createCors(cfg.corsOrigins),
    ...createLimiters(cfg.rateLimit),
    verifyToken, // بيستخدمه الـ WebSocket كمان
    requireAuth: createRequireAuth({ verifyToken }),
    requireRole: createRequireRole(access),
    requireNotBanned: createRequireNotBanned(access),
  };
}
