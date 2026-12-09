/* اختبارات منطق المتجر / السلة / طلباتي (وحدات صافية، node:test من غير تبعيات).
   الكومبوننتس نفسها متتختبرش هنا (مفيش DOM في Node)؛ اتقارنت بالأصل في المتصفح لما اتبنت. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../src/services/api.js';
import { createShopData, DEFAULT_FEES } from '../src/components/shop/shopData.js';
import { createStoreCatalog, CAT_KEYS } from '../src/components/shop/storeCatalog.js';
import { createCart, keepExisting, subtotal } from '../src/components/shop/cart.js';
import { checkDelivery, readDelivery, saveInfo } from '../src/components/shop/delivery.js';
import { STEPS, stepClass, isPriced } from '../src/components/shop/orders.js';
import { digits, img, makeLs, makeMoney } from '../src/components/shop/util.js';
import { fakeStorage, fakeWin, mockFetch, LIVE_CFG, T } from './helpers.js';

const mkLs = () => { const st = fakeStorage(); return makeLs(() => st); }; // storage واحد لكل ls
const U1 = { id: 'u1', name: 'علي' };
const demoApi = () => createApi({ cfg: {}, auth: {} });
const demo = (ls = mkLs(), user = U1) => ({ ls, shop: createShopData({ api: demoApi(), user: () => user, ls }) });
const form = (o = {}) => ({ name: ' علي ', phone: '٠١٠٠٠٠٠٠٠٠٠', whatsapp: '01000000000', gov: 'القاهرة', address: 'شارع التحرير 12', notes: ' ', ...o });

/* ---------- أدوات ---------- */
test('digits: أرقام عربي وفارسي → إنجليزي', () => {
  assert.equal(digits(' ٠١٢٣٤٥٦٧٨٩ '), '0123456789');
  assert.equal(digits('۰۱۲'), '012');
  assert.equal(digits(null), '');
});

