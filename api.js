/* كتابي: طبقة البيانات (KAPI). بتكلّم Supabase لو config.js متملي، وإلا "وضع تجربة" محلي على جهاز الزائر.
   كل الدوال بترجّع Promise. الأخطاء بتترمي برسالة كود قصير (زي login / forbidden) والواجهة بتترجمها. */
(function () {
'use strict';
var CFG = window.KITABI_CONFIG || {}, LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY);
var lsGet = KU.lsGet, lsSet = KU.lsSet;
function uid() { return KA.user ? KA.user.id : null; }
function bad(m) { return new Error(m); }
function rpc(n, a) { return KA.rpc(n, a || {}); }
function rest(p) { return KA.http('GET', '/rest/v1/' + p); }

/* ===================== عميل الـ API الجديد (config.API_URL) =====================
   الطلبات والإعلانات ورفع الصور بتروح لـ Express على Render بدل Supabase RPC. التوكن = KA.token (بيتجدّد لوحده) كـ Bearer.
   لو API_URL فاضي (أو وضع التجربة) كل حاجة بتفضل زي ما كانت. كل الأخطاء بتتحوّل لـ Error واحد: e.code / e.status / e.apiMessage / e.details (من {error:{code,message,details}})،
   و e.message = الكود القصير القديم (unavailable / too_many / gov...) عشان U.friendly والواجهة يفضلوا شغالين. */
var API = String(CFG.API_URL || CFG.API_BASE || '').replace(/\/+$/, ''), USE_API = LIVE && !!API;
var CODE_MSG = { LISTING_UNAVAILABLE: 'unavailable', UNAVAILABLE: 'unavailable', TOO_MANY_ORDERS: 'too_many', TOO_MANY_LISTINGS: 'too_many', RATE_LIMITED: 'too_many', INVALID_GOV: 'gov',
  BANNED: 'banned', FORBIDDEN: 'forbidden', ORDER_NOT_FOUND: 'not_found', LISTING_NOT_FOUND: 'not_found', ORDER_FINAL: 'final', MISSING_TOKEN: 'login', INVALID_TOKEN: 'login', UNAUTHORIZED: 'login',
  TOKEN_EXPIRED: 'JWT expired', INVALID_PHOTO_URL: 'photo', NO_FILE: 'photo', UNEXPECTED_FILE: 'photo', BAD_UPLOAD: 'photo', FILE_TOO_LARGE: 'photo', UNSUPPORTED_MEDIA_TYPE: 'photo', NETWORK_ERROR: 'Failed to fetch' };
var FIELD_MSG = { name: 'name', phone: 'phone', whatsapp: 'whatsapp', gov: 'gov', address: 'address', title: 'title', price: 'price', seller_name: 'seller_name', seller_phone: 'seller_phone',
  seller_gov: 'seller_gov', seller_address: 'seller_address', photo_url: 'photo', photo2_url: 'photo', listing_ids: 'empty_cart', status: 'status', cond: 'cond' };
function apiErr(status, code, message, details) {
  var m = CODE_MSG[code];
  if (!m && code === 'VALIDATION_ERROR' && details && details[0]) m = FIELD_MSG[String(details[0].path || '').split('.')[0]];
  var e = new Error(m || message || ('HTTP ' + status)); e.status = status; e.code = code; e.apiMessage = message; e.details = details || null; return e;
}
function qs(o) { var a = []; for (var k in (o || {})) if (o[k] != null && o[k] !== '') a.push(encodeURIComponent(k) + '=' + encodeURIComponent(o[k])); return a.length ? '?' + a.join('&') : ''; }
/* api('POST', '/orders', { body }) | api('GET', '/orders', { query }) | api('POST', '/uploads/image', { form }) → JSON الرد كامل ({data, meta}) */
function api(method, path, o) {
  o = o || {};
  return KA.token().then(function (tk) {
    if (!tk) throw apiErr(401, 'MISSING_TOKEN', 'Authentication required');
    var h = { Authorization: 'Bearer ' + tk }, body;
    if (o.form) body = o.form; else if (o.body !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(o.body); }
    return fetch(API + '/api/v1' + path + qs(o.query), { method: method, headers: h, body: body }).catch(function () { throw apiErr(0, 'NETWORK_ERROR', 'Failed to fetch'); });
  }).then(function (r) {
    return r.text().then(function (t) {
      var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
      if (r.ok) return j;
      var er = j && j.error;
      throw apiErr(r.status, (er && er.code) || 'HTTP_' + r.status, (er && er.message) || ('HTTP ' + r.status), er && er.details);
    });
  });
}
/* كل الصفحات (limit 50) لحد maxPages */
function apiAll(path, query, maxPages) {
  var out = [];
  function next(p) {
    var q = {}; for (var k in query) q[k] = query[k]; q.page = p; q.limit = 50;
    return api('GET', path, { query: q }).then(function (r) { out = out.concat(r.data || []); return p < (r.meta ? r.meta.pages : 1) && p < maxPages ? next(p + 1) : out; });
  }
  return next(1);
}
function dataUriBlob(u) {
  var m = /^data:([a-z\/+-]+);base64,(.+)$/i.exec(u || ''); if (!m) throw bad('photo');
  var bin = atob(m[2]), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: m[1] });
}
function now() { return new Date().toISOString(); }
function clip(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }
function ago(min) { return new Date(Date.now() - min * 60000).toISOString(); }

var ZONES = [[40, 'القاهرة الجيزة القليوبية'], [55, 'الإسكندرية الغربية الدقهلية الشرقية المنوفية البحيرة كفر_الشيخ دمياط بورسعيد الإسماعيلية السويس الفيوم بني_سويف'],
  [75, 'المنيا أسيوط سوهاج قنا الأقصر أسوان'], [95, 'البحر_الأحمر الوادي_الجديد مطروح شمال_سيناء جنوب_سيناء']];
var DEFAULT_FEES = []; ZONES.forEach(function (z) { z[1].split(' ').forEach(function (n) { DEFAULT_FEES.push({ gov: n.replace(/_/g, ' '), fee: z[0] }); }); });
function feeFor(g) { var f = DEFAULT_FEES.filter(function (x) { return x.gov === g; })[0]; return f ? f.fee : null; }

