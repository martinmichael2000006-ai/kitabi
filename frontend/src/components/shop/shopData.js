/* كتابي (المتجر): طبقة البيانات. نقل حرفي من KAPI في ../api.js للدوال اللي الصفحات التلاتة محتاجاها،
   وبنفس الأولويات الأصلية: عميل API_URL (Express) ← Supabase مباشرة ← وضع التجربة المحلي (localStorage).
   مفيش endpoints جديدة. بتاخد الـ api (services/api.js) و user() و ls من بره عشان تتختبر من غير متصفح. */

/* رسوم الشحن الافتراضية (وضع التجربة) */
const ZONES = [[40, 'القاهرة الجيزة القليوبية'], [55, 'الإسكندرية الغربية الدقهلية الشرقية المنوفية البحيرة كفر_الشيخ دمياط بورسعيد الإسماعيلية السويس الفيوم بني_سويف'],
  [75, 'المنيا أسيوط سوهاج قنا الأقصر أسوان'], [95, 'البحر_الأحمر الوادي_الجديد مطروح شمال_سيناء جنوب_سيناء']];
export const DEFAULT_FEES = [];
ZONES.forEach((z) => z[1].split(' ').forEach((n) => DEFAULT_FEES.push({ gov: n.replace(/_/g, ' '), fee: z[0] })));
const feeFor = (g) => { const f = DEFAULT_FEES.filter((x) => x.gov === g)[0]; return f ? f.fee : null; };

const bad = (m) => new Error(m);
const ok = (v) => Promise.resolve(v);
const run = (fn) => { try { return Promise.resolve(fn()); } catch (e) { return Promise.reject(e); } };

/* أعمدة العروض العامة */
const PUB = 'id,title,author,category,cond,price,descr,thumb';
const pubRow = (r) => ({ id: r.id, title: r.title, author: r.author, category: r.category, cond: r.cond, price: r.price, descr: r.descr, thumb: r.thumb || '' });
const apiPub = (r) => ({ id: r.id, title: r.title, author: r.author, category: r.category, cond: r.cond, price: r.price, descr: r.descr, thumb: r.thumb_url || r.thumb || '' });

/* بيانات التوصيل → جسم POST /orders */
function delivery(d, kind) {
  const b = { kind, name: d.p_name, phone: d.p_phone, whatsapp: d.p_whatsapp, gov: d.p_gov, address: d.p_address };
  if (d.p_notes) b.notes = d.p_notes;
  return b;
}

/* قاعدة التجربة المحلية: 3 كتب تجريبية (نفس الأصل) */
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const seedDb = () => ({
  seq: { l: 3, o: 0 }, orders: [], listings: [
    { id: 1, status: 'approved', title: '(تجريبي) العادات الذرية', author: 'جيمس كلير', category: 'self', cond: 'used', price: 120, descr: 'نسخة بحالة جيدة، من غير شخبطة.', seller_name: 'بائع تجريبي', seller_phone: '01000000000', seller_gov: 'القاهرة', seller_address: 'شارع تجريبي 1', picked_up: false, created_at: ago(5000) },
    { id: 2, status: 'approved', title: '(تجريبي) ثلاثية غرناطة', author: 'رضوى عاشور', category: 'nov', cond: 'new', price: 210, descr: 'جديدة لسه في الغلاف.', seller_name: 'بائع تجريبي', seller_phone: '01000000000', seller_gov: 'الجيزة', seller_address: 'شارع تجريبي 2', picked_up: false, created_at: ago(4000) },
    { id: 3, status: 'approved', title: '(تجريبي) مقدمة في علم النفس', author: 'مؤلف', category: 'study', cond: 'used', price: 80, descr: 'مستعمل بحالة كويسة.', seller_name: 'بائع تجريبي', seller_phone: '01000000000', seller_gov: 'الإسكندرية', seller_address: 'شارع تجريبي 3', picked_up: false, created_at: ago(3000) }]
});