test('img: data/cloudinary بس، وغير كده فاضي', () => {
  assert.equal(img('https://res.cloudinary.com/x/a.jpg'), 'https://res.cloudinary.com/x/a.jpg');
  assert.equal(img('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  assert.equal(img('https://evil.com/a.jpg'), '');
  assert.equal(img(''), '');
});

test('money: رقم + العملة', () => assert.equal(makeMoney((n) => 'N' + n, T)(120), 'N120 cur'));

test('makeLs: json + قيمة افتراضية', () => {
  const ls = mkLs(); assert.equal(ls.get('a', 5), 5); ls.set('a', { x: 1 }); assert.deepEqual(ls.get('a'), { x: 1 });
});

/* ---------- بيانات التوصيل ---------- */
test('readDelivery: trim + digits + notes فاضي = null', () => {
  const d = readDelivery(form());
  assert.deepEqual(d, { p_name: 'علي', p_phone: '01000000000', p_whatsapp: '01000000000', p_gov: 'القاهرة', p_address: 'شارع التحرير 12', p_notes: null });
});

test('checkDelivery: نفس ترتيب الرسائل الأصلي', () => {
  const ok = readDelivery(form());
  assert.equal(checkDelivery(ok, T), '');
  assert.equal(checkDelivery({ ...ok, p_name: 'ع' }, T), 'form.e.name');
  assert.equal(checkDelivery({ ...ok, p_phone: '12' }, T), 'form.e.phone');
  assert.equal(checkDelivery({ ...ok, p_whatsapp: 'abc' }, T), 'form.e.wa');
  assert.equal(checkDelivery({ ...ok, p_gov: '' }, T), 'form.e.gov');
  assert.equal(checkDelivery({ ...ok, p_address: 'قصير' }, T), 'form.e.address');
  assert.equal(checkDelivery({ ...ok, p_name: 'ع', p_phone: '1' }, T), 'form.e.name'); // أول خطأ بس
});

test('saveInfo: بيحفظ بيانات العميل في kinfo من غير الملاحظات', () => {
  const ls = mkLs(); saveInfo(ls, { ...readDelivery(form()), p_notes: 'x' });
  assert.deepEqual(ls.get('kinfo'), { name: 'علي', phone: '01000000000', whatsapp: '01000000000', gov: 'القاهرة', address: 'شارع التحرير 12' });
});

/* ---------- السلة ---------- */
test('السلة: إضافة مرة واحدة، شيل، ومفتاح kc الأصلي', () => {
  const ls = mkLs(), seen = []; const c = createCart(ls, (x) => seen.push(x.length));
  assert.equal(c.add({ id: 1, title: 'أ', price: 10, extra: 1 }), true);
  assert.equal(c.add({ id: 1, title: 'أ', price: 10 }), false);
  c.add({ id: 2, title: 'ب', price: 20 });
  assert.deepEqual(ls.get('kc'), [{ id: 1, title: 'أ', price: 10 }, { id: 2, title: 'ب', price: 20 }]);
  c.remove('1'); assert.deepEqual(c.get().map((x) => x.id), [2]); // remove بيقبل نص (زي dataset)
  c.clear(); assert.deepEqual(c.get(), []); assert.deepEqual(seen, [1, 2, 1, 0]);
});

test('keepExisting + subtotal: بيستبعد الكتب المتباعة ويحسب من سعر السوق الحالي', () => {
  const rows = [{ id: 1, price: 100 }, { id: 3, price: 50 }], find = (id) => rows.filter((r) => r.id === id)[0];
  const cart = [{ id: 1, price: 1 }, { id: 2, price: 1 }, { id: 3, price: 1 }];
  const kept = keepExisting(cart, find);
  assert.deepEqual(kept.map((x) => x.id), [1, 3]);
  assert.equal(subtotal(kept, find), 150);
});

/* ---------- كتالوج المتجر ---------- */
const KB = [['Alpha', 'Ann', 'nov', 'A1', '111'], ['Beta', 'Bob', 'sci', 'B1', '222'], ['Gamma', 'Cy', 'nov', 'C1', '333'], ['كتاب', 'مؤلف', 'hist', 'D1', '444']];

test('storeInfo: الغلاف والبدائل من الأيزبن، ومن غير تعديلات = من غير سعر ومتوفر', () => {
  const s = createStoreCatalog(KB).storeInfo(0);
  assert.equal(s.cover, 'covers/111.jpg');
  assert.equal(s.fallback, 'https://covers.openlibrary.org/b/isbn/111-M.jpg?default=false|https://m.media-amazon.com/images/I/A1.jpg');
  assert.equal(s.price, null); assert.equal(s.inStock, true); assert.equal(s.hidden, false);
  assert.equal(createStoreCatalog(KB).storeInfo(99), null);
});

test('تعديلات الأدمن: سعر / نفد / مخفي + كتاب مضاف (idx >= 1000)', () => {
  const c = createStoreCatalog(KB);
  c.setOverrides({ 111: { price: '90', in_stock: false }, 222: { hidden: true } }, [{ id: 5, title: 'مضاف', category: null, price: 30, thumb: 'x' }]);
  assert.equal(c.storeInfo(0).price, 90); assert.equal(c.storeInfo(0).inStock, false);
  const list = c.storeList();
  assert.deepEqual(list.map((s) => s.idx), [0, 2, 3, 1005]); // 1 (Beta) مخفي
  const add = c.storeInfo(1005); assert.equal(add.cat, 'other'); assert.equal(add.custom, true); assert.equal(add.cover, 'x'); assert.equal(add.fallback, '');
});

test('filterSort: فئة + بحث (عنوان/مؤلف) + ترتيب بالسعر والكتب من غير سعر في الآخر', () => {
  const c = createStoreCatalog(KB);
  c.setOverrides({ 111: { price: 50 }, 333: { price: 20 } }, []);
  const all = c.storeList(), f = (o) => c.filterSort(all, { cat: '', q: '', sort: 'def', ...o }).map((s) => s.idx);
  assert.deepEqual(f({}), [0, 1, 2, 3]);
  assert.deepEqual(f({ cat: 'nov' }), [0, 2]);
  assert.deepEqual(f({ q: 'bob' }), [1]);
  assert.deepEqual(f({ q: 'مؤلف' }), [3]);
  assert.deepEqual(f({ sort: 'low' }), [2, 0, 1, 3]);
  assert.deepEqual(f({ sort: 'high' }), [0, 2, 1, 3]);
  assert.equal(CAT_KEYS.length, 8);
});

/* ---------- طلباتي (منطق العرض) ---------- */
test('stepClass: اللي فاتت done والحالية now', () => {
  assert.deepEqual(STEPS.map((_, i) => stepClass('shipped', i)), ['done', 'done', 'now', '']);
  assert.deepEqual(STEPS.map((_, i) => stepClass('new', i)), ['now', '', '', '']);
});

test('isPriced: طلب كتالوج من غير سعر = "السعر بعد التأكيد"', () => {
  assert.equal(isPriced({ kind: 'request', subtotal: 0 }), false);
  assert.equal(isPriced({ kind: 'request', subtotal: 90 }), true);
  assert.equal(isPriced({ kind: 'market', subtotal: 0 }), true);
});

/* ---------- طبقة البيانات: وضع التجربة ---------- */
test('تجربة: العروض المعتمدة بس + الرسوم الافتراضية', async () => {
  const { shop } = demo();
  assert.equal(shop.live, false);
  const l = await shop.listings(); assert.equal(l.length, 3); assert.equal(l[0].id, 3); // الأحدث الأول (reverse)
  assert.deepEqual(await shop.fees(), DEFAULT_FEES.map((f) => ({ gov: f.gov, fee: f.fee })));
  assert.equal(DEFAULT_FEES.find((f) => f.gov === 'القاهرة').fee, 40);
});

test('تجربة: طلب → حجز العرض + إجمالي + ظهور في طلباتي للمستخدم ده بس', async () => {
  const { ls, shop } = demo();
  const d = { ...readDelivery(form()), p_ids: [1, 3] };
  assert.deepEqual(await shop.order(d), { order_id: 1, subtotal: 200, ship_fee: 40, total: 240 });
  assert.deepEqual((await shop.listings()).map((x) => x.id), [2]); // 1 و 3 اتحجزوا
  const mine = await shop.myOrders(); assert.equal(mine.length, 1);
  assert.equal(mine[0].status, 'new'); assert.equal(mine[0].total, 240);
  assert.deepEqual(mine[0].items, [{ title: '(تجريبي) العادات الذرية', author: undefined, price: 120 }, { title: '(تجريبي) مقدمة في علم النفس', author: undefined, price: 80 }]);
  assert.equal(mine[0].items[0].seller_phone, undefined); // بيانات البائع ما بتتعرضش للمشتري
  assert.equal((await demo(ls, { id: 'u2' }).shop.myOrders()).length, 0);
});

test('تجربة: أخطاء الطلب (كتاب اتباع / سلة فاضية / محافظة غلط)', async () => {
  const { shop } = demo(), d = readDelivery(form());
  await assert.rejects(shop.order({ ...d, p_ids: [99] }), { message: 'unavailable' });
  await assert.rejects(shop.order({ ...d, p_ids: [] }), { message: 'unavailable' });
  await assert.rejects(shop.order({ ...d, p_gov: 'نيويورك', p_ids: [1] }), { message: 'gov' });
  await shop.order({ ...d, p_ids: [1] });
  await assert.rejects(shop.order({ ...d, p_ids: [1] }), { message: 'unavailable' }); // اتحجز قبل كده
});

test('تجربة: loadStore بيقسم التعديلات والكتب المضافة', async () => {
  const ls = mkLs(); ls.set('kdb3', { fees: [], store: { 111: { ref: '111', price: 77, custom: false } }, custom: [{ id: 2, ref: 'c2', custom: true, title: 't' }] });
  const r = await demo(ls).shop.loadStore();
  assert.equal(r.over['111'].price, 77); assert.equal(r.custom.length, 1);
});

test('كاش: loadListings 30 ثانية، force بيتخطاه، invalidate بيصفّره، findL', async () => {
  let n = 0;
  const api = { live: true, useApi: false, rest: async () => { n++; return [{ id: 5, price: 1 }]; } };
  const shop = createShopData({ api, user: () => null, ls: mkLs() });
  await shop.loadListings(false); await shop.loadListings(false); assert.equal(n, 1); assert.equal(shop.findL(5).id, 5);
  await shop.loadListings(true); assert.equal(n, 2); // force
  shop.invalidate(); await shop.loadListings(false); assert.equal(n, 3); // بعد invalidate
  assert.equal(shop.findL(99), undefined);
});

test('loadFees: بيرجع للافتراضي لو الرد فاضي أو فشل، وfeeOf', async () => {
  const mk = (rest) => createShopData({ api: { live: true, useApi: false, rest }, user: () => null, ls: mkLs() });
  const a = mk(async () => []); assert.equal(await a.loadFees(), DEFAULT_FEES); assert.equal(a.feeOf('القاهرة'), 40); assert.equal(a.feeOf('؟'), 0);
  const b = mk(async () => { throw new Error('x'); }); assert.equal(await b.loadFees(), DEFAULT_FEES);
  const c = mk(async () => [{ gov: 'س', fee: 9 }]); await c.loadFees(); assert.equal(c.feeOf('س'), 9);
});

/* ---------- طبقة البيانات: Express API (API_URL) ---------- */
const live = (routes, tk = 'TK') => {
  const f = mockFetch(routes);
  const api = createApi({ cfg: LIVE_CFG, auth: { token: async () => tk, rpc: async () => 'rpc', http: async (m, p) => m + ' ' + p }, win: fakeWin({ fetch: f }) });
  return { f, shop: createShopData({ api, user: () => U1, ls: mkLs() }) };
};

test('API: طلب = POST /orders بنفس الحقول (kind=market + listing_ids) وبيرجع data', async () => {
  const { f, shop } = live([[/POST .*\/api\/v1\/orders/, () => ({ json: { data: { order_id: 7, total: 240 } } })]]);
  const d = { ...readDelivery(form({ notes: 'اتصل بيا' })), p_ids: [1, 3] };
  assert.deepEqual(await shop.order(d), { order_id: 7, total: 240 });
  assert.equal(f.calls[0].url, 'https://api.test/api/v1/orders');
  assert.deepEqual(f.calls[0].body, { kind: 'market', name: 'علي', phone: '01000000000', whatsapp: '01000000000', gov: 'القاهرة', address: 'شارع التحرير 12', notes: 'اتصل بيا', listing_ids: [1, 3] });
  assert.equal(f.calls[0].headers.Authorization, 'Bearer TK');
});

test('API: كتاب اتباع (409) → e.message = unavailable', async () => {
  const { shop } = live([[/POST/, () => ({ status: 409, json: { error: { code: 'LISTING_UNAVAILABLE', message: 'gone' } } })]]);
  await assert.rejects(shop.order({ ...readDelivery(form()), p_ids: [1] }), { message: 'unavailable', status: 409 });
});

test('API: طلباتي بتمشي على كل الصفحات (page / limit=50 / meta.pages) ومعاها scope=mine', async () => {
  const { f, shop } = live([[/GET .*\/orders\?/, (r) => {
    const p = +new URL(r.url).searchParams.get('page');
    return { json: { data: [{ id: p * 10 }, { id: p * 10 + 1 }], meta: { page: p, limit: 50, total: 4, pages: 2 } } };
  }]]);
  assert.deepEqual((await shop.myOrders()).map((o) => o.id), [10, 11, 20, 21]);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].url, 'https://api.test/api/v1/orders?scope=mine&page=1&limit=50');
  assert.equal(f.calls[1].url, 'https://api.test/api/v1/orders?scope=mine&page=2&limit=50');
});