/* ===================== قاعدة التجربة المحلية ===================== */
var LDB = lsGet('kdb', null) || {
  seq: { l: 3, o: 0 }, orders: [], listings: [
    { id: 1, status: 'approved', title: '(تجريبي) العادات الذرية', author: 'جيمس كلير', category: 'self', cond: 'used', price: 120, descr: 'نسخة بحالة جيدة، من غير شخبطة.', seller_name: 'بائع تجريبي', seller_phone: '01000000000', seller_gov: 'القاهرة', seller_address: 'شارع تجريبي 1', picked_up: false, created_at: ago(5000) },
    { id: 2, status: 'approved', title: '(تجريبي) ثلاثية غرناطة', author: 'رضوى عاشور', category: 'nov', cond: 'new', price: 210, descr: 'جديدة لسه في الغلاف.', seller_name: 'بائع تجريبي', seller_phone: '01000000000', seller_gov: 'الجيزة', seller_address: 'شارع تجريبي 2', picked_up: false, created_at: ago(4000) },
    { id: 3, status: 'approved', title: '(تجريبي) مقدمة في علم النفس', author: 'مؤلف', category: 'study', cond: 'used', price: 80, descr: 'مستعمل بحالة كويسة.', seller_name: 'بائع تجريبي', seller_phone: '01000000000', seller_gov: 'الإسكندرية', seller_address: 'شارع تجريبي 3', picked_up: false, created_at: ago(3000) }]
};
function lsave() { lsSet('kdb', LDB); }

var L3 = lsGet('kdb3', null);
if (!L3) {
  var U = { sara: 'u_sara', omar: 'u_omar', nour: 'u_nour', karim: 'u_karim', yas: 'u_yas', huda: 'u_huda' };
  L3 = {
    seq: { p: 6, c: 7, r: 0, a: 0 },
    profiles: {}, shelves: {}, likes: [], reports: [], store: {}, custom: [], bans: {}, audit: [],
    team: [{ user_id: 'demo-admin', email: 'admin@demo', role: 'owner', perms: [], created_at: ago(9999) }],
    settings: { announcement: { active: false, kind: 'info', text: { ar: '', en: '', fr: '' } }, contact: { whatsapp: '', email: '' } },
    fees: DEFAULT_FEES.map(function (f) { return { gov: f.gov, fee: f.fee }; }),
    posts: [
      { id: 6, created_at: ago(5), user_id: U.huda, user_name: 'هدى ف.', book_key: null, title: 'قواعد الإملاء المبسّطة', rating: 4, body: 'ملخص خفيف وسهل. حليت التمارين في يومين وغلطاتي في الهمزة قلّت جدًا.', status: 'ok' },
      { id: 5, created_at: ago(60), user_id: U.karim, user_name: 'كريم ط.', book_key: 'f1', title: 'كليلة ودمنة', rating: 4, body: 'قريته من المكتبة المجانية. الحكايات قصيرة والعبرة بتوصل من غير وعظ.', status: 'ok' },
      { id: 4, created_at: ago(180), user_id: U.yas, user_name: 'ياسمين ك.', book_key: null, title: 'ثلاثية غرناطة', rating: 5, body: 'رواية بتخليك تعيش الفترة. خدت وقت في أول 50 صفحة وبعدها مقدرتش أسيبها.', status: 'ok' },
      { id: 3, created_at: ago(1500), user_id: U.nour, user_name: 'نور ع.', book_key: 'f2', title: 'مقدمة ابن خلدون', rating: 5, body: 'فكرة العصبية ودورة الدول لسه مفيدة لفهم التاريخ. اقرا الفصول بالتدريج مش مرة واحدة.', status: 'ok' },
      { id: 2, created_at: ago(2900), user_id: U.omar, user_name: 'عمر ح.', book_key: null, title: 'يوتوبيا', rating: 4, body: 'رواية بتخليك تفكر في الفجوة بين الطبقات. النهاية صادمة ومستاهلة، بس الإيقاع بطيء في النص.', status: 'ok' },
      { id: 1, created_at: ago(4300), user_id: U.sara, user_name: 'سارة م.', book_key: null, title: 'العادات الذرية', rating: 5, body: 'استفدت إن التغيير الصغير كل يوم أهم من القرار الكبير. بدأت أربط العادة الجديدة بعادة قديمة وفرق معايا بسرعة.', status: 'ok' }],
    comments: [
      { id: 1, post_id: 1, created_at: ago(4200), user_id: U.omar, user_name: 'عمر ح.', body: 'فكرة ربط العادات جامدة.', status: 'ok' },
      { id: 2, post_id: 1, created_at: ago(4100), user_id: U.karim, user_name: 'كريم ط.', body: 'جرّبتها وفعلًا نفعت.', status: 'ok' },
      { id: 3, post_id: 2, created_at: ago(2800), user_id: U.huda, user_name: 'هدى ف.', body: 'النهاية فعلًا صادمة.', status: 'ok' },
      { id: 4, post_id: 3, created_at: ago(1400), user_id: U.sara, user_name: 'سارة م.', body: 'نصيحة التدريج دي مهمة.', status: 'ok' },
      { id: 5, post_id: 4, created_at: ago(170), user_id: U.nour, user_name: 'نور ع.', body: 'هقراها الأسبوع ده!', status: 'ok' },
      { id: 6, post_id: 4, created_at: ago(160), user_id: U.omar, user_name: 'عمر ح.', body: 'الجزء الأول أحلى حاجة.', status: 'ok' },
      { id: 7, post_id: 5, created_at: ago(50), user_id: U.sara, user_name: 'سارة م.', body: 'من أحسن الكتب المجانية هنا.', status: 'ok' }]
  };
  var likeSeed = { 1: 24, 2: 11, 3: 31, 4: 18, 5: 9, 6: 6 };
  L3.likeBase = likeSeed;
  [['u_sara', 'سارة م.'], ['u_omar', 'عمر ح.'], ['u_nour', 'نور ع.'], ['u_karim', 'كريم ط.'], ['u_yas', 'ياسمين ك.'], ['u_huda', 'هدى ف.']].forEach(function (u) { L3.profiles[u[0]] = { user_id: u[0], display_name: u[1], bio: null, city: null, quote: null, avatar: null, goal: null, is_public: true, created_at: ago(20000) }; });
}
function l3save() { lsSet('kdb3', L3); }
function audit(action, target, meta) { L3.audit.unshift({ id: ++L3.seq.a, at: now(), actor: uid(), actor_email: KA.user && KA.user.email, action: action, target: target == null ? null : String(target), meta: meta || null }); L3.audit = L3.audit.slice(0, 300); l3save(); }
function assertOk() { if (!uid()) throw bad('login'); var b = L3.bans[uid()]; if (b && (!b.until || b.until > now())) throw bad('banned'); }
function nameOf(userId, fallback) { var p = L3.profiles[userId]; return p ? p.display_name : fallback; }
function ownName() { var p = L3.profiles[uid()]; return p ? p.display_name : (KA.user && KA.user.name) || t('common.reader'); }
function recent(arr, key, minutes, n) { var c = Date.now() - minutes * 60000, k = 0; arr.forEach(function (x) { if (x[key] === uid() || x.user_id === uid() || x.reporter === uid()) { if (new Date(x.created_at || 0).getTime() > c) k++; } }); return k >= n; }
var P = Promise;
function ok(v) { return P.resolve(v); }
function run(fn) { try { return P.resolve(fn()); } catch (e) { return P.reject(e); } }