export function createShopData({ api, user, ls }) {
  const LIVE = api.live, USE_API = api.useApi;
  const uid = () => { const u = user(); return u ? u.id : null; };
  const db = () => ls.get('kdb', null) || seedDb(); // التجربة: قاعدة الطلبات والعروض
  const l3 = () => ls.get('kdb3', null) || { fees: DEFAULT_FEES.map((f) => ({ gov: f.gov, fee: f.fee })), store: {}, custom: [] }; // التجربة: رسوم + تعديلات المتجر

  /* ---------- رسوم الشحن ---------- */
  const fees = () => (LIVE ? api.rest('kitabi_shipping?select=gov,fee&order=fee,gov') : ok(l3().fees));

  /* ---------- عروض سوق القرّاء ---------- */
  function listings() {
    /* GET /listings محتاج تسجيل دخول؛ الزائر بيقرا من Supabase مباشرة زي الأول */
    if (USE_API && user()) return api.apiAll('/listings', { scope: 'public' }, 4).then((rows) => rows.map(apiPub));
    if (LIVE) return api.rest('kitabi_listings?status=eq.approved&select=' + PUB + (USE_API ? ',thumb_url,photo_url,photo2_url' : '') + '&order=id.desc&limit=200').then((rows) => rows.map(apiPub));
    return ok(db().listings.filter((l) => l.status === 'approved').map(pubRow).reverse());
  }

  /* ---------- إنشاء طلب من السلة ---------- */
  function order(d) {
    if (USE_API) { const b = delivery(d, 'market'); b.listing_ids = d.p_ids; return api.api('POST', '/orders', { body: b }).then((r) => r.data); }
    if (LIVE) return api.rpc('kitabi_place_order', d);
    return run(() => {
      const D = db(), ids = d.p_ids, ls2 = D.listings.filter((l) => ids.indexOf(l.id) > -1 && l.status === 'approved');
      if (!ids.length || ls2.length !== ids.length) throw bad('unavailable');
      const fee = feeFor(d.p_gov); if (fee == null) throw bad('gov');
      const sub = ls2.reduce((a, l) => a + l.price, 0); D.seq.o++;
      D.orders.push({ id: D.seq.o, user_id: uid(), kind: 'market', status: 'new', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), name: d.p_name, phone: d.p_phone, whatsapp: d.p_whatsapp, gov: d.p_gov, address: d.p_address, notes: d.p_notes, subtotal: sub, ship_fee: fee, total: sub + fee,
        items: ls2.map((l) => ({ id: l.id, title: l.title, price: l.price, seller_name: l.seller_name, seller_phone: l.seller_phone, seller_gov: l.seller_gov, seller_address: l.seller_address })) });
      ls2.forEach((l) => { l.status = 'reserved'; l.order_id = D.seq.o; });
      ls.set('kdb', D);
      return { order_id: D.seq.o, subtotal: sub, ship_fee: fee, total: sub + fee };
    });
  }

  /* ---------- طلباتي: كل الصفحات (limit 50) عن طريق page / limit / meta.pages ---------- */
  function myOrders() {
    if (USE_API) return api.apiAll('/orders', { scope: 'mine' }, 10);
    if (LIVE) return api.rpc('kitabi_my_orders');
    return ok(db().orders.filter((o) => o.user_id === uid()).reverse().map((o) => {
      const c = {}; for (const k in o) c[k] = o[k];
      c.items = o.items.map((i) => ({ title: i.title, author: i.author, price: i.price }));
      return c;
    }));
  }

  /* ---------- المتجر: تعديلات الأدمن (سعر / متوفر / مخفي) + كتب مضافة من الأدمن ---------- */
  function loadStore() {
    const f = LIVE
      ? api.rest('kitabi_store?select=id,ref,custom,title,author,category,price,in_stock,hidden,thumb&limit=1000')
      : ok(Object.keys(l3().store).map((k) => l3().store[k]).concat(l3().custom));
    return f.then((rows) => {
      const over = {}, custom = [];
      (rows || []).forEach((r) => { if (r.custom) custom.push(r); else over[r.ref] = r; });
      return { over, custom };
    }).catch(() => ({ over: {}, custom: [] }));
  }

  /* ---------- كاش خفيف (نفس loadListings / loadFees في ../shop.js) ---------- */
  let LC = { t: 0, rows: [] }, FEES = null;
  const loadListings = (force) => {
    if (!force && LC.rows.length && Date.now() - LC.t < 30000) return Promise.resolve(LC.rows);
    return listings().then((r) => { LC = { t: Date.now(), rows: r }; return r; });
  };
  const findL = (id) => LC.rows.filter((x) => x.id === id)[0];
  const invalidate = () => { LC.t = 0; };
  const loadFees = () => {
    if (FEES) return Promise.resolve(FEES);
    return fees().then((f) => { FEES = f && f.length ? f : DEFAULT_FEES; return FEES; }).catch(() => { FEES = DEFAULT_FEES; return FEES; });
  };
  const feeOf = (gov) => { const f = (FEES || []).filter((x) => x.gov === gov)[0]; return f ? f.fee : 0; };

  return { live: LIVE, fees, listings, order, myOrders, loadStore, loadListings, findL, invalidate, loadFees, feeOf };
}
