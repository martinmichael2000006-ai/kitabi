/* PostgREST وهمي في الذاكرة للاختبار. بيطبّق القيود المهمة من supabase/migrations/0001 و0002
   (check constraints، defaults، identity) وبيدعم اللي الكود بيستخدمه: select/eq/in/not/is/ilike/gte/or/order/limit/offset/count/insert/update/delete. */
const ENUMS = {
  orderStatus: ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'],
  listingStatus: ['pending', 'approved', 'reserved', 'sold', 'rejected'],
  category: ['nov', 'self', 'sci', 'study', 'kids', 'hist', 'faith', 'other'],
};
const nowIso = () => new Date().toISOString();
const DEFAULTS = {
  kitabi_orders: () => ({ status: 'new', created_at: nowIso(), updated_at: nowIso(), kind: 'market', admin_note: null, notes: null, whatsapp: null, user_id: null }),
  kitabi_listings: () => ({ status: 'pending', created_at: nowIso(), picked_up: false, order_id: null, category: 'other', cond: 'used', author: null, descr: null, thumb: null, photo: null, photo2: null, thumb_url: null, photo_url: null, photo2_url: null, seller_uid: null }),
  kitabi_audit: () => ({ at: nowIso() }),
  kitabi_notifications: () => ({ created_at: nowIso(), read_at: null, body: null, data: null }),
};
const IDENTITY = new Set(['kitabi_orders', 'kitabi_listings', 'kitabi_audit', 'kitabi_notifications']);

function check(table, r) {
  const bad = (m) => { throw new Error(`${table}: ${m}`); };
  if (table === 'kitabi_orders') {
    if (!ENUMS.orderStatus.includes(r.status)) bad('status');
    if (!['market', 'request'].includes(r.kind)) bad('kind');
    for (const c of ['name', 'phone', 'gov', 'address', 'subtotal', 'ship_fee', 'total', 'items']) if (r[c] == null) bad(`${c} not null`);
    if (!Number.isInteger(r.subtotal) || !Number.isInteger(r.ship_fee) || r.total !== r.subtotal + r.ship_fee) bad('totals');
  }
  if (table === 'kitabi_listings') {
    if (!ENUMS.listingStatus.includes(r.status)) bad('status');
    if (!ENUMS.category.includes(r.category)) bad('category');
    if (!['new', 'used'].includes(r.cond)) bad('cond');
    if (!Number.isInteger(r.price) || r.price < 1 || r.price > 100000) bad('price');
    if (typeof r.title !== 'string' || r.title.length < 1 || r.title.length > 200) bad('title');
    if (r.descr != null && r.descr.length > 1000) bad('descr');
    for (const c of ['seller_name', 'seller_phone', 'seller_gov', 'seller_address']) if (r[c] == null) bad(`${c} not null`);
    if (typeof r.picked_up !== 'boolean') bad('picked_up');
    // نفس قيود supabase/migrations/0003
    if (r.photo == null && r.photo_url == null) bad('has_photo');
    for (const c of ['thumb_url', 'photo_url', 'photo2_url']) {
      if (r[c] != null && !(r[c].length <= 500 && /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\//.test(r[c]))) bad(c);
    }
  }
  if (table === 'kitabi_audit' && !r.action) bad('action not null');
  if (table === 'kitabi_notifications') { // نفس قيود supabase/migrations/0004
    if (!r.user_id) bad('user_id not null');
    if (!/^[a-z_]{1,40}$/.test(r.kind ?? '')) bad('kind');
    if (typeof r.title !== 'string' || r.title.length < 1 || r.title.length > 200) bad('title');
    if (r.body != null && r.body.length > 500) bad('body');
  }
}

const listOf = (v) => v.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, ''));
const likeRx = (p) => new RegExp('^' + p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'is');
function cmp(a, b) {
  const [x, y] = Number.isNaN(Number(b)) && !Number.isNaN(Date.parse(b)) ? [Date.parse(a), Date.parse(b)] : [Number(a), Number(b)];
  return x - y;
}
function matchOp(row, col, spec) {
  let neg = false;
  if (spec.startsWith('not.')) { neg = true; spec = spec.slice(4); }
  const dot = spec.indexOf('.');
  const op = spec.slice(0, dot), val = spec.slice(dot + 1), v = row[col];
  let r;
  switch (op) {
    case 'eq': r = v != null && String(v) === val; break;
    case 'is': r = val === 'null' ? v == null : String(v) === val; break;
    case 'in': r = v != null && listOf(val).includes(String(v)); break;
    case 'ilike': r = v != null && likeRx(val).test(String(v)); break;
    case 'gte': r = v != null && cmp(v, val) >= 0; break;
    case 'gt': r = v != null && cmp(v, val) > 0; break;
    case 'lte': r = v != null && cmp(v, val) <= 0; break;
    case 'lt': r = v != null && cmp(v, val) < 0; break;
    default: throw new Error('fake: unsupported op ' + op);
  }
  return neg ? !r : r;
}
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'or', 'columns']);
function filterRows(rows, params) {
  return rows.filter((row) => {
    for (const [k, v] of params) if (!RESERVED.has(k) && !matchOp(row, k, v)) return false;
    const or = params.get('or');
    if (or) {
      const parts = or.replace(/^\(|\)$/g, '').split(',');
      if (!parts.some((p) => { const i = p.indexOf('.'); return matchOp(row, p.slice(0, i), p.slice(i + 1)); })) return false;
    }
    return true;
  });
}
function project(rows, select) {
  if (!select || select === '*') return rows;
  const cols = select.split(',');
  return rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]))); // PostgREST بيرجّع null للأعمدة الفاضية
}