/* ===================== عام: رسوم الشحن + إعدادات + المتجر ===================== */
var A = { live: LIVE, DEFAULT_FEES: DEFAULT_FEES };

A.fees = function () { return LIVE ? rest('kitabi_shipping?select=gov,fee&order=fee,gov') : ok(L3.fees); };
A.settings = function () {
  if (!LIVE) return ok(L3.settings);
  return rest('kitabi_settings?select=k,v').then(function (r) { var o = {}; (r || []).forEach(function (x) { o[x.k] = x.v; }); return o; });
};
A.loadStore = function () {
  var f = LIVE ? rest('kitabi_store?select=id,ref,custom,title,author,category,price,in_stock,hidden,thumb&limit=1000') : ok(Object.keys(L3.store).map(function (k) { return L3.store[k]; }).concat(L3.custom));
  return f.then(function (rows) {
    var over = {}, custom = [];
    (rows || []).forEach(function (r) { if (r.custom) custom.push(r); else over[r.ref] = r; });
    KBK.over = over; KBK.custom = custom; return rows;
  }).catch(function () { return []; });
};

/* ===================== السوق + الطلبات ===================== */
var PUB = 'id,title,author,category,cond,price,descr,thumb';
function pubRow(r) { return { id: r.id, title: r.title, author: r.author, category: r.category, cond: r.cond, price: r.price, descr: r.descr, thumb: r.thumb || '' }; }
var PHOTO_CACHE = {};
function apiPub(r) { PHOTO_CACHE[r.id] = { photo: r.photo_url || '', photo2: r.photo2_url || '' }; return { id: r.id, title: r.title, author: r.author, category: r.category, cond: r.cond, price: r.price, descr: r.descr, thumb: r.thumb_url || r.thumb || '' }; }
A.listings = function () {
  /* GET /listings محتاج تسجيل دخول؛ الزائر بيقرا من Supabase مباشرة زي الأول (عروض الـ API ليها thumb_url) */
  if (USE_API && KA.user) return apiAll('/listings', { scope: 'public' }, 4).then(function (rows) { return rows.map(apiPub); });
  if (LIVE) return rest('kitabi_listings?status=eq.approved&select=' + PUB + (USE_API ? ',thumb_url,photo_url,photo2_url' : '') + '&order=id.desc&limit=200').then(function (rows) { return rows.map(apiPub); });
  return ok(LDB.listings.filter(function (l) { return l.status === 'approved'; }).map(pubRow).reverse());
};
A.photos = function (id) {
  var c = PHOTO_CACHE[id]; if (LIVE && c && c.photo) return ok(c); /* عرض جاي من الـ API: روابط Cloudinary جاهزة */
  if (LIVE) return rest('kitabi_listings?id=eq.' + id + '&select=photo,photo2').then(function (r) { return r[0] || {}; });
  var l = LDB.listings.filter(function (x) { return x.id === id; })[0] || {}; return ok({ photo: l.photo, photo2: l.photo2 });
};
/* رفع صورة (File / Blob / data URI) → رابط Cloudinary. POST /uploads/image */
A.uploadImage = function (src) {
  return run(function () { var b = typeof src === 'string' ? dataUriBlob(src) : src, f = new FormData(); f.append('file', b, 'photo'); return f; })
    .then(function (f) { return api('POST', '/uploads/image', { form: f }); }).then(function (r) { return r.data.url; });
};
A.submit = function (d) {
  if (USE_API) {
    return Promise.all([A.uploadImage(d.p_photo), d.p_photo2 ? A.uploadImage(d.p_photo2) : null]).then(function (u) {
      var b = { title: d.p_title, category: d.p_category, cond: d.p_cond, price: d.p_price, photo_url: u[0], seller_name: d.p_seller_name, seller_phone: d.p_seller_phone, seller_gov: d.p_seller_gov, seller_address: d.p_seller_address };
      if (d.p_author) b.author = d.p_author; if (d.p_descr) b.descr = d.p_descr; if (u[1]) b.photo2_url = u[1];
      return api('POST', '/listings', { body: b });
    }).then(function (r) { return r.data.id; });
  }
  if (LIVE) return rpc('kitabi_submit_listing', d);
  return run(function () {
    LDB.seq.l++; LDB.listings.push({ id: LDB.seq.l, status: 'pending', created_at: now(), title: d.p_title, author: d.p_author, category: d.p_category, cond: d.p_cond, price: d.p_price, descr: d.p_descr, thumb: d.p_thumb, photo: d.p_photo, photo2: d.p_photo2, seller_name: d.p_seller_name, seller_phone: d.p_seller_phone, seller_gov: d.p_seller_gov, seller_address: d.p_seller_address, picked_up: false });
    lsave(); return LDB.seq.l;
  });
};
function delivery(d, kind) {
  var b = { kind: kind, name: d.p_name, phone: d.p_phone, whatsapp: d.p_whatsapp, gov: d.p_gov, address: d.p_address }; if (d.p_notes) b.notes = d.p_notes; return b;
}
A.order = function (d) {
  if (USE_API) { var b = delivery(d, 'market'); b.listing_ids = d.p_ids; return api('POST', '/orders', { body: b }).then(function (r) { return r.data; }); }
  if (LIVE) return rpc('kitabi_place_order', d);
  return run(function () {
    var ids = d.p_ids, ls = LDB.listings.filter(function (l) { return ids.indexOf(l.id) > -1 && l.status === 'approved'; });
    if (!ids.length || ls.length !== ids.length) throw bad('unavailable');
    var fee = feeFor(d.p_gov); if (fee == null) throw bad('gov');
    var sub = ls.reduce(function (a, l) { return a + l.price; }, 0); LDB.seq.o++;
    LDB.orders.push({ id: LDB.seq.o, user_id: uid(), kind: 'market', status: 'new', created_at: now(), updated_at: now(), name: d.p_name, phone: d.p_phone, whatsapp: d.p_whatsapp, gov: d.p_gov, address: d.p_address, notes: d.p_notes, subtotal: sub, ship_fee: fee, total: sub + fee,
      items: ls.map(function (l) { return { id: l.id, title: l.title, price: l.price, seller_name: l.seller_name, seller_phone: l.seller_phone, seller_gov: l.seller_gov, seller_address: l.seller_address }; }) });
    ls.forEach(function (l) { l.status = 'reserved'; l.order_id = LDB.seq.o; }); lsave();
    return { order_id: LDB.seq.o, subtotal: sub, ship_fee: fee, total: sub + fee };
  });
};
A.request = function (d) {
  if (USE_API) {
    var b = delivery(d, 'request'); b.title = d.p_title; if (d.p_author) b.author = d.p_author; if (d.p_ref) b.ref = d.p_ref; if (d.p_isbn) b.isbn = d.p_isbn;
    return api('POST', '/orders', { body: b }).then(function (r) { return r.data; });
  }
  if (LIVE) return rpc('kitabi_request_book', d);
  return run(function () {
    var fee = feeFor(d.p_gov); if (fee == null) throw bad('gov');
    var o = d.p_isbn && KBK.over[d.p_isbn]; if (o && o.in_stock === false) throw bad('unavailable');
    var price = o && o.price != null ? +o.price : null; LDB.seq.o++;
    LDB.orders.push({ id: LDB.seq.o, user_id: uid(), kind: 'request', status: 'new', created_at: now(), updated_at: now(), name: d.p_name, phone: d.p_phone, whatsapp: d.p_whatsapp, gov: d.p_gov, address: d.p_address, notes: d.p_notes, subtotal: price || 0, ship_fee: fee, total: (price || 0) + fee, items: [{ title: d.p_title, author: d.p_author, ref: d.p_ref, price: price }] });
    lsave(); return { order_id: LDB.seq.o, ship_fee: fee, price: price, total: (price || 0) + fee };
  });
};
A.myOrders = function () {
  if (USE_API) return apiAll('/orders', { scope: 'mine' }, 10);
  if (LIVE) return rpc('kitabi_my_orders');
  return ok(LDB.orders.filter(function (o) { return o.user_id === uid(); }).reverse().map(function (o) {
    var c = {}; for (var k in o) c[k] = o[k]; c.items = o.items.map(function (i) { return { title: i.title, author: i.author, price: i.price }; }); return c;
  }));
};

