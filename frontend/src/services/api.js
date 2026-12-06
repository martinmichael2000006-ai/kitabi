/* كتابي: طبقة الـ API. نقل حرفي لسلوك ../api.js:
   - api(): عميل Express على API_URL (/api/v1)، التوكن Bearer من auth.token (بيتجدّد لوحده)، وكل الأخطاء بتتحوّل لـ Error واحد:
     e.code / e.status / e.apiMessage / e.details، و e.message = الكود القصير القديم (unavailable / too_many / gov...) عشان friendly() يفضل شغّال.
   - rest()/rpc(): Supabase مباشرة (PostgREST) بتوكن المستخدم.
   - useApi: لو API_URL فاضي أو وضع التجربة، الصفحات الجاية هتفضل على Supabase/المحلي زي القديم (دي بتتحدد في طبقات البيانات في المراحل الجاية).
   دوال البيانات الخاصة بكل صفحة (KAPI.admin / listings / orders ...) مش هنا: بتتنقل مع صفحاتها. */
const CODE_MSG = {
  LISTING_UNAVAILABLE: 'unavailable', UNAVAILABLE: 'unavailable', TOO_MANY_ORDERS: 'too_many', TOO_MANY_LISTINGS: 'too_many', RATE_LIMITED: 'too_many', INVALID_GOV: 'gov',
  BANNED: 'banned', FORBIDDEN: 'forbidden', ORDER_NOT_FOUND: 'not_found', LISTING_NOT_FOUND: 'not_found', ORDER_FINAL: 'final', MISSING_TOKEN: 'login', INVALID_TOKEN: 'login', UNAUTHORIZED: 'login',
  TOKEN_EXPIRED: 'JWT expired', INVALID_PHOTO_URL: 'photo', NO_FILE: 'photo', UNEXPECTED_FILE: 'photo', BAD_UPLOAD: 'photo', FILE_TOO_LARGE: 'photo', UNSUPPORTED_MEDIA_TYPE: 'photo', NETWORK_ERROR: 'Failed to fetch'
};
const FIELD_MSG = {
  name: 'name', phone: 'phone', whatsapp: 'whatsapp', gov: 'gov', address: 'address', title: 'title', price: 'price', seller_name: 'seller_name', seller_phone: 'seller_phone',
  seller_gov: 'seller_gov', seller_address: 'seller_address', photo_url: 'photo', photo2_url: 'photo', listing_ids: 'empty_cart', status: 'status', cond: 'cond'
};

export function apiErr(status, code, message, details) {
  let m = CODE_MSG[code];
  if (!m && code === 'VALIDATION_ERROR' && details && details[0]) m = FIELD_MSG[String(details[0].path || '').split('.')[0]];
  const e = new Error(m || message || ('HTTP ' + status));
  e.status = status; e.code = code; e.apiMessage = message; e.details = details || null;
  return e;
}

export function qs(o) {
  const a = [];
  for (const k in (o || {})) if (o[k] != null && o[k] !== '') a.push(encodeURIComponent(k) + '=' + encodeURIComponent(o[k]));
  return a.length ? '?' + a.join('&') : '';
}

export function createApi({ cfg = {}, auth, win = globalThis } = {}) {
  const LIVE = !!(cfg.SUPABASE_URL && cfg.SUPABASE_KEY);
  const API = String(cfg.API_URL || cfg.API_BASE || '').replace(/\/+$/, '');
  const USE_API = LIVE && !!API;

  /* api('POST', '/orders', { body }) | api('GET', '/orders', { query }) | api('POST', '/uploads/image', { form }) → JSON الرد كامل ({data, meta}) */
  function api(method, path, o) {
    o = o || {};
    return auth.token().then((tk) => {
      if (!tk) throw apiErr(401, 'MISSING_TOKEN', 'Authentication required');
      const h = { Authorization: 'Bearer ' + tk };
      let body;
      if (o.form) body = o.form; else if (o.body !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(o.body); }
      return win.fetch(API + '/api/v1' + path + qs(o.query), { method, headers: h, body }).catch(() => { throw apiErr(0, 'NETWORK_ERROR', 'Failed to fetch'); });
    }).then((r) => r.text().then((txt) => {
      let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { }
      if (r.ok) return j;
      const er = j && j.error;
      throw apiErr(r.status, (er && er.code) || 'HTTP_' + r.status, (er && er.message) || ('HTTP ' + r.status), er && er.details);
    }));
  }
  /* كل الصفحات (limit 50) لحد maxPages */
  function apiAll(path, query, maxPages) {
    let out = [];
    function next(p) {
      const q = {}; for (const k in query) q[k] = query[k]; q.page = p; q.limit = 50;
      return api('GET', path, { query: q }).then((r) => {
        out = out.concat((r && r.data) || []);
        return p < (r && r.meta ? r.meta.pages : 1) && p < maxPages ? next(p + 1) : out;
      });
    }
    return next(1);
  }

  return {
    live: LIVE, useApi: USE_API, base: API,
    api, apiAll,
    rpc: (name, args) => auth.rpc(name, args || {}),
    rest: (p) => auth.http('GET', '/rest/v1/' + p)
  };
}
