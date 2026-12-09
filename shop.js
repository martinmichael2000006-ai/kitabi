/* كتابي: سوق القرّاء + السلة + المتجر (كتب الموقع بأسعارها) + طلب كتاب + طلباتي + بيع كتاب. */
(function () {
'use strict';
var CFG = window.KITABI_CONFIG || {}, U = window.KU, esc = U.esc, money = U.money, $ = U.$;
function uid() { return KA.user ? KA.user.id : null; }
function adminWa() { var c = (KR.site.settings && KR.site.settings.contact) || {}; return c.whatsapp || CFG.ADMIN_WHATSAPP || ''; }
function catName(c) { return t('cat.' + (c || 'other')); }
function condName(c) { return t('cond.' + c); }
function demoBar() { return KAPI.live ? '' : '<p class="demo">⚠️ ' + t('demo.note') + '</p>'; }
function view(html) { var v = $('view'); v.innerHTML = html; v.classList.remove('pagefade'); void v.offsetWidth; v.classList.add('pagefade'); return v; }
function loading() { return '<section class="sec first"><div class="wrap"><div class="grid">' + new Array(8).join('<div class="skel card-s"></div>') + '</div></div></section>'; }
function notFound(msg, href, label) { return '<section class="sec first"><div class="wrap"><p class="empty">' + esc(msg) + '</p><p><a class="btn" href="' + href + '">' + esc(label) + '</a></p></div></section>'; }

/* ============================ السلة ============================ */
function cart() { return U.lsGet('kc', []); }
function setCart(c) { U.lsSet('kc', c); badge(); }
function badge() { var n = cart().length, b = $('cartn'); if (b) { b.hidden = !n; b.textContent = n; } var a = $('cartbtn'); if (a) a.setAttribute('aria-label', t('nav.cart') + (n ? ' ' + n : '')); } /* الاسم المقروء لازم يحتوي الرقم الظاهر */
function inCart(id) { return cart().some(function (x) { return x.id === id; }); }
function addToCart(l) { if (inCart(l.id)) return; var c = cart(); c.push({ id: l.id, title: l.title, price: l.price }); setCart(c); U.toast(t('cart.added')); }

/* ============================ كتب سوق القرّاء ============================ */
var LC = { t: 0, rows: [] };
function loadListings(force) {
  if (!force && LC.rows.length && Date.now() - LC.t < 30000) return Promise.resolve(LC.rows);
  return KAPI.listings().then(function (r) { LC = { t: Date.now(), rows: r }; KBK.market = r; return r; });
}
function findL(id) { return LC.rows.filter(function (x) { return x.id === id; })[0]; }
function lcover(b) { return U.coverBox({ title: b.title, author: b.author, img: U.img(b.thumb), alt: '' }); }
function lcard(b) {
  var inc = inCart(b.id);
  return '<article class="card"><a class="cl" href="#item/' + esc(b.id) + '">' + lcover(b) + '<h3>' + esc(b.title) + '</h3></a><span class="muted">' + esc(b.author || '') + ' · ' + esc(condName(b.cond)) + ' · ' + esc(catName(b.category)) + '</span><b class="price">' + esc(money(b.price)) + '</b>' +
    '<button type="button" class="btn sm" data-add="' + b.id + '"' + (inc ? ' disabled' : '') + '>' + esc(t(inc ? 'cart.in' : 'cart.add')) + '</button></article>';
}
function chipsHtml(cur, id) { return '<div class="chips" id="' + id + '" role="group" aria-label="' + esc(t('common.category')) + '"><button type="button" class="chip" data-c="" aria-pressed="' + (cur === '') + '">' + esc(t('common.all')) + '</button>' + KBK.CAT_KEYS.map(function (k) { return '<button type="button" class="chip" data-c="' + k + '" aria-pressed="' + (cur === k) + '">' + esc(catName(k)) + '</button>'; }).join('') + '</div>'; }
var mst = { cat: '', q: '', sort: 'new' };
function drawMarket() {
  var q = mst.q.toLowerCase(), r = LC.rows.filter(function (b) { return (!mst.cat || b.category === mst.cat) && (!q || (b.title + ' ' + (b.author || '')).toLowerCase().indexOf(q) > -1); });
  if (mst.sort === 'low') r = r.slice().sort(function (a, b) { return a.price - b.price; }); else if (mst.sort === 'high') r = r.slice().sort(function (a, b) { return b.price - a.price; });
  $('sres').textContent = tn('count.books', r.length);
  $('sgrid').innerHTML = r.length ? r.map(lcard).join('') : '<p class="empty">' + esc(t(LC.rows.length ? 'market.noMatch' : 'market.none')) + '</p>';
  [].forEach.call(document.querySelectorAll('#schips .chip'), function (c) { c.setAttribute('aria-pressed', c.dataset.c === mst.cat); });
}
function pageMarket() {
  view('<section class="sec first"><div class="wrap">' + demoBar() + '<div class="head"><div><span class="seclabel rose">' + U.icon('users') + esc(t('market.label')) + '</span><h2>' + esc(t('market.title')) + '</h2><p class="muted">' + esc(t('market.sub')) + '</p></div><p id="sres" class="muted" aria-live="polite"></p></div>' +
    '<div class="tools"><label class="search">' + U.icon('search') + '<input id="sq" type="search" placeholder="' + esc(t('common.searchBook')) + '" value="' + esc(mst.q) + '" aria-label="' + esc(t('common.searchBook')) + '"></label>' +
    '<select id="ssort" aria-label="' + esc(t('common.sort')) + '"><option value="new">' + esc(t('sort.new')) + '</option><option value="low">' + esc(t('sort.low')) + '</option><option value="high">' + esc(t('sort.high')) + '</option></select><a class="btn g sm" href="#sell">' + esc(t('market.sellCta')) + '</a></div>' +
    chipsHtml(mst.cat, 'schips') + '<div class="grid" id="sgrid"><div class="skel card-s"></div><div class="skel card-s"></div><div class="skel card-s"></div><div class="skel card-s"></div></div></div></section>');
  $('ssort').value = mst.sort; $('ssort').onchange = function () { mst.sort = this.value; drawMarket(); };
  $('sq').addEventListener('input', function () { mst.q = this.value.trim(); drawMarket(); });
  $('schips').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) { mst.cat = b.dataset.c; drawMarket(); } });
  loadListings(true).then(drawMarket).catch(function (e) { $('sgrid').innerHTML = '<p class="empty">' + esc(U.friendly(e)) + '</p>'; });
}
function pageItem(id) {
  id = +id; view(loading());
  loadListings(false).then(function () {
    var b = findL(id);
    if (!b) { view(notFound(t('item.gone'), '#market', t('item.backMarket'))); return; }
    var inc = inCart(id), key = 'l' + id;
    view('<section class="sec first"><div class="wrap"><a class="note" href="#market">← ' + esc(t('item.all')) + '</a><div class="bk"><div class="bkvisual"><div id="ibig3d"></div><div class="pv" id="ipv"></div></div><div><h1>' + esc(b.title) + '</h1><p class="muted">' + esc(b.author || '') + '</p>' +
      '<p><span class="tag">' + esc(condName(b.cond)) + '</span> <span class="tag">' + esc(catName(b.category)) + '</span></p><b class="price" style="font-size:1.7rem">' + esc(money(b.price)) + '</b><p class="pre">' + esc(b.descr || '') + '</p>' +
      '<p class="muted">' + esc(t('item.payNote')) + '</p><div class="row btns"><button type="button" class="btn" data-add="' + id + '"' + (inc ? ' disabled' : '') + '>' + esc(t(inc ? 'cart.in' : 'cart.add')) + '</button><a class="btn g" href="#cart">' + esc(t('nav.cart')) + '</a><button type="button" class="btn g" data-share="' + key + '" data-title="' + esc(b.title) + '">' + U.icon('share') + esc(t('common.share')) + '</button></div>' +
      KSO.SH.bar(key) + '</div></div><div id="irev"></div></div></section>');
    var cover = U.img(b.thumb) || 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="5" height="7"><rect width="5" height="7" fill="#d9cfba"/></svg>');
    var v3 = new KShelf.Book3D($('ibig3d'), { cover: cover, title: b.title, author: b.author, pages: 220, rtl: /[؀-ۿ]/.test(b.title), width: 220 });
    KSO.reviews($('irev'), key);
    KAPI.photos(id).then(function (p) { var a = U.img(p.photo), c = U.img(p.photo2); if (a) v3.setCover(a); if (c && $('ipv')) $('ipv').innerHTML = '<img src="' + c + '" alt="' + esc(t('item.extraPhoto')) + '">'; }).catch(function () { });
    return function () { v3.destroy(); };
  }).catch(function (e) { view(notFound(U.friendly(e), '#market', t('item.backMarket'))); });
}
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-add]'); if (!b) return;
  var l = findL(+b.dataset.add); if (!l) return; addToCart(l);
  if ($('sgrid') && $('sres') && document.querySelector('[data-nav="market"][aria-current]')) drawMarket(); else { b.disabled = true; b.textContent = t('cart.in'); }
});

