import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_SIZES, activeAdv, buildQuery, dayIso, digitsInt, legacyAdminUrl, newListingFilters, newOrderFilters, nextStatuses, pageNumbers, rangeError, safeImg, toCsv, waLink } from '../src/components/admin/adminQuery.js';
import { salesGeom, sparkGeom, statusGeom } from '../src/components/admin/adminCharts.js';
import { createAdminData, localList } from '../src/components/admin/adminData.js';
import { NAV, NATIVE_SECTIONS } from '../src/components/admin/adminNav.js';

/* ---------- الفلاتر → query ---------- */
test('buildQuery: بيبعت المليان بس، والأرقام الهندية بتتحوّل، وmax/min بأسماء الطلبات', () => {
  const S = { ...newOrderFilters(), q: 'علي', status: 'new', kind: 'market', gov: '', min: '٥٠', max: '200', sort: 'total_desc' };
  assert.deepEqual(buildQuery(S, ['kind', 'gov'], 'min_total', 'max_total'), { sort: 'total_desc', status: 'new', q: 'علي', kind: 'market', min_total: 50, max_total: 200 });
});
test('buildQuery: العروض بأسماء min_price/max_price، والتاريخ "إلى" يوم بعده (نهاية مش شاملة)', () => {
  const S = { ...newListingFilters(), from: '2026-03-01', to: '2026-03-31', min: '10' };
  const q = buildQuery(S, ['category', 'cond'], 'min_price', 'max_price');
  assert.equal(q.status, 'pending'); assert.equal(q.min_price, 10);
  assert.equal(q.created_from, new Date(2026, 2, 1).toISOString());
  assert.equal(q.created_before, new Date(2026, 3, 1).toISOString());
});
test('rangeError: تواريخ أو مبالغ متعارضة', () => {
  assert.equal(rangeError({ from: '2026-02-02', to: '2026-02-01', min: '', max: '' }), 'adm.f.dateErr');
  assert.equal(rangeError({ from: '', to: '', min: '9', max: '3' }), 'adm.f.rangeErr');
  assert.equal(rangeError({ from: '', to: '', min: '3', max: '9' }), '');
});
test('digitsInt / dayIso: مدخلات غلط بترجّع null', () => {
  assert.equal(digitsInt('abc'), null); assert.equal(digitsInt('۱۲'), 12); assert.equal(dayIso('2026-13'), null);
});
test('activeAdv: بيعدّ الفلاتر المتقدّمة + الترتيب لو مش الافتراضي', () => {
  assert.equal(activeAdv({ kind: 'x', gov: '', sort: 'oldest' }, ['kind', 'gov']), 2);
});
test('حدود الصفحة: 100 للطلبات و50 للعروض', () => {
  assert.equal(Math.max(...PAGE_SIZES.orders), 100); assert.equal(Math.max(...PAGE_SIZES.listings), 50);
});
test('pageNumbers: الأولى والأخيرة والحالية وجيرانها مع …', () => {
  assert.deepEqual(pageNumbers(1, 1), [1]);
  assert.deepEqual(pageNumbers(5, 10), [1, '…', 4, 5, 6, '…', 10]);
  assert.deepEqual(pageNumbers(2, 4), [1, 2, 3, 4]);
});
test('nextStatuses: مسار الحالات', () => {
  assert.deepEqual(nextStatuses('new'), ['confirmed', 'cancelled']);
  assert.deepEqual(nextStatuses('delivered'), []);
});
test('waLink / safeImg / toCsv', () => {
  assert.equal(waLink('0100 000 0001', 'hi x'), 'https://wa.me/201000000001?text=hi%20x');
  assert.equal(safeImg('javascript:alert(1)'), ''); assert.equal(safeImg('https://res.cloudinary.com/x/y.jpg'), 'https://res.cloudinary.com/x/y.jpg');
  assert.equal(toCsv([['a', 'b,c', 'd"e']]), 'a,"b,c","d""e"');
});
test('legacyAdminUrl: الأصل على #admin/<قسم>', () => {
  assert.equal(legacyAdminUrl('store', 'https://k.test', '/'), 'https://k.test/#admin/store');
  assert.equal(legacyAdminUrl('users', 'https://k.test', 'https://old.k.test/app/'), 'https://old.k.test/app/#admin/users');
});

