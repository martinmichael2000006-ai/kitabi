/* كتابي: التحقق من JWT بتاع Supabase Auth بالمفاتيح العامة (JWKS) من SUPABASE_URL/auth/v1/.well-known/jwks.json.
   بيرفض أي خوارزمية متماثلة (HS256) عن قصد.
   createTokenVerifier: verify(token) → { id, email, role, isAnonymous, exp, claims } أو AppError (بيستخدمه requireAuth والـ WebSocket).
   requireAuth: بيقرا Bearer من الـ header ويملا req.user. */
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { AppError } from '../utils/AppError.js';
import { UUID_RE } from '../services/adminAccess.js';

const ALGORITHMS = ['ES256', 'RS256', 'EdDSA']; // مفاتيح Supabase غير المتماثلة بس

// أخطاء jose اللي سببها التوكن نفسه = 401. غير كده (JWKS مش متاح...) = 503.
const TOKEN_ERROR_CODES = new Set(['ERR_JOSE_ALG_NOT_ALLOWED', 'ERR_JWKS_NO_MATCHING_KEY', 'ERR_JWKS_MULTIPLE_MATCHING_KEYS']);

function mapError(err) {
  if (err instanceof AppError) return err;
  const code = err?.code;
  if (code === 'ERR_JWT_EXPIRED') return AppError.unauthorized('Token expired', 'TOKEN_EXPIRED');
  if (typeof code === 'string' && (code.startsWith('ERR_JWT_') || code.startsWith('ERR_JWS_') || TOKEN_ERROR_CODES.has(code))) {
    return AppError.unauthorized('Invalid token', 'INVALID_TOKEN');
  }
  return new AppError(503, 'AUTH_UNAVAILABLE', 'Authentication service unavailable', { cause: err });
}

export function createTokenVerifier({ supabaseUrl, getKey, jwksTimeoutMs = 5000 } = {}) {
  const issuer = supabaseUrl ? `${supabaseUrl}/auth/v1` : null;
  let keyFn = getKey; // getKey للاختبار بس؛ الافتراضي JWKS بعيد بيتبني أول طلب

  return async function verifyToken(token) {
    try {
      if (!issuer) throw new AppError(500, 'SERVER_MISCONFIGURED', 'Server is not configured');
      if (typeof token !== 'string' || !token) throw AppError.unauthorized('Missing token', 'MISSING_TOKEN');
      keyFn ??= createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'), { timeoutDuration: jwksTimeoutMs });
      const { payload } = await jwtVerify(token, keyFn, { issuer, audience: 'authenticated', algorithms: ALGORITHMS, clockTolerance: 5 });
      // توكن مفتاح الـ anon عنده role=anon وبدون sub، فبيترفض هنا
      if (payload.role !== 'authenticated' || typeof payload.sub !== 'string' || !UUID_RE.test(payload.sub)) {
        throw AppError.unauthorized('Invalid token', 'INVALID_TOKEN');
      }
      return {
        id: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : null,
        role: payload.role,
        isAnonymous: payload.is_anonymous === true,
        exp: typeof payload.exp === 'number' ? payload.exp : null, // ثواني Unix
        claims: payload,
      };
    } catch (err) {
      throw mapError(err);
    }
  };
}

export function createRequireAuth({ verifyToken, ...opts } = {}) {
  const verify = verifyToken ?? createTokenVerifier(opts);
  return async function requireAuth(req, res, next) {
    try {
      const m = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') ?? '');
      if (!m) {
        // الإعداد الناقص أهم من التوكن الناقص: 500 مش 401
        await verify(null).catch((e) => { if (e.code === 'SERVER_MISCONFIGURED') throw e; });
        throw AppError.unauthorized('Missing or malformed Authorization header', 'MISSING_TOKEN');
      }
      req.user = await verify(m[1]);
      next();
    } catch (err) {
      next(err);
    }
  };
}