/* ============================ بيانات التوصيل (مشتركة) ============================ */
var FEES = null;
function loadFees() { if (FEES) return Promise.resolve(FEES); return KAPI.fees().then(function (f) { FEES = f && f.length ? f : KAPI.DEFAULT_FEES; return FEES; }).catch(function () { FEES = KAPI.DEFAULT_FEES; return FEES; }); }
function feeOf(gov) { var f = (FEES || []).filter(function (x) { return x.gov === gov; })[0]; return f ? f.fee : 0; }
function govOptions(sel, withFee) { return '<option value="">' + esc(t('form.pickGov')) + '</option>' + (FEES || []).map(function (f) { return '<option value="' + esc(f.gov) + '"' + (f.gov === sel ? ' selected' : '') + '>' + esc(f.gov) + (withFee ? ' — ' + esc(money(f.fee)) : '') + '</option>'; }).join(''); }
function deliveryFields(info) {
  return '<fieldset><legend>' + esc(t('form.deliveryLegend')) + '</legend><label>' + esc(t('form.fullName')) + '<input name="name" autocomplete="name" maxlength="80" required value="' + esc(info.name || (KA.user && KA.user.name) || '') + '"></label>' +
    '<div class="two"><label>' + esc(t('form.phone')) + '<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="15" required value="' + esc(info.phone || '') + '"></label>' +
    '<label>' + esc(t('form.whatsapp')) + '<input name="whatsapp" type="tel" inputmode="tel" maxlength="15" required value="' + esc(info.whatsapp || '') + '"></label></div>' +
    '<label class="chk"><input type="checkbox" name="same"> <span>' + esc(t('form.sameWa')) + '</span></label>' +
    '<label>' + esc(t('form.gov')) + '<select name="gov" id="cgov" required>' + govOptions(info.gov, true) + '</select></label>' +
    '<label>' + esc(t('form.address')) + '<textarea name="address" maxlength="300" required>' + esc(info.address || '') + '</textarea></label>' +
    '<label>' + esc(t('form.notes')) + '<textarea name="notes" maxlength="300" style="min-height:60px"></textarea></label></fieldset>' +
    '<div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>';
}
function bindSame(f) {
  var same = f.same, wa = f.whatsapp, ph = f.phone;
  function sync() { if (same.checked) { wa.value = ph.value; wa.readOnly = true; } else wa.readOnly = false; }
  same.addEventListener('change', sync); ph.addEventListener('input', function () { if (same.checked) wa.value = ph.value; });
  if (wa.value && wa.value === ph.value) same.checked = true; sync();
}
function readDelivery(f) { return { p_name: f.name.value.trim(), p_phone: U.digits(f.phone.value), p_whatsapp: U.digits(f.whatsapp.value), p_gov: f.gov.value, p_address: f.address.value.trim(), p_notes: f.notes.value.trim() || null }; }
function checkDelivery(d) {
  if (d.p_name.length < 2) return t('form.e.name');
  if (!/^[0-9+ ]{8,15}$/.test(d.p_phone)) return t('form.e.phone');
  if (!/^[0-9+ ]{8,15}$/.test(d.p_whatsapp)) return t('form.e.wa');
  if (!d.p_gov) return t('form.e.gov');
  if (d.p_address.length < 8) return t('form.e.address');
  return '';
}
function saveInfo(d) { U.lsSet('kinfo', { name: d.p_name, phone: d.p_phone, whatsapp: d.p_whatsapp, gov: d.p_gov, address: d.p_address }); }
function showErr(id, m) { var e = $(id); e.textContent = m || ''; e.hidden = !m; if (m) e.scrollIntoView({ block: 'center' }); }
function gate(reasonKey, icon) { return '<section class="sec first"><div class="wrap"><div class="gate"><span class="gic">' + U.icon(icon || 'lock') + '</span><h2>' + esc(t('gate.title')) + '</h2><p class="muted">' + esc(t(reasonKey)) + '</p><div class="row"><button type="button" class="btn" data-needlogin="' + reasonKey + '">' + esc(t('login.go')) + '</button><a class="btn g" href="#">' + esc(t('gate.home')) + '</a></div></div></div></section>'; }

