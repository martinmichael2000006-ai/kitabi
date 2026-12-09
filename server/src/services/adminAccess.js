/* كتابي: قراءة دور المستخدم وحالة الحظر من Supabase REST بمفتاح service_role (من env بس).
   بيعكس منطق SQL: kitabi_perm(p) = موجود في kitabi_admins و (role='owner' أو p ضمن perms)،
   و kitabi_assert_ok = مفيش صف في kitabi_bans (until فاضي أو لسه ما عدّاش). */
import { AppError } from '../utils/AppError.js';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CACHE = 5000;

// نفس kitabi_perm: الـ owner يعدّي أي صلاحية، غيره لازم واحدة من المطلوبة تكون في perms
export function hasPerm(admin, perms) {
  if (!admin) return false;
  if (admin.role === 'owner') return true;
  return perms.some((p) => admin.perms.includes(p));
}

export function createAdminAccess({
  supabaseUrl,
  serviceRoleKey,
  cacheTtlMs = 30_000,
  timeoutMs = 4000,
  fetchImpl = globalThis.fetch,
  now = Date.now,
} = {}) {
  const cache = new Map(); // "a:<uid>" | "b:<uid>" -> { exp, value }

  async function rest(path) {
    if (!supabaseUrl || !serviceRoleKey) {
      throw new AppError(500, 'SERVER_MISCONFIGURED', 'Server is not configured');
    }
    // مفاتيح sb_secret_ مش JWT: بتتبعت في apikey بس. المفتاح القديم (JWT) بيتبعت في الاتنين.
    const headers = { apikey: serviceRoleKey, Accept: 'application/json' };
    if (serviceRoleKey.startsWith('eyJ')) headers.Authorization = 'Bearer ' + serviceRoleKey;
    let res;
    try {
      res = await fetchImpl(`${supabaseUrl}/rest/v1/${path}`, { headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch (cause) {
      throw new AppError(503, 'UPSTREAM_UNAVAILABLE', 'Authorization service unavailable', { cause });
    }
    if (!res.ok) {
      throw new AppError(503, 'UPSTREAM_UNAVAILABLE', 'Authorization service unavailable', {
        cause: new Error('supabase_http_' + res.status),
      });
    }
    try {
      return await res.json();
    } catch (cause) {
      throw new AppError(503, 'UPSTREAM_UNAVAILABLE', 'Authorization service unavailable', { cause });
    }
  }

  function store(key, value) {
    if (cacheTtlMs <= 0) return;
    if (cache.size >= MAX_CACHE) cache.clear();
    cache.set(key, { exp: now() + cacheTtlMs, value });
  }

  async function cached(key, load) {
    const hit = cache.get(key);
    if (hit && hit.exp > now()) return hit.value;
    const value = await load(); // الأخطاء مبتتخزّنش
    store(key, value);
    return value;
  }

  const isActiveBan = (r) => r.until == null || Date.parse(r.until) > now();

  function assertUid(uid) {
    if (!UUID_RE.test(uid)) throw new TypeError('adminAccess: uid لازم يكون UUID'); // بيمنع حقن في الاستعلام
  }

  return {
    // { role, perms } أو null لو مش أدمن
    getAdmin(uid) {
      assertUid(uid);
      return cached('a:' + uid, async () => {
        const rows = await rest(`kitabi_admins?select=role,perms&user_id=eq.${uid}&limit=1`);
        const r = Array.isArray(rows) ? rows[0] : null;
        if (!r) return null;
        return { role: typeof r.role === 'string' ? r.role : null, perms: Array.isArray(r.perms) ? r.perms : [] };
      });
    },
    isBanned(uid) {
      assertUid(uid);
      return cached('b:' + uid, async () => {
        const rows = await rest(`kitabi_bans?select=until&user_id=eq.${uid}&limit=1`);
        const r = Array.isArray(rows) ? rows[0] : null;
        if (!r) return false;
        return isActiveBan(r);
      });
    },
    // دفعة: أي من الـ uids دي محظور دلوقتي؟ بترجّع Set (بنفس شكل الـ uid اللي اتبعت). بتتجاهل الكاش في القراءة (عشان فحص الـ WebSocket
    // الدوري يشوف الحظر الجديد فورًا) وبتحدّث الكاش بالنتيجة. طلب واحد لكل 100 مستخدم. الخطأ بيترمي (503) ومبيتخزّنش.
    async bannedAmong(uids) {
      const ids = [...new Set(uids)];
      for (const uid of ids) assertUid(uid);
      const out = new Set();
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const rows = await rest(`kitabi_bans?select=user_id,until&user_id=in.(${chunk.join(',')})`);
        const active = new Set();
        for (const r of Array.isArray(rows) ? rows : []) {
          if (typeof r?.user_id === 'string' && isActiveBan(r)) active.add(r.user_id.toLowerCase());
        }
        for (const uid of chunk) {
          const banned = active.has(uid.toLowerCase());
          if (banned) out.add(uid);
          store('b:' + uid, banned);
        }
      }
      return out;
    },
  };
}