/* ===================== البروفايل والرفوف ===================== */
A.myShelves = function () {
  if (!uid()) return ok({});
  if (LIVE) return rpc('kitabi_my_shelves').then(function (r) { return r || {}; });
  return ok(L3.shelves[uid()] || {});
};
A.shelfSet = function (key, shelf, on) {
  if (LIVE) return rpc('kitabi_shelf_set', { p_book: key, p_shelf: shelf, p_on: !!on });
  return run(function () {
    assertOk(); if (!/^[fkl]\d{1,6}$/.test(key)) throw bad('book');
    var s = L3.shelves[uid()] = L3.shelves[uid()] || {}; ['fav', 'read', 'want', 'reading'].forEach(function (k) { s[k] = s[k] || []; });
    function rm(k) { s[k] = s[k].filter(function (x) { return x !== key; }); }
    if (on) { if (s[shelf].indexOf(key) < 0) s[shelf].unshift(key); if (shelf === 'read') { rm('want'); rm('reading'); } if (shelf === 'reading') rm('want'); } else rm(shelf);
    l3save();
  });
};
A.profileGet = function (id) {
  if (LIVE) return rpc('kitabi_profile_get', { p_uid: id });
  return run(function () {
    var p = L3.profiles[id], self = id === uid(); if (!p) return { exists: false, self: self };
    if (!p.is_public && !self) return { exists: true, private: true, name: p.display_name, avatar: p.avatar };
    var sh = L3.shelves[id] || {}, out = {}; Object.keys(sh).forEach(function (k) { if (sh[k].length) out[k] = sh[k]; });
    return { exists: true, self: self, id: id, name: p.display_name, bio: p.bio, city: p.city, quote: p.quote, avatar: p.avatar, goal: p.goal, public: p.is_public, since: p.created_at, shelves: out,
      posts: L3.posts.filter(function (x) { return x.user_id === id && x.status === 'ok'; }).length, reviews: lsGet('krev', []).filter(function (r) { return r.user_id === id; }).length };
  });
};
A.profileSave = function (d) {
  if (LIVE) return rpc('kitabi_profile_save', { p_name: d.name, p_bio: d.bio || null, p_city: d.city || null, p_quote: d.quote || null, p_avatar: d.avatar || null, p_goal: d.goal == null || d.goal === '' ? null : +d.goal, p_public: d.public !== false });
  return run(function () {
    assertOk(); var n = clip(d.name, 40); if (!n) throw bad('name');
    var old = L3.profiles[uid()] || { created_at: now() };
    L3.profiles[uid()] = { user_id: uid(), display_name: n, bio: clip(d.bio, 300) || null, city: clip(d.city, 60) || null, quote: clip(d.quote, 160) || null, avatar: d.avatar || null, goal: d.goal == null || d.goal === '' ? null : +d.goal, is_public: d.public !== false, created_at: old.created_at };
    l3save();
  });
};
A.avatars = function (ids) {
  ids = ids.filter(Boolean).slice(0, 60); if (!ids.length) return ok({});
  if (LIVE) return rpc('kitabi_avatars', { p_ids: ids }).then(function (r) { return r || {}; });
  var o = {}; ids.forEach(function (i) { var p = L3.profiles[i]; if (p) o[i] = { name: p.display_name, avatar: p.avatar, public: p.is_public }; }); return ok(o);
};
A.deleteMyData = function () {
  if (LIVE) return rpc('kitabi_delete_my_data');
  return run(function () {
    var u = uid(); L3.posts = L3.posts.filter(function (p) { return p.user_id !== u; }); L3.comments = L3.comments.filter(function (c) { return c.user_id !== u; });
    L3.likes = L3.likes.filter(function (l) { return l.user_id !== u; }); delete L3.shelves[u]; delete L3.profiles[u]; lsSet('krev', lsGet('krev', []).filter(function (r) { return r.user_id !== u; })); l3save();
  });
};