/* ---------- الرسومات ---------- */
test('sparkGeom: 14 نقطة، والصفر من غير دايرة، وفاضي = null', () => {
  const daily = Array.from({ length: 14 }, (_, i) => ({ d: '2026-01-' + String(i + 1).padStart(2, '0'), n: i % 2 }));
  const g = sparkGeom(daily);
  assert.equal(g.dots.length, 7); assert.equal(g.first, '01-01'); assert.equal(g.last, '01-14'); assert.match(g.line, /^M18\.0,/);
  assert.equal(sparkGeom([]), null);
});
test('statusGeom: كل الحالات + RTL بيعكس + مفيش طلبات = null', () => {
  const o = { label: (k) => k, num: String };
  assert.equal(statusGeom({}, { ...o, rtl: false }), null);
  const by = { new: 4, shipped: 2 };
  const a = statusGeom(by, { ...o, rtl: false }), b = statusGeom(by, { ...o, rtl: true });
  assert.equal(a.bars.length, 5); assert.equal(a.bars[0].height, '122.0'); assert.equal(a.bars[1].height, '0.0');
  assert.ok(+a.bars[0].cx < +a.bars[4].cx); assert.ok(+b.bars[0].cx > +b.bars[4].cx);
});
test('salesGeom: لحد 8 فئات، الاسم الطويل بيتقصّ', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ category: 'c' + i, count: 1, total: 100 - i }));
  const g = salesGeom(rows, { rtl: false, catName: () => 'x'.repeat(25), money: (v) => v + 'ج', num: String, tip: (v) => v.c });
  assert.equal(g.bars.length, 8); assert.equal(g.bars[0].short, 'x'.repeat(18) + '…'); assert.equal(salesGeom([], {}), null);
});