/* ============================ السلة + الدفع ============================ */
function pageCart() {
  view(loading());
  Promise.all([loadListings(true), loadFees()]).then(function () {
    var c = cart().filter(function (x) { return !!findL(x.id); });
    if (c.length !== cart().length) { setCart(c); U.toast(t('cart.someGone')); }
    if (!c.length) { view('<section class="sec first"><div class="wrap">' + demoBar() + '<h2>' + esc(t('nav.cart')) + '</h2><p class="empty">' + esc(t('cart.empty')) + '</p><a class="btn" href="#market">' + esc(t('cart.browse')) + '</a></div></section>'); return; }
    var info = U.lsGet('kinfo', {}), sub = c.reduce(function (a, x) { return a + findL(x.id).price; }, 0);
    view('<section class="sec first"><div class="wrap">' + demoBar() + '<h2>' + esc(t('cart.title')) + '</h2><div class="cartgrid"><div><h3>' + esc(t('cart.books')) + '</h3><div id="citems">' +
      c.map(function (x) { var l = findL(x.id), u = U.img(l.thumb); return '<div class="ci">' + (u ? '<img class="cv" src="' + u + '" alt="">' : '<span class="cv"></span>') + '<div class="gr"><b>' + esc(l.title) + '</b><br><span class="muted">' + esc(money(l.price)) + '</span></div><button type="button" class="btn g sm" data-rm="' + esc(l.id) + '">' + esc(t('common.remove')) + '</button></div>'; }).join('') +
      '</div><div class="sum"><div><span>' + esc(t('cart.books')) + '</span><span>' + esc(money(sub)) + '</span></div><div><span>' + esc(t('cart.ship')) + '</span><span id="sfee">' + esc(t('form.pickGov')) + '</span></div><div class="tot"><span>' + esc(t('cart.total')) + '</span><span id="stot">' + esc(money(sub)) + '</span></div></div><p class="muted">' + esc(t('cart.cod')) + '</p></div>' +
      '<form class="form" id="cform" novalidate>' + deliveryFields(info) + '<p class="fe" id="cerr" role="alert" hidden></p><button class="btn" id="cgo" type="submit">' + esc(t('cart.order')) + '</button></form></div></div></section>');
    bindSame($('cform'));
    var upd = function () { var g = $('cgov').value; $('sfee').textContent = g ? money(feeOf(g)) : t('form.pickGov'); $('stot').textContent = money(sub + (g ? feeOf(g) : 0)); };
    $('cgov').addEventListener('change', upd); upd();
    $('citems').addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (!b) return; setCart(cart().filter(function (x) { return x.id !== +b.dataset.rm; })); pageCart(); });
    $('cform').addEventListener('submit', function (e) { e.preventDefault(); submitOrder(e.target, c); });
  }).catch(function (e) { view(notFound(U.friendly(e), '#market', t('item.backMarket'))); });
}
function submitOrder(f, c) {
  showErr('cerr', ''); if (f.website.value) return;
  var d = readDelivery(f); d.p_ids = c.map(function (x) { return x.id; });
  var bad1 = checkDelivery(d); if (bad1) return showErr('cerr', bad1);
  if (!U.need('need.order')) return;
  var b = $('cgo'); b.disabled = true; b.textContent = t('cart.sending');
  KAPI.order(d).then(function (res) {
    saveInfo(d);
    var snap = c.map(function (x) { var l = findL(x.id); return { title: l ? l.title : x.title, price: l ? l.price : x.price }; });
    U.lsSet('kdone', { id: res.order_id, kind: 'market', total: res.total, subtotal: res.subtotal, fee: res.ship_fee, name: d.p_name, phone: d.p_phone, gov: d.p_gov, address: d.p_address, items: snap });
    setCart([]); LC.t = 0; location.hash = 'done';
  }).catch(function (e) {
    b.disabled = false; b.textContent = t('cart.order'); showErr('cerr', U.friendly(e));
    if (e.message === 'unavailable') { LC.t = 0; setTimeout(pageCart, 1800); }
  });
}
function pageDone() {
  var d = U.lsGet('kdone', null);
  if (!d) { location.hash = 'orders'; return; }
  var wa = adminWa() ? '<a class="btn g" target="_blank" rel="noopener noreferrer" href="' + U.waLink(adminWa(), t('done.waText', { name: d.name, id: d.id })) + '">' + esc(t('done.wa')) + '</a>' : '';
  var req = d.kind === 'request', hasPrice = req && d.items[0] && d.items[0].price != null;
  view('<section class="sec first"><div class="wrap">' + demoBar() + '<div class="okbox"><h1>' + esc(t('done.title')) + ' ✓</h1><p>' + esc(t('done.orderNo')) + ' <b>#' + esc(d.id) + '</b></p><p>' + esc(t(req && !hasPrice ? 'done.callPrice' : 'done.call', { phone: d.phone })) + '</p>' +
    '<ul class="plain">' + d.items.map(function (i) { return '<li>' + esc(i.title) + (i.price != null ? ' — ' + esc(money(i.price)) : '') + '</li>'; }).join('') + '</ul>' +
    (req && !hasPrice ? '<div class="sum"><div><span>' + esc(t('cart.ship')) + ' (' + esc(d.gov) + ')</span><span>' + esc(money(d.fee)) + '</span></div><div class="tot"><span>' + esc(t('done.bookPrice')) + '</span><span>' + esc(t('done.priceLater')) + '</span></div></div>' :
      '<div class="sum"><div><span>' + esc(t('cart.books')) + '</span><span>' + esc(money(d.subtotal != null ? d.subtotal : d.items[0].price)) + '</span></div><div><span>' + esc(t('cart.ship')) + ' (' + esc(d.gov) + ')</span><span>' + esc(money(d.fee)) + '</span></div><div class="tot"><span>' + esc(t('done.totalCod')) + '</span><span>' + esc(money(d.total)) + '</span></div></div>') +
    '<p class="muted">' + esc(t('done.address')) + ' ' + esc(d.address) + '</p><div class="row"><a class="btn" href="#orders">' + esc(t('done.track')) + '</a><a class="btn g" href="#store">' + esc(t('done.continue')) + '</a>' + wa + '</div></div></div></section>');
}