/* ===================== المجتمع ===================== */
function likeCount(id) { return (L3.likeBase && L3.likeBase[id] || 0) + L3.likes.filter(function (l) { return l.post_id === id; }).length; }
function postOut(p) {
  return { id: p.id, created_at: p.created_at, edited: !!p.edited_at, user_id: p.user_id, name: nameOf(p.user_id, p.user_name), book_key: p.book_key, title: p.title, rating: p.rating, body: p.body,
    likes: likeCount(p.id), comments: L3.comments.filter(function (c) { return c.post_id === p.id && c.status === 'ok'; }).length,
    liked: L3.likes.some(function (l) { return l.post_id === p.id && l.user_id === uid(); }), verified: false };
}
A.feed = function (o) {
  o = o || {};
  if (LIVE) return rpc('kitabi_feed', { p_sort: o.sort || 'new', p_q: o.q || null, p_book: o.book || null, p_user: o.user || null, p_limit: o.limit || 20, p_offset: o.offset || 0 });
  return run(function () {
    var q = (o.q || '').toLowerCase().trim(), rows = L3.posts.filter(function (p) {
      return p.status === 'ok' && (!q || (p.title + ' ' + p.user_name).toLowerCase().indexOf(q) > -1) && (!o.book || p.book_key === o.book) && (!o.user || p.user_id === o.user);
    }).map(postOut);
    rows.sort(function (a, b) { return o.sort === 'top' ? (b.likes - a.likes) || (b.id - a.id) : b.id - a.id; });
    var off = o.offset || 0; return rows.slice(off, off + (o.limit || 20));
  });
};
A.feedSide = function () {
  if (LIVE) return rpc('kitabi_feed_side');
  return run(function () {
    var by = {}, rd = {};
    L3.posts.filter(function (p) { return p.status === 'ok'; }).forEach(function (p) {
      var b = by[p.title] = by[p.title] || { title: p.title, book_key: p.book_key, posts: 0, score: 0 }; b.posts++; b.score += 2 + likeCount(p.id);
      var r = rd[p.user_id] = rd[p.user_id] || { user_id: p.user_id, name: nameOf(p.user_id, p.user_name), posts: 0 }; r.posts++;
    });
    var s = function (o) { return Object.keys(o).map(function (k) { return o[k]; }); };
    return { books: s(by).sort(function (a, b) { return b.score - a.score; }).slice(0, 5), readers: s(rd).sort(function (a, b) { return b.posts - a.posts; }).slice(0, 5) };
  });
};
A.postCreate = function (d) {
  if (LIVE) return rpc('kitabi_post_create', { p_title: d.title, p_book: d.book || null, p_rating: d.rating, p_body: d.body });
  return run(function () {
    assertOk(); var title = clip(d.title, 200), body = clip(d.body, 2000);
    if (!title) throw bad('title'); if (body.length < 10) throw bad('body'); if (!(d.rating >= 1 && d.rating <= 5)) throw bad('rating');
    if (recent(L3.posts, 'user_id', 60, 5)) throw bad('too_many');
    var id = ++L3.seq.p; L3.posts.unshift({ id: id, created_at: now(), user_id: uid(), user_name: ownName(), book_key: d.book || null, title: title, rating: d.rating, body: body, status: 'ok' }); l3save(); return id;
  });
};
A.postEdit = function (id, body, rating) {
  if (LIVE) return rpc('kitabi_post_edit', { p_id: id, p_body: body, p_rating: rating || null });
  return run(function () {
    assertOk(); var p = L3.posts.filter(function (x) { return x.id === id && x.user_id === uid() && x.status === 'ok'; })[0]; if (!p) throw bad('forbidden');
    if (clip(body, 2000).length < 10) throw bad('body'); p.body = clip(body, 2000); if (rating) p.rating = rating; p.edited_at = now(); l3save();
  });
};
A.postDelete = function (id) {
  if (LIVE) return rpc('kitabi_post_delete', { p_id: id });
  return run(function () {
    var p = L3.posts.filter(function (x) { return x.id === id; })[0]; if (!p) throw bad('not_found');
    if (p.user_id !== uid() && !(KA.user && KA.user.admin)) throw bad('forbidden');
    L3.posts = L3.posts.filter(function (x) { return x.id !== id; }); L3.comments = L3.comments.filter(function (c) { return c.post_id !== id; }); L3.likes = L3.likes.filter(function (l) { return l.post_id !== id; }); l3save();
  });
};
A.comments = function (postId) {
  if (LIVE) return rpc('kitabi_comments_list', { p_post: postId });
  return ok(L3.comments.filter(function (c) { return c.post_id === postId && c.status === 'ok'; }).map(function (c) { return { id: c.id, created_at: c.created_at, user_id: c.user_id, name: nameOf(c.user_id, c.user_name), body: c.body, mine: c.user_id === uid() }; }));
};
A.commentAdd = function (postId, body) {
  if (LIVE) return rpc('kitabi_comment_add', { p_post: postId, p_body: body });
  return run(function () {
    assertOk(); var b = clip(body, 500); if (!b) throw bad('body');
    if (!L3.posts.some(function (p) { return p.id === postId && p.status === 'ok'; })) throw bad('not_found');
    if (recent(L3.comments, 'user_id', 60, 30)) throw bad('too_many');
    if (L3.comments.some(function (c) { return c.user_id === uid() && c.post_id === postId && c.body === b && Date.now() - new Date(c.created_at).getTime() < 600000; })) throw bad('too_many');
    var id = ++L3.seq.c; L3.comments.push({ id: id, post_id: postId, created_at: now(), user_id: uid(), user_name: ownName(), body: b, status: 'ok' }); l3save(); return id;
  });
};
A.commentDelete = function (id) {
  if (LIVE) return rpc('kitabi_comment_delete', { p_id: id });
  return run(function () {
    var c = L3.comments.filter(function (x) { return x.id === id; })[0]; if (!c) throw bad('not_found');
    var p = L3.posts.filter(function (x) { return x.id === c.post_id; })[0];
    if (c.user_id !== uid() && !(p && p.user_id === uid()) && !(KA.user && KA.user.admin)) throw bad('forbidden');
    L3.comments = L3.comments.filter(function (x) { return x.id !== id; }); l3save();
  });
};
A.like = function (postId) {
  if (LIVE) return rpc('kitabi_like_toggle', { p_post: postId });
  return run(function () {
    assertOk(); var p = L3.posts.filter(function (x) { return x.id === postId && x.status === 'ok'; })[0]; if (!p) throw bad('not_found'); if (p.user_id === uid()) throw bad('self_like');
    var i = -1; L3.likes.forEach(function (l, k) { if (l.post_id === postId && l.user_id === uid()) i = k; });
    var liked; if (i > -1) { L3.likes.splice(i, 1); liked = false; } else { L3.likes.push({ post_id: postId, user_id: uid(), created_at: now() }); liked = true; }
    l3save(); return { liked: liked, likes: likeCount(postId) };
  });
};
A.report = function (kind, id, reason) {
  if (LIVE) return rpc('kitabi_report', { p_kind: kind, p_id: id, p_reason: reason || null });
  return run(function () {
    assertOk(); if (L3.reports.some(function (r) { return r.reporter === uid() && r.kind === kind && r.target_id === id; })) return;
    L3.reports.unshift({ id: ++L3.seq.r, created_at: now(), reporter: uid(), kind: kind, target_id: id, reason: clip(reason, 200) || null, status: 'open' }); l3save();
  });
};