test('API: طلباتي بتقف عند 10 صفحات كحد أقصى', async () => {
  const { f, shop } = live([[/GET/, () => ({ json: { data: [{ id: 1 }], meta: { pages: 99 } } })]]);
  assert.equal((await shop.myOrders()).length, 10); assert.equal(f.calls.length, 10);
});

test('API: عروض السوق للمسجّل من /listings?scope=public وبتتحوّل thumb_url → thumb', async () => {
  const { f, shop } = live([[/GET .*\/listings/, () => ({ json: { data: [{ id: 1, title: 't', price: 5, thumb_url: 'u', thumb: 'old' }], meta: { pages: 1 } } })]]);
  assert.deepEqual(await shop.listings(), [{ id: 1, title: 't', author: undefined, category: undefined, cond: undefined, price: 5, descr: undefined, thumb: 'u' }]);
  assert.match(f.calls[0].url, /\/api\/v1\/listings\?scope=public&page=1&limit=50$/);
});

test('Supabase مباشر (من غير API_URL): rest للعروض والرسوم، rpc للطلب وطلباتي', async () => {
  const calls = [], api = { live: true, useApi: false, rest: async (p) => { calls.push(p); return []; }, rpc: async (n, a) => { calls.push(n); return { n, a }; } };
  const shop = createShopData({ api, user: () => U1, ls: mkLs() });
  await shop.listings(); await shop.fees(); await shop.loadStore();
  assert.equal((await shop.order({ p_ids: [1] })).n, 'kitabi_place_order'); assert.equal((await shop.myOrders()).n, 'kitabi_my_orders');
  assert.match(calls[0], /^kitabi_listings\?status=eq\.approved&select=id,title,author,category,cond,price,descr,thumb&order=id\.desc&limit=200$/);
  assert.equal(calls[1], 'kitabi_shipping?select=gov,fee&order=fee,gov');
  assert.match(calls[2], /^kitabi_store\?select=/);
});

test('API + زائر (من غير user): العروض من Supabase مباشرة مش من Express', async () => {
  const calls = [], f = mockFetch([]);
  const api = createApi({ cfg: LIVE_CFG, auth: { token: async () => 'T', rpc: async () => 0, http: async (m, p) => { calls.push(p); return []; } }, win: fakeWin({ fetch: f }) });
  await createShopData({ api, user: () => null, ls: mkLs() }).listings();
  assert.equal(f.calls.length, 0); assert.match(calls[0], /thumb_url,photo_url,photo2_url/);
});