/* ---------- طبقة البيانات ---------- */
const ORDERS = [
  { id: 1, status: 'new', kind: 'market', gov: 'القاهرة', total: 100, name: 'أحمد', created_at: '2026-01-01T10:00:00Z' },
  { id: 2, status: 'new', kind: 'request', gov: 'الجيزة', total: 300, name: 'منى', created_at: '2026-01-02T10:00:00Z' },
  { id: 3, status: 'shipped', kind: 'market', gov: 'القاهرة', total: 200, name: 'سعيد', created_at: '2026-01-03T10:00:00Z' }
];
test('localList: فلاتر + ترتيب + meta', () => {
  const r = localList(ORDERS, { status: 'new', sort: 'total_desc', limit: 1, page: 1 }, 'orders');
  assert.deepEqual(r.data.map((x) => x.id), [2]); assert.deepEqual(r.meta, { page: 1, limit: 1, total: 2, pages: 2 });
  assert.deepEqual(localList(ORDERS, { q: '3' }, 'orders').data.map((x) => x.id), [3]); // رقم الطلب
  assert.deepEqual(localList(ORDERS, { gov: 'القاهرة', min_total: 150 }, 'orders').data.map((x) => x.id), [3]);
});
test('مسار الـ API: GET ?scope=all مع الفلاتر، والتعديل PATCH، والإحصائيات من /listings/stats', async () => {
  const calls = [];
  const api = async (m, p, o) => { calls.push([m, p, o]); return { data: m === 'GET' && p === '/listings/stats' ? { by_status: { pending: 2 } } : [], meta: { page: 1, limit: 20, total: 0, pages: 0 } }; };
  const d = createAdminData({ api, useApi: true, rpc: async () => { throw new Error('rpc ممنوع هنا'); }, rest: async () => [] });
  await d.ordersPage({ status: 'new', page: 2 });
  assert.deepEqual(calls[0], ['GET', '/orders', { query: { scope: 'all', status: 'new', page: 2 } }]);
  assert.deepEqual(await d.listingsStats(true), { by_status: { pending: 2 } });
  assert.deepEqual(calls[1], ['GET', '/listings/stats', { query: { include: 'sales' } }]);
  await d.orderUpdate(7, 'shipped'); assert.deepEqual(calls[2], ['PATCH', '/orders/7/status', { body: { status: 'shipped' } }]);
  await d.listingUpdate(5, 'approved', true); assert.deepEqual(calls[3], ['PATCH', '/listings/5/status', { body: { status: 'approved', picked_up: true } }]);
});
test('مسار RPC: الفلاتر محليًا على kitabi_admin_data (مرة واحدة بفضل الكاش) والتعديل RPC', async () => {
  const rpcs = [];
  const rpc = async (n, a) => { rpcs.push([n, a]); return n === 'kitabi_admin_data' ? { orders: ORDERS, listings: [{ id: 9, status: 'sold', category: 'novel', price: 50 }, { id: 8, status: 'pending', category: 'novel', price: 20 }] } : null; };
  const d = createAdminData({ api: async () => { throw new Error('api ممنوع هنا'); }, useApi: false, rpc, rest: async () => [] });
  assert.equal((await d.ordersPage({ status: 'new' })).meta.total, 2);
  const ls = await d.listingsStats(true);
  assert.deepEqual(ls.by_status, { pending: 1, approved: 0, reserved: 0, sold: 1, rejected: 0 });
  assert.deepEqual(ls.sales_by_category, [{ category: 'novel', count: 1, total: 50 }]);
  assert.equal(rpcs.filter((r) => r[0] === 'kitabi_admin_data').length, 1);
  await d.listingUpdate(8, null, true);
  assert.deepEqual(rpcs.at(-1), ['kitabi_admin_listing_update', { p_id: 8, p_status: null, p_picked: true }]);
  await d.orderUpdate(1, null, 90);
  assert.deepEqual(rpcs.at(-1), ['kitabi_admin_order_update', { p_id: 1, p_status: null, p_price: 90 }]);
  await d.ordersPage({}); // التعديل فضّى الكاش → قراءة جديدة
  assert.equal(rpcs.filter((r) => r[0] === 'kitabi_admin_data').length, 2);
});
test('ordersAll: بيجمع الصفحات لحد cap', async () => {
  const rows = Array.from({ length: 250 }, (_, i) => ({ id: i + 1, status: 'new', total: 1, created_at: '2026-01-01T00:00:00Z' }));
  const d = createAdminData({ api: async () => null, useApi: false, rpc: async () => ({ orders: rows, listings: [] }), rest: async () => [] });
  assert.equal((await d.ordersAll({}, 1000)).length, 250);
  assert.equal((await d.ordersAll({}, 120)).length, 120);
});
test('govs: بيترتّب عربي وبيتخزّن، والفشل = [] من غير تخزين', async () => {
  let n = 0;
  const d = createAdminData({ api: async () => null, rpc: async () => null, rest: async () => { n++; return [{ gov: 'ب' }, { gov: 'أ' }]; } });
  assert.deepEqual(await d.govs(), ['أ', 'ب']); await d.govs(); assert.equal(n, 1);
  const bad = createAdminData({ api: async () => null, rpc: async () => null, rest: async () => { throw new Error('x'); } });
  assert.deepEqual(await bad.govs(), []);
});

/* ---------- الـ nav ---------- */
test('NAV: نفس ترتيب وأقسام الأصل، والمنقول لـ Vue = overview/orders/listings', () => {
  assert.deepEqual(NAV.map((s) => s.id), ['overview', 'orders', 'listings', 'store', 'community', 'reviews', 'users', 'team', 'settings', 'audit']);
  assert.deepEqual(NAV.map((s) => s.icon), ['chart', 'box', 'tag', 'book', 'comment', 'star', 'users', 'shield', 'gear', 'info']);
  assert.deepEqual(NATIVE_SECTIONS, ['overview', 'orders', 'listings']);
});