/* ===================== أدمن ===================== */
var AD = {};
function needPerm(p) { if (!(KA.user && KA.user.admin)) throw bad('forbidden'); void p; }
AD.data = function () {
  if (LIVE) return rpc('kitabi_admin_data');
  return run(function () { needPerm(); return { orders: LDB.orders.slice().reverse(), listings: LDB.listings.slice().reverse().map(function (l) { var c = {}; for (var k in l) if (k !== 'photo' && k !== 'photo2') c[k] = l[k]; return c; }) }; });
};
AD.photos = function (id) { return A.photos(id); };
AD.orderUpdate = function (id, status, price) {
  /* عن طريق الـ API عشان تغيير الحالة يبعت الإشعار الفوري لصاحب الطلب */
  if (USE_API) { var b = {}; if (status) b.status = status; if (price != null) b.price = price; return api('PATCH', '/orders/' + id + '/status', { body: b }).then(function (r) { return r.data; }); }
  if (LIVE) return rpc('kitabi_admin_order_update', { p_id: id, p_status: status || null, p_price: price == null ? null : price });
  return run(function () {
    var o = LDB.orders.filter(function (x) { return x.id === id; })[0]; if (!o) throw bad('not_found'); if (o.status === 'delivered' || o.status === 'cancelled') throw bad('final');
    if (price != null && o.kind === 'request') { o.subtotal = price; o.total = price + o.ship_fee; o.items.forEach(function (i) { i.price = price; }); audit('order_price', id, { price: price }); }
    if (status) {
      o.status = status; o.updated_at = now(); audit('order_status', id, { status: status });
      LDB.listings.forEach(function (l) { if (l.order_id === id) { if (status === 'delivered') l.status = 'sold'; if (status === 'cancelled') { l.status = 'approved'; l.order_id = null; } } });
    }
    lsave();
  });
};
AD.orderNote = function (id, note) {
  if (LIVE) return rpc('kitabi_admin_order_note', { p_id: id, p_note: note });
  return run(function () { var o = LDB.orders.filter(function (x) { return x.id === id; })[0]; if (!o) throw bad('not_found'); o.admin_note = clip(note, 500) || null; lsave(); });
};
AD.listingUpdate = function (id, status, picked) {
  /* الـ API بيطلب status دايمًا؛ تحديث picked لوحده (من غير status) لسه عن طريق RPC */
  if (USE_API && status) { var b = { status: status }; if (picked != null) b.picked_up = !!picked; return api('PATCH', '/listings/' + id + '/status', { body: b }).then(function (r) { return r.data; }); }
  if (LIVE) return rpc('kitabi_admin_listing_update', { p_id: id, p_status: status || null, p_picked: picked == null ? null : picked });
  return run(function () { LDB.listings.forEach(function (x) { if (x.id === id) { if (status) x.status = status; if (picked != null) x.picked_up = picked; } }); if (status) audit('listing_status', id, { status: status }); lsave(); });
};
AD.listingEdit = function (id, d) {
  if (LIVE) return rpc('kitabi_admin_listing_edit', { p_id: id, p_title: d.title, p_author: d.author || null, p_price: d.price, p_category: d.category, p_cond: d.cond, p_descr: d.descr || null });
  return run(function () {
    var l = LDB.listings.filter(function (x) { return x.id === id; })[0]; if (!l) throw bad('not_found'); if (!clip(d.title, 200)) throw bad('title'); if (!(d.price >= 1 && d.price <= 100000)) throw bad('price');
    l.title = clip(d.title, 200); l.author = clip(d.author, 200) || null; l.price = d.price; l.category = d.category; l.cond = d.cond; l.descr = clip(d.descr, 1000) || null; audit('listing_edit', id, { price: d.price }); lsave();
  });
};
AD.stats = function () {
  if (LIVE) return rpc('kitabi_admin_stats');
  return run(function () {
    var by = {}, rev = 0, rev30 = 0, c30 = Date.now() - 30 * 864e5; LDB.orders.forEach(function (o) { by[o.status] = (by[o.status] || 0) + 1; if (o.status === 'delivered') { rev += o.subtotal; if (new Date(o.updated_at).getTime() > c30) rev30 += o.subtotal; } });
    var daily = []; for (var i = 13; i >= 0; i--) { var d = new Date(Date.now() - i * 864e5), ds = d.toISOString().slice(0, 10); daily.push({ d: ds, n: LDB.orders.filter(function (o) { return String(o.created_at).slice(0, 10) === ds; }).length }); }
    var us = lsGet('kusers', []);
    return { orders_by_status: by, revenue: rev, revenue_30: rev30, daily: daily, users: us.length + 1, users_7: us.length, listings_pending: LDB.listings.filter(function (l) { return l.status === 'pending'; }).length, listings_approved: LDB.listings.filter(function (l) { return l.status === 'approved'; }).length,
      posts: L3.posts.filter(function (p) { return p.status === 'ok'; }).length, comments: L3.comments.length, reviews: lsGet('krev', []).length, reports_open: L3.reports.filter(function (r) { return r.status === 'open'; }).length };
  });
};
/* ---------- قوائم الأدمن بترقيم الصفحات + إحصائيات الرسومات ----------
   USE_API: الفلاتر والصفحات من السيرفر (GET /orders?scope=all و GET /listings?scope=all و GET /listings/stats).
   من غير API (Supabase RPC أو وضع التجربة): نفس الفلاتر والصفحات بتتحسب هنا على kitabi_admin_data، فاللوحة بتشتغل بنفس الشكل والرد {data, meta}.
   فلاتر الطلبات: status q kind gov min_total max_total created_from created_before sort | العروض: status q category cond min_price max_price created_from created_before sort. page / limit للاتنين. */