export function createFakePostgrest(seed = {}) {
  const tables = structuredClone(seed);
  const seq = {};
  const calls = [];
  const json = (body, status = 200, headers = {}) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

  async function fetchImpl(input, init = {}) {
    const url = new URL(String(input));
    const method = (init.method || 'GET').toUpperCase();
    const prefer = new Headers(init.headers).get('prefer') || '';
    const m = /^\/rest\/v1\/([a-z_]+)$/.exec(url.pathname);
    if (!m) return json({ message: 'not found' }, 404);
    const table = m[1];
    const rows = (tables[table] ??= []);
    const p = url.searchParams;
    calls.push({ method, table, query: url.search });
    const wantRows = prefer.includes('return=representation');
    try {
      if (method === 'GET' || method === 'HEAD') {
        const matched = filterRows(rows, p);
        const order = p.get('order');
        if (order) {
          // order=total.desc,id.desc (أكتر من عمود، زي supabase-js لما نعمل .order() مرتين)
          const keys = order.split(',').map((k) => { const [col, dir] = k.split('.'); return [col, dir === 'desc' ? -1 : 1]; });
          matched.sort((a, b) => {
            for (const [col, sign] of keys) { const d = (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * sign; if (d) return d; }
            return 0;
          });
        }
        const offset = Number(p.get('offset') || 0), limit = p.has('limit') ? Number(p.get('limit')) : Infinity;
        const page = matched.slice(offset, offset + limit);
        const headers = {};
        if (prefer.includes('count=exact')) headers['content-range'] = page.length ? `${offset}-${offset + page.length - 1}/${matched.length}` : `*/${matched.length}`;
        return method === 'HEAD' ? new Response(null, { status: 200, headers }) : json(project(page, p.get('select')), 200, headers);
      }
      if (method === 'POST') {
        const body = JSON.parse(init.body);
        const inserted = (Array.isArray(body) ? body : [body]).map((b) => {
          const row = { ...(DEFAULTS[table]?.() ?? {}), ...b };
          if (IDENTITY.has(table) && row.id == null) row.id = seq[table] = (seq[table] ?? Math.max(0, ...rows.map((r) => r.id ?? 0))) + 1;
          check(table, row);
          return row;
        });
        rows.push(...inserted);
        return wantRows ? json(project(inserted, p.get('select')), 201) : new Response(null, { status: 201 });
      }
      if (method === 'PATCH') {
        const patch = JSON.parse(init.body);
        const matched = filterRows(rows, p);
        for (const r of matched) { const next = { ...r, ...patch }; check(table, next); Object.assign(r, next); }
        return wantRows ? json(project(matched, p.get('select')), 200) : new Response(null, { status: 204 });
      }
      if (method === 'DELETE') {
        const matched = new Set(filterRows(rows, p));
        tables[table] = rows.filter((r) => !matched.has(r));
        return new Response(null, { status: 204 });
      }
    } catch (e) {
      return json({ code: '23514', message: e.message, details: null, hint: null }, 400);
    }
    return json({ message: 'unsupported' }, 405);
  }
  return { fetchImpl, tables, calls };
}