/* ============================ المتجر: كتب الموقع بأسعارها ============================ */
var stt = { cat: '', q: '', sort: 'def', limit: 24 };
function scover(s) { return U.coverBox({ title: s.title, author: s.author, img: s.cover, alt: s.fallback }); }
function scard(s) {
  return '<article class="card"><a class="cl" href="#request/' + s.idx + '">' + (s.inStock ? '' : '<span class="pbadge out">' + esc(t('store.out')) + '</span>') + scover(s) + '<h3 dir="auto">' + esc(s.title) + '</h3></a><span class="muted" dir="auto">' + esc(s.author) + ' · ' + esc(catName(s.cat)) + '</span>' +
    (s.price != null ? '<b class="price">' + esc(money(s.price)) + '</b>' : '<span class="price none">' + esc(t('store.priceOnConfirm')) + '</span>') +
    '<a class="btn sm" href="#request/' + s.idx + '">' + esc(t(s.inStock ? 'store.order' : 'store.details')) + '</a></article>';
}
function storeRows() {
  var q = stt.q.toLowerCase(), r = KBK.storeList().filter(function (s) { return (!stt.cat || s.cat === stt.cat) && (!q || (s.title + ' ' + s.author).toLowerCase().indexOf(q) > -1); });
  if (stt.sort === 'low') r.sort(function (a, b) { return (a.price == null) - (b.price == null) || a.price - b.price; }); else if (stt.sort === 'high') r.sort(function (a, b) { return (a.price == null) - (b.price == null) || b.price - a.price; });
  return r;
}
function drawStore() {
  var r = storeRows(); $('stres').textContent = tn('count.books', r.length);
  $('stgrid').innerHTML = r.length ? r.slice(0, stt.limit).map(scard).join('') : '<p class="empty">' + esc(t('market.noMatch')) + '</p>';
  $('stmore').hidden = r.length <= stt.limit;
  [].forEach.call(document.querySelectorAll('#stchips .chip'), function (c) { c.setAttribute('aria-pressed', c.dataset.c === stt.cat); });
}
function pageStore() {
  view('<section class="sec first"><div class="wrap">' + demoBar() + '<div class="head"><div><span class="seclabel gold">' + U.icon('tag') + esc(t('store.label')) + '</span><h2>' + esc(t('store.title')) + '</h2><p class="muted">' + esc(t('store.sub')) + '</p></div><p id="stres" class="muted" aria-live="polite"></p></div>' +
    '<div class="tools"><label class="search">' + U.icon('search') + '<input id="stq" type="search" placeholder="' + esc(t('common.searchBook')) + '" value="' + esc(stt.q) + '" aria-label="' + esc(t('common.searchBook')) + '"></label>' +
    '<select id="stsort" aria-label="' + esc(t('common.sort')) + '"><option value="def">' + esc(t('sort.def')) + '</option><option value="low">' + esc(t('sort.low')) + '</option><option value="high">' + esc(t('sort.high')) + '</option></select></div>' +
    chipsHtml(stt.cat, 'stchips') + '<div class="grid" id="stgrid"></div><p style="text-align:center;margin-block-start:1.6rem"><button type="button" class="btn g" id="stmore" hidden>' + esc(t('common.showMore')) + '</button></p></div></section>');
  $('stsort').value = stt.sort; $('stsort').onchange = function () { stt.sort = this.value; stt.limit = 24; drawStore(); };
  $('stq').addEventListener('input', function () { stt.q = this.value.trim(); stt.limit = 24; drawStore(); });
  $('stchips').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) { stt.cat = b.dataset.c; stt.limit = 24; drawStore(); } });
  $('stmore').onclick = function () { stt.limit += 24; drawStore(); };
  drawStore();
}