var ADC = { t: 0, p: null };
function localData() {
  if (ADC.p && Date.now() - ADC.t < 10000) return ADC.p;
  ADC.t = Date.now(); ADC.p = AD.data().catch(function (e) { ADC.t = 0; ADC.p = null; throw e; }); return ADC.p;
}
AD.refresh = function () { ADC.t = 0; ADC.p = null; };
function tms(x) { return x ? Date.parse(x) : NaN; }
function hasNum(v) { return v !== undefined && v !== null && v !== '' && !isNaN(+v); }
function hay(r, cols) { return cols.map(function (c) { return r[c] == null ? '' : String(r[c]); }).join(' ').toLowerCase(); }
/* نفس منطق السيرفر: q بحث جزئي في أعمدة محددة + رقم الطلب/العرض لو q أرقام بس */
function localList(rows, p, kind) {
  var ord = kind === 'orders', q = String(p.q || '').trim().toLowerCase(), from = tms(p.created_from), before = tms(p.created_before);
  var cols = ord ? ['gov', 'address', 'name', 'phone', 'whatsapp'] : ['title', 'author', 'seller_name', 'seller_phone'];
  var out = rows.filter(function (r) {
    if (p.status && r.status !== p.status) return false;
    if (ord) {
      if (p.kind && r.kind !== p.kind) return false; if (p.gov && r.gov !== p.gov) return false;
      if (hasNum(p.min_total) && r.total < +p.min_total) return false; if (hasNum(p.max_total) && r.total > +p.max_total) return false;
    } else {
      if (p.category && r.category !== p.category) return false; if (p.cond && r.cond !== p.cond) return false;
      if (hasNum(p.min_price) && r.price < +p.min_price) return false; if (hasNum(p.max_price) && r.price > +p.max_price) return false;
    }
    var c = tms(r.created_at); if (!isNaN(from) && !(c >= from)) return false; if (!isNaN(before) && !(c < before)) return false;
    if (q && hay(r, cols).indexOf(q) < 0 && !(/^[0-9]{1,15}$/.test(q) && String(r.id) === q)) return false;
    return true;
  });
  var col = { total_desc: ['total', -1], total_asc: ['total', 1], price_desc: ['price', -1], price_asc: ['price', 1] }[p.sort], dir = p.sort === 'oldest' ? 1 : -1;
  out.sort(function (a, b) { if (col) { var d = (a[col[0]] - b[col[0]]) * col[1]; if (d) return d; } return (a.id - b.id) * dir; });
  var limit = Math.max(1, +p.limit || 20), page = Math.max(1, +p.page || 1), total = out.length;
  return { data: out.slice((page - 1) * limit, page * limit), meta: { page: page, limit: limit, total: total, pages: Math.ceil(total / limit) } };
}
function listVia(path, kind, key) {
  return function (p) {
    p = p || {};
    if (USE_API) { var q = { scope: 'all' }; for (var k in p) q[k] = p[k]; return api('GET', path, { query: q }).then(function (r) { return { data: r.data || [], meta: r.meta }; }); }
    return localData().then(function (d) { return localList(d[key] || [], p, kind); });
  };
}
AD.ordersPage = listVia('/orders', 'orders', 'orders');
AD.listingsPage = listVia('/listings', 'listings', 'listings');
/* كل النتايج المفلترة (للتصدير CSV): صفحات 100 لحد cap صف */
AD.ordersAll = function (p, cap) {
  var out = []; cap = cap || 1000;
  function next(page) { var q = {}; for (var k in (p || {})) q[k] = p[k]; q.page = page; q.limit = 100; q.sort = q.sort || 'newest';
    return AD.ordersPage(q).then(function (r) { out = out.concat(r.data); return page < r.meta.pages && out.length < cap ? next(page + 1) : out.slice(0, cap); }); }
  return next(1);
};
/* { by_status, sales_by_category?: [{category, count, total}], sales_truncated? }: المبيعات = عروض sold (طلب اتسلّم) مجمّعة بالفئة */
AD.listingsStats = function (withSales) {
  if (USE_API) return api('GET', '/listings/stats', { query: withSales ? { include: 'sales' } : {} }).then(function (r) { return r.data; });
  return localData().then(function (d) {
    var by = { pending: 0, approved: 0, reserved: 0, sold: 0, rejected: 0 }, cats = {};
    (d.listings || []).forEach(function (l) { by[l.status] = (by[l.status] || 0) + 1; if (l.status === 'sold') { var c = cats[l.category] || (cats[l.category] = { category: l.category, count: 0, total: 0 }); c.count++; c.total += l.price; } });
    var out = { by_status: by };
    if (withSales) { out.sales_by_category = Object.keys(cats).map(function (k) { return cats[k]; }).sort(function (a, b) { return b.total - a.total || (a.category < b.category ? -1 : 1); }); out.sales_truncated = false; }
    return out;
  });
};
['orderUpdate', 'orderNote', 'listingUpdate', 'listingEdit'].forEach(function (n) { var f = AD[n]; AD[n] = function () { AD.refresh(); return f.apply(AD, arguments).then(function (r) { AD.refresh(); return r; }); }; });
AD.users = function (q) {
  if (LIVE) return rpc('kitabi_admin_users', { p_q: q || null, p_limit: 100, p_offset: 0 });
  return run(function () {
    var us = lsGet('kusers', []).map(function (u) { return { id: u.id, email: u.email, created_at: now(), last_sign_in_at: now(), provider: 'email', name: u.name, orders: LDB.orders.filter(function (o) { return o.user_id === u.id; }).length, posts: L3.posts.filter(function (p) { return p.user_id === u.id; }).length, banned: !!L3.bans[u.id], role: null }; });
    us.unshift({ id: 'demo-admin', email: 'admin@demo', created_at: now(), last_sign_in_at: now(), provider: 'email', name: t('auth.demoAdmin'), orders: 0, posts: 0, banned: false, role: 'owner' });
    q = (q || '').toLowerCase(); return us.filter(function (u) { return !q || (u.email + ' ' + u.name).toLowerCase().indexOf(q) > -1; });
  });
};
AD.ban = function (id, reason, days) {
  if (LIVE) return rpc('kitabi_admin_ban', { p_user: id, p_reason: reason || null, p_days: days || null });
  return run(function () { L3.bans[id] = { reason: reason || null, until: days ? new Date(Date.now() + days * 864e5).toISOString() : null }; audit('ban', id, { reason: reason }); l3save(); });
};
AD.unban = function (id) { if (LIVE) return rpc('kitabi_admin_unban', { p_user: id }); return run(function () { delete L3.bans[id]; audit('unban', id); l3save(); }); };
AD.team = function () { if (LIVE) return rpc('kitabi_admin_team'); return ok(L3.team); };
AD.teamSet = function (email, role, perms) {
  if (LIVE) return rpc('kitabi_admin_team_set', { p_email: email, p_role: role, p_perms: perms || null });
  return run(function () {
    var us = lsGet('kusers', []).filter(function (u) { return u.email === String(email).toLowerCase().trim(); })[0]; if (!us) throw bad('not_found');
    var def = { admin: ['orders', 'listings', 'catalog', 'community', 'reviews', 'users', 'settings', 'audit'], moderator: ['community', 'reviews'], orders: ['orders', 'listings'], catalog: ['catalog'], owner: [] };
    L3.team = L3.team.filter(function (x) { return x.user_id !== us.id; }); L3.team.push({ user_id: us.id, email: us.email, role: role, perms: perms || def[role], created_at: now() }); audit('team_set', email, { role: role }); l3save();
  });
};
AD.teamRemove = function (id) { if (LIVE) return rpc('kitabi_admin_team_remove', { p_user: id }); return run(function () { if (id === 'demo-admin') throw bad('forbidden'); L3.team = L3.team.filter(function (x) { return x.user_id !== id; }); audit('team_remove', id); l3save(); }); };
AD.audit = function () { if (LIVE) return rpc('kitabi_admin_audit', { p_limit: 200 }); return ok(L3.audit); };
AD.settingSet = function (k, v) {
  if (LIVE) return rpc('kitabi_admin_setting_set', { p_k: k, p_v: v });
  return run(function () { L3.settings[k] = v; audit('setting', k, v); l3save(); });
};
AD.shippingSet = function (gov, fee) {
  if (LIVE) return rpc('kitabi_admin_shipping_set', { p_gov: gov, p_fee: fee });
  return run(function () { var f = L3.fees.filter(function (x) { return x.gov === gov; })[0]; if (!f) throw bad('gov'); f.fee = fee; DEFAULT_FEES.forEach(function (x) { if (x.gov === gov) x.fee = fee; }); audit('shipping', gov, { fee: fee }); l3save(); });
};
AD.reviews = function () {
  if (LIVE) return rpc('kitabi_admin_reviews', { p_limit: 150 });
  return ok(lsGet('krev', []).slice().sort(function (a, b) { return b.id - a.id; }));
};
AD.reviewDelete = function (id) { if (LIVE) return rpc('kitabi_delete_review', { p_id: id }); return run(function () { lsSet('krev', lsGet('krev', []).filter(function (r) { return r.id !== id; })); audit('review_delete', id); }); };
AD.moderation = function () {
  if (LIVE) return rpc('kitabi_admin_moderation');
  return run(function () {
    return {
      reports: L3.reports.filter(function (r) { return r.status === 'open'; }).map(function (r) {
        var src = r.kind === 'post' ? L3.posts.filter(function (p) { return p.id === r.target_id; })[0] : r.kind === 'comment' ? L3.comments.filter(function (c) { return c.id === r.target_id; })[0] : null;
        return { id: r.id, created_at: r.created_at, kind: r.kind, target_id: r.target_id, reason: r.reason, snippet: src ? src.body.slice(0, 300) : '', author: src ? src.user_name : '' };
      }),
      posts: L3.posts.slice(0, 100).map(function (p) { return { id: p.id, created_at: p.created_at, user_name: nameOf(p.user_id, p.user_name), book_title: p.title, rating: p.rating, body: p.body.slice(0, 300), status: p.status, likes: likeCount(p.id), comments: L3.comments.filter(function (c) { return c.post_id === p.id; }).length }; }),
      comments: L3.comments.slice(-100).reverse().map(function (c) { return { id: c.id, post_id: c.post_id, created_at: c.created_at, user_name: nameOf(c.user_id, c.user_name), body: c.body.slice(0, 300), status: c.status }; })
    };
  });
};
AD.postSet = function (id, st) { if (LIVE) return rpc('kitabi_admin_post_set', { p_id: id, p_status: st }); return run(function () { L3.posts.forEach(function (p) { if (p.id === id) p.status = st; }); audit('post_' + st, id); l3save(); }); };
AD.commentSet = function (id, st) { if (LIVE) return rpc('kitabi_admin_comment_set', { p_id: id, p_status: st }); return run(function () { L3.comments.forEach(function (c) { if (c.id === id) c.status = st; }); audit('comment_' + st, id); l3save(); }); };
AD.reportDone = function (id) { if (LIVE) return rpc('kitabi_admin_report_done', { p_id: id }); return run(function () { L3.reports.forEach(function (r) { if (r.id === id) r.status = 'done'; }); l3save(); }); };
AD.storeSet = function (ref, o) {
  if (LIVE) return rpc('kitabi_admin_store_set', { p_ref: ref, p_price: o.price == null ? null : o.price, p_in_stock: o.in_stock == null ? null : o.in_stock, p_hidden: o.hidden == null ? null : o.hidden, p_clear_price: !!o.clear });
  return run(function () {
    var r = L3.store[ref] || (L3.store[ref] = { ref: ref, custom: false, in_stock: true, hidden: false, price: null });
    if (o.clear) r.price = null; else if (o.price != null) r.price = o.price; if (o.in_stock != null) r.in_stock = o.in_stock; if (o.hidden != null) r.hidden = o.hidden; audit('store_set', ref, o); l3save();
  });
};
AD.storeBulk = function (refs, price) {
  if (LIVE) return rpc('kitabi_admin_store_bulk', { p_refs: refs, p_price: price });
  return run(function () { refs.forEach(function (ref) { var r = L3.store[ref] || (L3.store[ref] = { ref: ref, custom: false, in_stock: true, hidden: false, price: null }); r.price = price; }); audit('store_bulk', refs.length, { price: price }); l3save(); });
};
AD.storeAdd = function (d) {
  if (LIVE) return rpc('kitabi_admin_store_add', { p_title: d.title, p_author: d.author || null, p_category: d.category, p_price: d.price == null ? null : d.price, p_thumb: d.thumb || null });
  return run(function () { var id = (L3.custom.reduce(function (m, c) { return Math.max(m, c.id); }, 0)) + 1; L3.custom.push({ id: id, ref: 'c' + id, custom: true, title: clip(d.title, 200), author: clip(d.author, 200), category: d.category, price: d.price == null ? null : d.price, in_stock: true, hidden: false, thumb: d.thumb || null }); audit('store_add', id); l3save(); return id; });
};
AD.storeEdit = function (id, d) {
  if (LIVE) return rpc('kitabi_admin_store_edit', { p_id: id, p_title: d.title, p_author: d.author || null, p_category: d.category, p_price: d.price == null ? null : d.price, p_thumb: d.thumb == null ? null : d.thumb });
  return run(function () { var c = L3.custom.filter(function (x) { return x.id === id; })[0]; if (!c) throw bad('not_found'); c.title = clip(d.title, 200); c.author = clip(d.author, 200); c.category = d.category; c.price = d.price == null ? null : d.price; if (d.thumb != null) c.thumb = d.thumb; audit('store_edit', id); l3save(); });
};
AD.storeDelete = function (ref) {
  if (LIVE) return rpc('kitabi_admin_store_delete', { p_ref: ref });
  return run(function () { delete L3.store[ref]; L3.custom = L3.custom.filter(function (c) { return c.ref !== ref; }); audit('store_delete', ref); l3save(); });
};

A.admin = AD;
window.KAPI = A;
})();