/* ============================ صفحة كتاب المتجر + الطلب ============================ */
function pageRequest(idx) {
  var s = KBK.storeInfo(idx);
  if (!s || s.hidden) { view(notFound(t('request.notFound'), '#store', t('request.back'))); return; }
  var key = 'k' + (+idx);
  loadFees().then(function () {
    var info = U.lsGet('kinfo', {}), out = !s.inStock, hasPrice = s.price != null;
    view('<section class="sec first"><div class="wrap">' + demoBar() + '<a class="note" href="#store">← ' + esc(t('request.catalog')) + '</a><div class="bk"><div class="bkvisual"><div id="rbig3d"></div></div><div><span class="seclabel gold">' + U.icon('tag') + esc(t('store.label')) + '</span><h1 dir="auto">' + esc(s.title) + '</h1><p class="muted" dir="auto">' + esc(s.author) + '</p>' +
      '<p><span class="tag">' + esc(catName(s.cat)) + '</span> ' + (out ? '<span class="tag bad">' + esc(t('store.out')) + '</span>' : '<span class="tag ok">' + esc(t('store.available')) + '</span>') + '</p>' +
      (hasPrice ? '<b class="price" style="font-size:1.8rem">' + esc(money(s.price)) + '</b>' : '<p class="price none" style="font-size:1rem">' + esc(t('store.priceOnConfirm')) + '</p>') +
      '<p class="muted">' + esc(t(hasPrice ? 'request.priceNote' : 'request.noPriceNote')) + '</p>' +
      '<div class="row btns"><button type="button" class="btn g" data-share="' + key + '" data-title="' + esc(s.title) + '">' + U.icon('share') + esc(t('common.share')) + '</button></div>' + KSO.SH.bar(key) +
      '<ol class="steps"><li>' + esc(t('request.s1')) + '</li><li>' + esc(t('request.s2')) + '</li><li>' + esc(t('request.s3')) + '</li></ol></div></div>' +
      (out ? '<p class="alert">' + esc(t('request.outMsg')) + '</p>' : '<h2 style="margin-block-start:2rem">' + esc(t('request.formTitle')) + '</h2><form class="form" id="rform" novalidate>' + deliveryFields(info) +
        (hasPrice ? '<div class="sum"><div><span>' + esc(t('cart.books')) + '</span><span>' + esc(money(s.price)) + '</span></div><div><span>' + esc(t('cart.ship')) + '</span><span id="rfee">' + esc(t('form.pickGov')) + '</span></div><div class="tot"><span>' + esc(t('cart.total')) + '</span><span id="rtot">' + esc(money(s.price)) + '</span></div></div>' : '') +
        '<p class="fe" id="rerr" role="alert" hidden></p><button class="btn" id="rgo" type="submit">' + esc(t('request.send')) + '</button></form>') + '<div id="krev" style="margin-block-start:2rem"></div></div></section>');
    var v3 = new KShelf.Book3D($('rbig3d'), { cover: s.cover || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', alt: s.fallback, title: s.title, author: s.author, pages: 300, rtl: /[؀-ۿ]/.test(s.title), width: 220 });
    KSO.reviews($('krev'), key);
    if ($('rform')) {
      bindSame($('rform'));
      var upd = function () { if (!hasPrice) return; var g = $('cgov').value; $('rfee').textContent = g ? money(feeOf(g)) : t('form.pickGov'); $('rtot').textContent = money(s.price + (g ? feeOf(g) : 0)); };
      $('cgov').addEventListener('change', upd); upd();
      $('rform').addEventListener('submit', function (e) {
        e.preventDefault(); var f = e.target; showErr('rerr', ''); if (f.website.value) return;
        var d = readDelivery(f), m = checkDelivery(d); if (m) return showErr('rerr', m);
        if (!U.need('need.order')) return;
        d.p_title = s.title; d.p_author = s.author; d.p_ref = key; d.p_isbn = s.ref;
        var btn = $('rgo'); btn.disabled = true; btn.textContent = t('cart.sending');
        KAPI.request(d).then(function (res) {
          saveInfo(d); U.lsSet('kdone', { id: res.order_id, kind: 'request', fee: res.ship_fee, total: res.total, subtotal: res.price, name: d.p_name, phone: d.p_phone, gov: d.p_gov, address: d.p_address, items: [{ title: s.title, price: res.price }] }); location.hash = 'done';
        }).catch(function (x) { btn.disabled = false; btn.textContent = t('request.send'); showErr('rerr', U.friendly(x)); });
      });
    }
    return function () { v3.destroy(); };
  });
}

/* ============================ طلباتي ============================ */
var STEPS = ['new', 'confirmed', 'shipped', 'delivered'];
function track(o) {
  if (o.status === 'cancelled') return '<p class="tag bad">' + esc(t('orders.cancelled')) + '</p>';
  var cur = STEPS.indexOf(o.status);
  return '<ol class="track">' + STEPS.map(function (s, i) { return '<li class="' + (i < cur ? 'done' : i === cur ? 'now' : '') + '"><i></i><span>' + esc(t('orders.step.' + s)) + '</span></li>'; }).join('') + '</ol>';
}
function pageOrders() {
  if (!KA.user) { view(gate('need.orders', 'box')); return; }
  view('<section class="sec first"><div class="wrap">' + demoBar() + '<div class="head"><h2>' + esc(t('orders.title')) + '</h2><button type="button" class="btn g sm" id="oref">' + esc(t('common.refresh')) + '</button></div><div id="olist"><p class="empty">' + esc(t('common.loading')) + '</p></div></div></section>');
  var load = function () {
    KAPI.myOrders().then(function (rows) {
      var el = $('olist'); if (!el) return;
      if (!rows || !rows.length) { el.innerHTML = '<p class="empty">' + esc(t('orders.none')) + '</p><div class="row"><a class="btn" href="#store">' + esc(t('nav.store')) + '</a><a class="btn g" href="#market">' + esc(t('nav.market')) + '</a></div>'; return; }
      el.innerHTML = rows.map(function (o) {
        var req = o.kind === 'request', priced = !(req && !o.subtotal);
        return '<article class="box"><div class="head"><h2>' + esc(t('orders.no', { id: o.id })) + ' <span class="tag">' + esc(t(req ? 'orders.kindReq' : 'orders.kindMarket')) + '</span></h2><span class="muted">' + esc(U.date(o.created_at)) + '</span></div>' + track(o) +
          '<ul class="plain">' + o.items.map(function (i) { return '<li>' + esc(i.title) + (i.price != null ? ' — ' + esc(money(i.price)) : '') + '</li>'; }).join('') + '</ul>' +
          '<p class="muted">' + esc(o.gov) + ' · ' + esc(o.address) + '</p><p>' + (priced ? esc(t('orders.sum', { sub: money(o.subtotal), ship: money(o.ship_fee) })) + ' = <b>' + esc(money(o.total)) + '</b> ' + esc(t('orders.cod')) : esc(t('orders.priceLater', { ship: money(o.ship_fee) }))) + '</p></article>';
      }).join('');
    }).catch(function (e) { var el = $('olist'); if (el) el.innerHTML = '<p class="empty">' + esc(U.friendly(e)) + '</p>'; });
  };
  $('oref').onclick = load; load();
}

/* ============================ بيع كتاب ============================ */
function shrink(file, max, q) {
  return new Promise(function (res, rej) {
    var im = new Image(), u = URL.createObjectURL(file);
    im.onload = function () {
      var s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s));
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      var out = c.toDataURL('image/jpeg', q); while (out.length > 260000 && q > 0.35) { q -= 0.1; out = c.toDataURL('image/jpeg', q); } res(out);
    };
    im.onerror = function () { URL.revokeObjectURL(u); rej(new Error(t('form.e.image'))); };
    im.src = u;
  });
}
/* validation لحظي في نموذج البيع: نفس الرسائل (form.e.*) وكلاس .fe، والرسالة بتظهر تحت الحقل بس لما يبقى فيه خطأ. */
var SELL_RULES = {
  title: function (f) { return f.title.value.trim() ? '' : t('form.e.title'); },
  price: function (f) { var p = U.digits(f.price.value); return /^\d{1,6}$/.test(p) && +p >= 1 && +p <= 100000 ? '' : t('form.e.price'); },
  photo: function (f) { return f.photo.files[0] ? '' : t('form.e.photo'); },
  sname: function (f) { return f.sname.value.trim().length >= 2 ? '' : t('form.e.name'); },
  sphone: function (f) { return /^[0-9+ ]{8,15}$/.test(U.digits(f.sphone.value)) ? '' : t('form.e.phone'); },
  sgov: function (f) { return f.sgov.value ? '' : t('form.e.gov'); },
  saddr: function (f) { return f.saddr.value.trim().length >= 8 ? '' : t('form.e.address'); },
  ok: function (f) { return f.ok.checked ? '' : t('form.e.agree'); }
};
function sellFieldErr(f, name, msg) {
  var i = f[name], id = 'fe-s-' + name, e = $(id);
  if (msg) {
    if (!e) { e = document.createElement('small'); e.className = 'fe'; e.id = id; i.closest('label').appendChild(e); }
    e.textContent = msg; e.hidden = false; i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', id);
  } else { if (e) e.hidden = true; i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); }
  return !msg;
}
function sellCheck(f, name) { return sellFieldErr(f, name, SELL_RULES[name](f)); }
function bindSellLive(f) {
  var touched = {};
  function onEvt(e) { var n = e.target && e.target.name; if (!SELL_RULES[n]) return; if (e.type === 'blur') { if (touched[n] || e.target.value || e.target.type === 'file' || e.target.type === 'checkbox') { touched[n] = true; sellCheck(f, n); } } else { touched[n] = true; if (e.target.getAttribute('aria-invalid') || e.type === 'change') sellCheck(f, n); } }
  f.addEventListener('focusout', function (e) { onEvt({ type: 'blur', target: e.target }); });
  f.addEventListener('input', onEvt); f.addEventListener('change', onEvt);
}
function pageSell() {
  if (!KA.user) { view(gate('need.sell', 'tag')); return; }
  loadFees().then(function () {
    var info = U.lsGet('kseller', {});
    view('<section class="sec first"><div class="wrap">' + demoBar() + '<h2>' + esc(t('sell.title')) + '</h2><p class="muted" style="max-width:40rem">' + esc(t('sell.sub')) + '</p>' +
      '<form class="form" id="sform" novalidate><fieldset><legend>' + esc(t('sell.bookData')) + '</legend><label>' + esc(t('sell.bookName')) + '<input name="title" maxlength="200" required></label><label>' + esc(t('sell.author')) + '<input name="author" maxlength="200"></label>' +
      '<div class="two"><label>' + esc(t('common.category')) + '<select name="category">' + KBK.CAT_KEYS.map(function (k) { return '<option value="' + k + '">' + esc(catName(k)) + '</option>'; }).join('') + '</select></label><label>' + esc(t('sell.cond')) + '<select name="cond"><option value="used">' + esc(condName('used')) + '</option><option value="new">' + esc(condName('new')) + '</option></select></label></div>' +
      '<label>' + esc(t('sell.price')) + '<input name="price" inputmode="numeric" maxlength="6" required></label><label>' + esc(t('sell.descr')) + '<textarea name="descr" maxlength="1000"></textarea></label>' +
      '<label>' + esc(t('sell.photo')) + '<input name="photo" type="file" accept="image/*" required></label><label>' + esc(t('sell.photo2')) + '<input name="photo2" type="file" accept="image/*"></label><div class="pv" id="spv"></div></fieldset>' +
      '<fieldset><legend>' + esc(t('sell.yourData')) + '</legend><label>' + esc(t('form.fullName')) + '<input name="sname" autocomplete="name" maxlength="80" required value="' + esc(info.name || (KA.user && KA.user.name) || '') + '"></label>' +
      '<label>' + esc(t('sell.phone')) + '<input name="sphone" type="tel" inputmode="tel" maxlength="15" required value="' + esc(info.phone || '') + '"></label>' +
      '<label>' + esc(t('form.gov')) + '<select name="sgov" required>' + govOptions(info.gov, false) + '</select></label><label>' + esc(t('sell.pickupAddr')) + '<textarea name="saddr" maxlength="300" required>' + esc(info.addr || '') + '</textarea></label></fieldset>' +
      '<label class="chk"><input type="checkbox" name="ok"> <span>' + esc(t('sell.agree')) + '</span></label>' +
      '<div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div><p class="fe" id="serr" role="alert" hidden></p><button class="btn" id="sgo" type="submit">' + esc(t('sell.send')) + '</button></form></div></section>');
    $('sform').addEventListener('change', function (e) {
      if (e.target.type !== 'file') return; var box = $('spv'); box.innerHTML = '';
      ['photo', 'photo2'].forEach(function (n) { var f = $('sform')[n].files[0]; if (f) { var im = document.createElement('img'); im.src = URL.createObjectURL(f); im.alt = ''; box.appendChild(im); } });
    });
    bindSellLive($('sform'));
    $('sform').addEventListener('submit', function (e) { e.preventDefault(); submitListing(e.target); });
  }).catch(function (e) { view(notFound(U.friendly(e), '#market', t('item.backMarket'))); });
}
function submitListing(f) {
  showErr('serr', ''); if (f.website.value) return;
  var badF = Object.keys(SELL_RULES).filter(function (n) { return !sellCheck(f, n); });
  if (badF.length) { showErr('serr', SELL_RULES[badF[0]](f)); f[badF[0]].focus(); return; }
  var price = U.digits(f.price.value), d = { p_title: f.title.value.trim(), p_author: f.author.value.trim() || null, p_category: f.category.value, p_cond: f.cond.value, p_price: +price, p_descr: f.descr.value.trim() || null,
    p_seller_name: f.sname.value.trim(), p_seller_phone: U.digits(f.sphone.value), p_seller_gov: f.sgov.value, p_seller_address: f.saddr.value.trim() };
  if (!d.p_title) return showErr('serr', t('form.e.title'));
  if (!/^\d{1,6}$/.test(price) || d.p_price < 1 || d.p_price > 100000) return showErr('serr', t('form.e.price'));
  if (!f.photo.files[0]) return showErr('serr', t('form.e.photo'));
  if (d.p_seller_name.length < 2) return showErr('serr', t('form.e.name'));
  if (!/^[0-9+ ]{8,15}$/.test(d.p_seller_phone)) return showErr('serr', t('form.e.phone'));
  if (!d.p_seller_gov) return showErr('serr', t('form.e.gov'));
  if (d.p_seller_address.length < 8) return showErr('serr', t('form.e.address'));
  if (!f.ok.checked) return showErr('serr', t('form.e.agree'));
  var b = $('sgo'); b.disabled = true; b.textContent = t('sell.preparing');
  var work = [shrink(f.photo.files[0], 760, 0.72), shrink(f.photo.files[0], 260, 0.65)];
  if (f.photo2.files[0]) work.push(shrink(f.photo2.files[0], 760, 0.72));
  Promise.all(work).then(function (p) {
    d.p_photo = p[0]; d.p_thumb = p[1]; d.p_photo2 = p[2] || null; b.textContent = t('cart.sending'); return KAPI.submit(d);
  }).then(function () {
    U.lsSet('kseller', { name: d.p_seller_name, phone: d.p_seller_phone, gov: d.p_seller_gov, addr: d.p_seller_address });
    view('<section class="sec first"><div class="wrap">' + demoBar() + '<div class="okbox"><h1>' + esc(t('sell.doneTitle')) + ' ✓</h1><p>' + esc(t('sell.doneBody', { phone: d.p_seller_phone })) + '</p><div class="row"><a class="btn" href="#sell">' + esc(t('sell.another')) + '</a><a class="btn g" href="#market">' + esc(t('nav.market')) + '</a></div></div></div></section>');
    window.scrollTo(0, 0);
  }).catch(function (e) { b.disabled = false; b.textContent = t('sell.send'); showErr('serr', e && e.message && !/^[a-z_]+$/.test(e.message) && !/HTTP|fetch/i.test(e.message) && !/does not exist|PGRST/.test(e.message) ? e.message : U.friendly(e)); });
}

KR.add({ market: pageMarket, shop: pageMarket, item: pageItem, cart: pageCart, done: pageDone, store: pageStore, request: pageRequest, orders: pageOrders, sell: pageSell });
window.KShop = { badge: badge, lcard: lcard, scard: scard, loadListings: loadListings, loadFees: loadFees, findL: findL, cart: cart, demoBar: demoBar, view: view, gate: gate, adminWa: adminWa, catName: catName, condName: condName, shrink: shrink, FEES: function () { return FEES; } };
})();
