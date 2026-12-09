/* كتابي: لوحة الأدمن. أقسام منظّمة بصلاحيات: نظرة عامة، طلبات، طلبات بيع، المتجر والأسعار، المجتمع، تقييمات، مستخدمين، فريق، إعدادات، سجل. */
(function () {
'use strict';
var U = window.KU, esc = U.esc, $ = U.$, money = U.money, AD = KAPI.admin;
var SECS = [['overview', 'chart', 'adm.overview', null], ['orders', 'box', 'adm.orders', 'orders'], ['listings', 'tag', 'adm.listings', 'listings'], ['store', 'book', 'adm.store', 'catalog'], ['community', 'comment', 'adm.community', 'community'],
  ['reviews', 'star', 'adm.reviews', 'reviews'], ['users', 'users', 'adm.users', 'users'], ['team', 'shield', 'adm.team', 'team'], ['settings', 'gear', 'adm.settings', 'settings'], ['audit', 'info', 'adm.audit', 'audit']];
var D = { cur: null, timer: 0, govs: null };
/* حالة الفلاتر والصفحة لكل قسم (بتفضل محفوظة لحد ما تقفل اللوحة). status فاضي = الكل. */
var OS = { q: '', status: '', kind: '', gov: '', from: '', to: '', min: '', max: '', sort: 'newest', page: 1, limit: 20 };
var LS = { q: '', status: 'pending', category: '', cond: '', from: '', to: '', min: '', max: '', sort: 'newest', page: 1, limit: 20 };
var ROLE_PERMS = { admin: ['orders', 'listings', 'catalog', 'community', 'reviews', 'users', 'settings', 'audit'], moderator: ['community', 'reviews'], orders: ['orders', 'listings'], catalog: ['catalog'], owner: [] };
var ALL_PERMS = ROLE_PERMS.admin;
function can(p) { return !p || KA.can(p); }
function main() { return $('admmain'); }
function errBox(e) { return '<p class="empty">' + esc(U.friendly(e)) + '</p>'; }
function pill(s) { return '<span class="statpill ' + esc(s) + '">' + esc(t('st.' + s)) + '</span>'; }
function copyBtn(txt, label) { return '<button type="button" class="btn g sm" data-copy="' + esc(txt) + '">' + esc(label || t('adm.copy')) + '</button>'; }
function nextStatuses(s) { return { 'new': ['confirmed', 'cancelled'], confirmed: ['shipped', 'delivered', 'cancelled'], shipped: ['delivered', 'cancelled'] }[s] || []; }

/* ---------- أدوات الفلاتر وترقيم الصفحات (مشتركة بين الطلبات والإعلانات) ---------- */
var PAGE_SIZES = { orders: [10, 20, 50, 100], listings: [10, 20, 50] }; /* حدود الـ API: 100 للطلبات و50 للعروض */
function digitsInt(v) { var d = U.digits(String(v == null ? '' : v)); return /^[0-9]{1,9}$/.test(d) ? +d : null; }
/* 'YYYY-MM-DD' (يوم محلي) → لحظة ISO. plus=1 بيدّي بداية اليوم اللي بعده (نهاية مش شاملة) */
function dayIso(s, plus) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3] + (plus || 0)).toISOString() : null; }
/* فلاتر S → query الـ API. kmin/kmax = أسماء حدّي المبلغ (min_total/max_total للطلبات، min_price/max_price للعروض) */
function buildQuery(S, extra, kmin, kmax) {
  var q = { sort: S.sort }, lo = digitsInt(S.min), hi = digitsInt(S.max), f = dayIso(S.from), b = dayIso(S.to, 1);
  if (S.status) q.status = S.status; if (S.q) q.q = S.q;
  extra.forEach(function (k) { if (S[k]) q[k] = S[k]; });
  if (lo != null) q[kmin] = lo; if (hi != null) q[kmax] = hi; if (f) q.created_from = f; if (b) q.created_before = b;
  return q;
}
/* بيرجّع مفتاح رسالة الخطأ لو الفلاتر متعارضة (وساعتها مفيش طلب بيتبعت) */
function rangeError(S) {
  var lo = digitsInt(S.min), hi = digitsInt(S.max);
  if (S.from && S.to && S.from > S.to) return 'adm.f.dateErr';
  return lo != null && hi != null && lo > hi ? 'adm.f.rangeErr' : '';
}
function activeAdv(S, keys) { return keys.filter(function (k) { return S[k] !== '' && S[k] != null; }).length + (S.sort !== 'newest' ? 1 : 0); }
function pager(meta, sizes) {
  var p = meta.page, n = meta.pages, total = meta.total, lim = meta.limit; if (!total) return '';
  var nums = [], last = 0, i;
  for (i = 1; i <= n; i++) if (i === 1 || i === n || Math.abs(i - p) <= 1) { if (last && i - last > 1) nums.push('…'); nums.push(i); last = i; }
  return '<nav class="pager" aria-label="' + esc(t('pg.nav')) + '"><span class="muted">' + esc(t('pg.showing', { from: I18N.num((p - 1) * lim + 1), to: I18N.num(Math.min(total, p * lim)), total: I18N.num(total) })) + '</span><div class="pgn">' +
    '<button type="button" class="pill" data-pg="' + (p - 1) + '"' + (p <= 1 ? ' disabled' : '') + '>' + esc(t('pg.prev')) + '</button>' +
    nums.map(function (x) { return x === '…' ? '<span class="muted" aria-hidden="true">…</span>' : '<button type="button" class="pill" data-pg="' + x + '" aria-pressed="' + (x === p) + '"' + (x === p ? ' aria-current="page"' : '') + ' aria-label="' + esc(t('pg.goto', { p: x })) + '">' + I18N.num(x) + '</button>'; }).join('') +
    '<button type="button" class="pill" data-pg="' + (p + 1) + '"' + (p >= n ? ' disabled' : '') + '>' + esc(t('pg.next')) + '</button></div>' +
    '<label class="pgl">' + esc(t('pg.perPage')) + ' <select data-limit>' + sizes.map(function (s) { return '<option value="' + s + '"' + (s === lim ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label></nav>';
}
function sortSel(S, keys) { return '<label class="fctl"><span>' + esc(t('adm.f.sort')) + '</span><select data-f="sort">' + keys.map(function (k) { return '<option value="' + k + '"' + (S.sort === k ? ' selected' : '') + '>' + esc(t('adm.sort.' + k)) + '</option>'; }).join('') + '</select></label>'; }
function dateRangeCtl(S) { return '<label class="fctl"><span>' + esc(t('adm.f.from')) + '</span><input type="date" data-f="from" value="' + esc(S.from) + '"></label><label class="fctl"><span>' + esc(t('adm.f.to')) + '</span><input type="date" data-f="to" value="' + esc(S.to) + '"></label>'; }
function numCtl(S, key, label) { return '<label class="fctl"><span>' + esc(label) + '</span><input type="number" min="0" inputmode="numeric" data-f="' + key + '" value="' + esc(S[key]) + '"></label>'; }
/* ربط أحداث الفلاتر والصفحات (خصائص on* مش addEventListener عشان إعادة الرسم متكرّرش المعالجات) */
function bindList(S, load, onClickExtra) {
  var m = main(), deb = U.debounce(function () { S.page = 1; load(); }, 320);
  m.oninput = function (e) { var el = e.target.closest('[data-f]'); if (!el || el.tagName === 'SELECT' || el.type === 'date') return; S[el.dataset.f] = el.value.trim(); deb(); };
  m.onchange = function (e) {
    var el = e.target.closest('[data-f]'), l = e.target.closest('[data-limit]');
    if (el && (el.tagName === 'SELECT' || el.type === 'date')) { S[el.dataset.f] = el.value; S.page = 1; load(); }
    if (l) { S.limit = +l.value; S.page = 1; load(); }
  };
  m.onclick = function (e) {
    var b = e.target.closest('[data-pg]');
    if (b) { if (b.disabled) return; S.page = +b.dataset.pg; load(true); return; }
    if ((b = e.target.closest('[data-adv]'))) { var box = $('advf'); box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); return; }
    onClickExtra(e);
  };
}
function toPageTop() { var el = $('ffbar'); if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); }

/* ---------- الإطار ---------- */
function page(sec) {
  if (!KA.user) { KShop.view(KShop.gate('need.admin', 'shield')); return; }
  if (!KA.user.admin) { KShop.view('<section class="sec first"><div class="wrap"><div class="gate"><span class="gic">' + U.icon('shield') + '</span><h2>' + esc(t('adm.noAccess')) + '</h2><p class="muted">' + esc(t('adm.noAccessD')) + '</p><a class="btn" href="#">' + esc(t('gate.home')) + '</a></div></div></section>'); return; }
  sec = sec && SECS.some(function (s) { return s[0] === sec && can(s[3]); }) ? sec : 'overview'; D.cur = sec;
  var role = KA.user.role || 'admin';
  KShop.view('<div class="wrap">' + KShop.demoBar() + '<div class="adm"><nav class="admnav" aria-label="' + esc(t('adm.title')) + '"><div class="admwho"><b>' + esc(KA.user.name || KA.user.email) + '</b>' + esc(t('role.' + role)) + '</div>' +
    SECS.filter(function (s) { return can(s[3]); }).map(function (s) { return '<button type="button" data-sec="' + s[0] + '"' + (s[0] === sec ? ' aria-current="page"' : '') + '>' + U.icon(s[1]) + '<span>' + esc(t(s[2])) + '</span><span class="bdg" id="bd-' + s[0] + '" hidden></span></button>'; }).join('') + '</nav><div class="admmain" id="admmain"><div class="skel" style="height:240px"></div></div></div>');
  var root = $('view');
  root.onclick = function (e) {
    var b = e.target.closest('[data-sec]'); if (b) { location.hash = 'admin/' + b.dataset.sec; return; }
    var c = e.target.closest('[data-copy]'); if (c) { U.copy(c.dataset.copy).then(function () { U.toast(t('common.copied')); }); }
  };
  clearInterval(D.timer);
  (R[sec] || R.overview)();
  if (sec === 'orders' || sec === 'listings' || sec === 'overview') D.timer = setInterval(function () { if (document.hidden || !$('admmain') || (document.querySelector('.modal'))) return; var ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && $('admmain').contains(ae)) return; /* مش بنحدّث والأدمن بيكتب في فلتر أو ملاحظة */ if (D.cur === 'orders' || D.cur === 'listings') R[D.cur](true); else if (D.cur === 'overview') R.overview(true); }, 45000);
  badges();
  return function () { clearInterval(D.timer); };
}
function badges() {
  if (can('orders') || can('community')) AD.stats().then(function (s) { if (can('orders')) setBadge('orders', (s.orders_by_status || {})['new'] || 0); if (can('community')) setBadge('community', +s.reports_open || 0); }).catch(function () { });
  if (can('listings')) AD.listingsStats(false).then(function (s) { setBadge('listings', (s.by_status || {}).pending || 0); }).catch(function () { });
}
function setBadge(k, n) { var b = $('bd-' + k); if (b) { b.hidden = !n; b.textContent = n; } }

var R = {};
/* ---------- نظرة عامة ---------- */
function spark(daily) {
  var w = 560, h = 120, p = 18, max = Math.max(1, Math.max.apply(null, daily.map(function (d) { return d.n; }))), n = daily.length;
  var pts = daily.map(function (d, i) { return [p + i * (w - 2 * p) / (n - 1 || 1), h - p - (d.n / max) * (h - 2 * p)]; });
  var line = pts.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
  return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(t('adm.ordersLast14')) + '" preserveAspectRatio="none"><path class="ar" d="' + line + ' L' + pts[n - 1][0] + ',' + (h - p) + ' L' + pts[0][0] + ',' + (h - p) + 'Z"/><path class="ln" d="' + line + '"/>' + pts.map(function (q, i) { return daily[i].n ? '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3" fill="var(--pri)"/>' : ''; }).join('') +
    '<text x="' + p + '" y="' + (h - 3) + '">' + esc(daily[0].d.slice(5)) + '</text><text x="' + (w - p) + '" y="' + (h - 3) + '" text-anchor="end">' + esc(daily[n - 1].d.slice(5)) + '</text></svg>';
}
/* ---------- الرسومات (SVG بالكود، من غير مكتبات): نفس أسلوب spark: viewBox + أصناف CSS + aria-label ---------- */
var ST_KEYS = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];
function isRtl() { return document.documentElement.dir === 'rtl'; }
/* أعمدة: الطلبات حسب الحالة. الإحداثيات LTR (CSS direction:ltr) وبتتعكس في RTL. العمود بيفتح الطلبات بنفس الحالة. */
function statusChart(by) {
  var vals = ST_KEYS.map(function (k) { return +by[k] || 0; }), total = vals.reduce(function (a, b) { return a + b; }, 0);
  if (!total) return '<p class="muted">' + esc(t('adm.noOrders')) + '</p>';
  var w = 440, h = 176, p = 16, top = 24, base = h - 30, n = ST_KEYS.length, slot = (w - 2 * p) / n, bw = Math.min(54, slot * 0.6), max = Math.max.apply(null, vals), rtl = isRtl();
  var bars = ST_KEYS.map(function (k, i) {
    var cx = p + slot * (rtl ? n - 1 - i : i) + slot / 2, bh = vals[i] ? Math.max(3, vals[i] / max * (base - top)) : 0, label = t('st.' + k), tip = label + ': ' + vals[i];
    return '<g class="cbar" data-gost="' + k + '" role="link" tabindex="0" aria-label="' + esc(tip) + '"><title>' + esc(tip) + '</title><rect class="b b-' + k + '" x="' + (cx - bw / 2).toFixed(1) + '" y="' + (base - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="4"/>' +
      '<text class="v" x="' + cx.toFixed(1) + '" y="' + (base - bh - 6).toFixed(1) + '" text-anchor="middle">' + esc(I18N.num(vals[i])) + '</text><text x="' + cx.toFixed(1) + '" y="' + (base + 17) + '" text-anchor="middle">' + esc(label) + '</text></g>';
  }).join('');
  var aria = t('adm.chart.status') + ': ' + ST_KEYS.map(function (k, i) { return t('st.' + k) + ' ' + vals[i]; }).join('، ');
  return '<div class="chartwrap"><svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="group" aria-label="' + esc(aria) + '"><line class="grid" x1="' + p + '" y1="' + base + '" x2="' + (w - p) + '" y2="' + base + '"/>' + bars + '</svg></div>';
}
/* أشرطة أفقية: مبيعات (عروض اتباعت) حسب الفئة، الأعلى أول، لحد 8 فئات. rows = [{category, count, total}] */
function salesChart(rows) {
  rows = (rows || []).slice(0, 8);
  if (!rows.length) return '<p class="muted">' + esc(t('adm.chart.noSales')) + '</p>';
  var w = 440, rh = 30, lbl = 118, vw = 100, p = 6, h = rows.length * rh + 2 * p, span = w - lbl - vw - p, rtl = isRtl(), ox = rtl ? w - lbl : lbl;
  var max = Math.max.apply(null, rows.map(function (r) { return r.total; })) || 1;
  var bars = rows.map(function (c, i) {
    var name = KShop.catName(c.category), short = name.length > 19 ? name.slice(0, 18) + '…' : name, len = Math.max(3, c.total / max * span), cy = p + i * rh + rh / 2;
    var x = rtl ? ox - len : ox, tx = rtl ? x - 6 : ox + len + 6, tip = t('adm.chart.tip', { c: name, total: money(c.total), n: I18N.num(c.count) });
    return '<g class="cbar" tabindex="0" role="img" aria-label="' + esc(tip) + '"><title>' + esc(tip) + '</title><text x="' + (rtl ? w - 6 : lbl - 8) + '" y="' + (cy + 4) + '" text-anchor="end">' + esc(short) + '</text>' +
      '<rect class="b b-cat" x="' + x.toFixed(1) + '" y="' + (cy - 8) + '" width="' + len.toFixed(1) + '" height="16" rx="4"/><text class="v" x="' + tx.toFixed(1) + '" y="' + (cy + 4) + '" text-anchor="' + (rtl ? 'end' : 'start') + '">' + esc(money(c.total)) + '</text></g>';
  }).join('');
  var aria = t('adm.chart.sales') + ': ' + rows.map(function (c) { return KShop.catName(c.category) + ' ' + money(c.total); }).join('، ');
  return '<div class="chartwrap"><svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="group" aria-label="' + esc(aria) + '">' + bars + '</svg></div>';
}
R.overview = function () {
  var co = can('orders'), cl = can('listings'), none = function () { return null; };
  Promise.all([AD.stats(), co ? AD.ordersPage({ status: 'new', limit: 5 }).catch(none) : null, cl ? AD.listingsPage({ status: 'pending', limit: 5 }).catch(none) : null, cl ? AD.listingsStats(true).catch(none) : null]).then(function (r) {
    var s = r[0], by = s.orders_by_status || {}, newO = r[1] ? r[1].data : [], pend = r[2] ? r[2].data : [], ls = r[3];
    if (!main()) return;
    main().innerHTML = '<div class="head"><div><h2>' + esc(t('adm.overview')) + '</h2><p class="muted">' + esc(t('adm.updated', { t: U.date(new Date().toISOString(), { timeStyle: 'short' }) })) + '</p></div><button type="button" class="btn g sm" data-r>' + esc(t('common.refresh')) + '</button></div>' +
      '<div class="kpis">' + kpi(by['new'] || 0, t('adm.k.newOrders'), 'var(--acc)') + kpi(s.listings_pending, t('adm.k.pendingListings'), 'var(--dn)') + kpi(money(s.revenue_30), t('adm.k.rev30'), 'var(--up)') + kpi(money(s.revenue), t('adm.k.revTotal'), 'var(--pri)') + kpi(s.users, t('adm.k.users') + ' (+' + s.users_7 + ' / 7d)', '#3f5670') + kpi(s.posts, t('adm.k.posts'), '#6e3640') + kpi(s.reports_open, t('adm.k.reports'), 'var(--dn)') + kpi(s.listings_approved, t('adm.k.liveListings'), '#7c917f') + '</div>' +
      '<div class="panel"><h3>' + U.icon('chart') + esc(t('adm.ordersLast14')) + '</h3>' + spark(s.daily || []) + '</div>' +
      (co || (cl && ls) ? '<div class="cols">' + (co ? '<div class="panel"><h3>' + U.icon('box') + esc(t('adm.chart.status')) + '</h3>' + statusChart(by) + '</div>' : '') +
        (cl && ls ? '<div class="panel"><h3>' + U.icon('tag') + esc(t('adm.chart.sales')) + '</h3><p class="muted" style="margin:0 0 .6rem;font-size:.88rem">' + esc(t('adm.chart.salesHint')) + '</p>' + salesChart(ls.sales_by_category) + (ls.sales_truncated ? '<p class="muted" style="margin:.5rem 0 0;font-size:.85rem">' + esc(t('adm.chart.trunc')) + '</p>' : '') + '</div>' : '') + '</div>' : '') +
      '<div class="cols">' + '<div class="panel"><h3>' + U.icon('box') + esc(t('adm.needAction')) + '</h3>' + (newO.length ? newO.map(function (o) { return '<p style="margin:.3rem 0"><a href="#admin/orders"><b>#' + esc(o.id) + '</b> ' + esc(o.name) + '</a> <span class="muted">· ' + esc(money(o.total)) + ' · ' + esc(U.when(o.created_at)) + '</span></p>'; }).join('') : '<p class="muted">' + esc(t('adm.nothing')) + '</p>') + '</div>' +
      '<div class="panel"><h3>' + U.icon('tag') + esc(t('adm.pendingSell')) + '</h3>' + (pend.length ? pend.map(function (l) { return '<p style="margin:.3rem 0"><a href="#admin/listings"><b dir="auto">' + esc(l.title) + '</b></a> <span class="muted">· ' + esc(money(l.price)) + ' · ' + esc(l.seller_name) + '</span></p>'; }).join('') : '<p class="muted">' + esc(t('adm.nothing')) + '</p>') + '</div></div>';
    /* عمود الحالة بيفتح الطلبات بنفس الفلتر (بالماوس أو Enter/Space) */
    function go(g) { OS.status = g.dataset.gost; OS.page = 1; location.hash = 'admin/orders'; }
    main().onclick = function (e) { if (e.target.closest('[data-r]')) { AD.refresh(); R.overview(); badges(); return; } var g = e.target.closest('[data-gost]'); if (g) go(g); };
    main().onkeydown = function (e) { var g = e.target.closest && e.target.closest('[data-gost]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(g); } };
  }).catch(function (e) { if (main()) main().innerHTML = errBox(e); });
};
function kpi(v, label, c) { return '<div class="kpi" style="--c:' + c + '"><b>' + esc(typeof v === 'number' ? I18N.num(v) : v) + '</b><span>' + esc(label) + '</span></div>'; }

/* ---------- الطلبات ---------- */
function orderCard(o) {
  var items = o.items || [], req = o.kind === 'request', fin = o.status === 'delivered' || o.status === 'cancelled', nx = nextStatuses(o.status);
  var wa = U.waLink(o.whatsapp, t('adm.waOrder', { name: o.name, id: o.id }));
  var sellers = !req ? items.map(function (i) { return '<div class="pick"><b dir="auto">' + esc(i.title) + '</b> — ' + esc(money(i.price)) + '<br><span class="muted">' + esc(t('adm.pickFrom')) + ' ' + esc(i.seller_name || '') + ' · <a href="' + U.telLink(i.seller_phone || '') + '">' + esc(i.seller_phone || '') + '</a> · ' + esc(i.seller_gov || '') + ' · ' + esc(i.seller_address || '') + '</span></div>'; }).join('') : '<ul class="plain">' + items.map(function (i) { return '<li dir="auto"><b>' + esc(i.title) + '</b>' + (i.author ? ' · ' + esc(i.author) : '') + (i.price != null ? ' — ' + esc(money(i.price)) : '') + '</li>'; }).join('') + '</ul>';
  var summary = '#' + o.id + ' ' + o.name + ' ' + o.phone + '\n' + o.gov + ' - ' + o.address + '\n' + items.map(function (i) { return '- ' + i.title; }).join('\n') + '\n' + t('cart.total') + ': ' + money(o.total);
  return '<article class="ocard" data-oid="' + esc(o.id) + '"><header><h3 style="margin:0">#' + esc(o.id) + ' ' + pill(o.status) + ' <span class="tag">' + esc(t(req ? 'orders.kindReq' : 'orders.kindMarket')) + '</span></h3><span class="muted">' + esc(U.date(o.created_at)) + '</span></header>' +
    '<div class="kv"><div><b>' + esc(t('adm.customer')) + '</b><br>' + esc(o.name) + '</div><div><b>' + esc(t('form.phone')) + '</b><br><a href="' + U.telLink(o.phone) + '">' + esc(o.phone) + '</a></div><div><b>WhatsApp</b><br><a target="_blank" rel="noopener noreferrer" href="' + wa + '">' + esc(o.whatsapp) + '</a></div><div><b>' + esc(t('form.gov')) + '</b><br>' + esc(o.gov) + '</div></div>' +
    '<p style="margin:0"><b class="muted" style="font-weight:500">' + esc(t('form.address')) + ':</b> ' + esc(o.address) + (o.notes ? '<br><b class="muted" style="font-weight:500">' + esc(t('form.notes')) + ':</b> ' + esc(o.notes) : '') + '</p>' + sellers +
    '<p style="margin:0">' + (req && !o.subtotal ? '<b>' + esc(t('adm.noPrice')) + '</b> · ' + esc(t('cart.ship')) + ' ' + esc(money(o.ship_fee)) : esc(t('orders.sum', { sub: money(o.subtotal), ship: money(o.ship_fee) })) + ' = <b>' + esc(money(o.total)) + '</b>') + '</p>' +
    '<label class="form" style="max-width:none"><span class="muted" style="font-weight:500">' + esc(t('adm.note')) + '</span><span class="row"><input data-note value="' + esc(o.admin_note || '') + '" maxlength="500" style="flex:1;min-width:180px" placeholder="' + esc(t('adm.notePh')) + '"><button type="button" class="btn g sm" data-savenote>' + esc(t('common.save')) + '</button></span></label>' +
    '<div class="row">' + (req && !fin ? '<input data-price type="number" min="0" max="100000" inputmode="numeric" placeholder="' + esc(t('adm.setPrice')) + '" style="width:130px;min-height:40px;padding:.2rem .7rem;border:1px solid var(--line);border-radius:10px;background:var(--bg)" value="' + esc(o.subtotal || '') + '"><button type="button" class="btn g sm" data-setprice>' + esc(t('adm.savePrice')) + '</button>' : '') +
    (nx.length ? '<select data-status aria-label="' + esc(t('adm.apply') + ' #' + o.id) + '" style="min-height:40px;padding:.1rem .7rem;border:1px solid var(--line);border-radius:10px;background:var(--bg)">' + nx.map(function (s) { return '<option value="' + s + '">' + esc(t('st.' + s)) + '</option>'; }).join('') + '</select><button type="button" class="btn sm" data-apply>' + esc(t('adm.apply')) + '</button>' : '') +
    '<a class="btn g sm" target="_blank" rel="noopener noreferrer" href="' + wa + '">WhatsApp</a>' + copyBtn(summary) + '</div></article>';
}
function csv(rows) { return rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'); }
/* الطلبات: فلاتر + ترقيم صفحات من الـ API (الشريط بيترسم مرة، والقايمة والصفحات بس بتتحدّث عشان الفوكس ميضيعش) */
var oseq = 0, ordRows = [], OADV = ['kind', 'gov', 'from', 'to', 'min', 'max'];
function ordQuery() { return buildQuery(OS, ['kind', 'gov'], 'min_total', 'max_total'); }
function ordFilterUi() {
  var n = activeAdv(OS, OADV), nb = $('advn'), rb = $('rst');
  if (nb) { nb.textContent = n; nb.hidden = !n; } if (rb) rb.hidden = !(n || OS.q || OS.status);
}
function ordersLoad(scroll) {
  var err = rangeError(OS), fe = $('ofe'), box = $('olist'); ordFilterUi();
  if (fe) { fe.hidden = !err; fe.textContent = err ? t(err) : ''; } if (err || !box) return;
  var my = ++oseq, q = ordQuery(); q.page = OS.page; q.limit = OS.limit; box.setAttribute('aria-busy', 'true'); box.style.opacity = '.55';
  Promise.all([AD.ordersPage(q), AD.stats()]).then(function (r) {
    if (my !== oseq || !$('olist')) return;
    var res = r[0], by = r[1].orders_by_status || {}, all = 0;
    if (!res.data.length && res.meta.page > 1) { OS.page = Math.max(1, res.meta.pages); return ordersLoad(); } /* آخر صفحة اتفضّت (طلبات اتغيّرت حالتها) */
    ordRows = res.data; box.removeAttribute('aria-busy'); box.style.opacity = '';
    Object.keys(by).forEach(function (k) { all += by[k]; });
    [].forEach.call(main().querySelectorAll('[data-cnt]'), function (el) { el.textContent = el.dataset.cnt === 'all' ? all : (by[el.dataset.cnt] || 0); });
    box.innerHTML = res.data.length ? res.data.map(orderCard).join('') : '<p class="empty">' + esc(t(OS.q || OS.status || activeAdv(OS, OADV) ? 'adm.noMatch' : 'adm.noOrders')) + '</p>';
    var pg = pager(res.meta, PAGE_SIZES.orders); $('opg').innerHTML = pg; $('opgt').innerHTML = pg.replace('<nav class="pager" aria-label="' + esc(t('pg.nav')) + '"', '<nav class="pager" aria-label="' + esc(t('pg.nav') + ' · ' + I18N.num(2)) + '"');
    if (scroll === true) toPageTop();
  }).catch(function (e) { if (my === oseq && $('olist')) { box.style.opacity = ''; box.removeAttribute('aria-busy'); box.innerHTML = errBox(e); } });
}
function exportOrders() {
  if (rangeError(OS)) return;
  AD.ordersAll(ordQuery(), 1000).then(function (rows) {
    var head = ['id', 'created', 'status', 'kind', 'name', 'phone', 'whatsapp', 'gov', 'address', 'items', 'subtotal', 'ship', 'total'];
    var body = rows.map(function (o) { return [o.id, o.created_at, o.status, o.kind, o.name, o.phone, o.whatsapp, o.gov, o.address, (o.items || []).map(function (i) { return i.title; }).join(' | '), o.subtotal, o.ship_fee, o.total]; });
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv([head].concat(body))], { type: 'text/csv;charset=utf-8' })); a.download = 'kitabi-orders.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    if (rows.length >= 1000) U.toast(t('adm.f.exportCap', { n: 1000 }));
  }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); });
}
R.orders = function (quiet) {
  if (quiet && $('olist')) { ordersLoad(); return; }
  (D.govs ? Promise.resolve(D.govs) : KAPI.fees().then(function (f) { return (D.govs = (f || []).map(function (x) { return x.gov; }).sort(function (a, b) { return a.localeCompare(b, 'ar'); })); }).catch(function () { return []; })).then(function (govs) {
    if (!main()) return;
    var n = activeAdv(OS, OADV);
    main().innerHTML = '<div class="head"><h2>' + esc(t('adm.orders')) + '</h2><div class="row"><button type="button" class="btn g sm" data-exp>' + esc(t('adm.exportCsv')) + '</button><button type="button" class="btn g sm" data-r>' + esc(t('common.refresh')) + '</button></div></div>' +
      '<div class="filters" id="ffbar"><label class="search" style="max-width:340px">' + U.icon('search') + '<input id="oq" data-f="q" type="search" value="' + esc(OS.q) + '" placeholder="' + esc(t('adm.searchOrders')) + '" aria-label="' + esc(t('adm.searchOrders')) + '"></label>' +
      ['', 'new', 'confirmed', 'shipped', 'delivered', 'cancelled'].map(function (s) { return '<button type="button" class="pill" data-ost="' + s + '" aria-pressed="' + (OS.status === s) + '">' + esc(s ? t('st.' + s) : t('common.all')) + ' <span class="n" data-cnt="' + (s || 'all') + '">·</span></button>'; }).join('') +
      '<button type="button" class="btn g sm" data-adv aria-controls="advf" aria-expanded="' + (n > 0) + '">' + esc(t('adm.f.more')) + ' <span class="tag" id="advn"' + (n ? '' : ' hidden') + '>' + n + '</span></button><button type="button" class="btn g sm" id="rst" data-reset hidden>' + esc(t('adm.f.reset')) + '</button></div>' +
      '<div class="advf" id="advf"' + (n ? '' : ' hidden') + '>' +
      '<label class="fctl"><span>' + esc(t('adm.f.kind')) + '</span><select data-f="kind"><option value="">' + esc(t('adm.allKinds')) + '</option><option value="market"' + (OS.kind === 'market' ? ' selected' : '') + '>' + esc(t('orders.kindMarket')) + '</option><option value="request"' + (OS.kind === 'request' ? ' selected' : '') + '>' + esc(t('orders.kindReq')) + '</option></select></label>' +
      '<label class="fctl"><span>' + esc(t('form.gov')) + '</span><select data-f="gov"><option value="">' + esc(t('adm.f.allGov')) + '</option>' + govs.map(function (g) { return '<option value="' + esc(g) + '"' + (OS.gov === g ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '</select></label>' +
      dateRangeCtl(OS) + numCtl(OS, 'min', t('adm.f.minTotal')) + numCtl(OS, 'max', t('adm.f.maxTotal')) + sortSel(OS, ['newest', 'oldest', 'total_desc', 'total_asc']) + '</div>' +
      '<p class="fe" id="ofe" role="alert" hidden></p><div id="opgt"></div><div id="olist" style="display:grid;gap:.9rem"><div class="skel" style="height:240px"></div></div><div id="opg"></div>';
    bindList(OS, ordersLoad, function (e) {
      var b;
      if (e.target.closest('[data-r]')) { AD.refresh(); R.orders(); badges(); return; }
      if (e.target.closest('[data-reset]')) { OS.q = OS.status = OS.kind = OS.gov = OS.from = OS.to = OS.min = OS.max = ''; OS.sort = 'newest'; OS.page = 1; R.orders(); return; }
      if ((b = e.target.closest('[data-ost]'))) { OS.status = b.dataset.ost; OS.page = 1; [].forEach.call(main().querySelectorAll('[data-ost]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); ordersLoad(); return; }
      if (e.target.closest('[data-exp]')) { exportOrders(); return; }
      var card = e.target.closest('.ocard'); if (!card) return; var id = +card.dataset.oid;
      if (e.target.closest('[data-savenote]')) { AD.orderNote(id, card.querySelector('[data-note]').value).then(function () { U.toast(t('profile.saved')); var o = ordRows.filter(function (x) { return x.id === id; })[0]; if (o) o.admin_note = card.querySelector('[data-note]').value; }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); return; }
      if (e.target.closest('[data-setprice]')) { var v = parseInt(U.digits(card.querySelector('[data-price]').value), 10); if (!(v >= 0)) { U.toast(t('err.price'), { kind: 'err' }); return; } AD.orderUpdate(id, null, v).then(function () { U.toast(t('adm.priceSaved')); ordersLoad(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); return; }
      if (e.target.closest('[data-apply]')) { var st = card.querySelector('[data-status]').value; U.confirm(t('adm.confirmStatus', { s: t('st.' + st), id: id }), { danger: st === 'cancelled', ok: t('adm.apply') }).then(function (y) { if (y) AD.orderUpdate(id, st).then(function () { U.toast(t('profile.saved')); ordersLoad(); badges(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); }); }
    });
    ordersLoad();
  });
};

/* ---------- طلبات بيع الكتب ---------- */
function listingEdit(l) {
  var m = U.modal({ title: t('adm.editListing'), body: '<form class="form" style="max-width:none" novalidate><label>' + esc(t('sell.bookName')) + '<input name="title" maxlength="200" value="' + esc(l.title) + '"></label><label>' + esc(t('sell.author')) + '<input name="author" maxlength="200" value="' + esc(l.author || '') + '"></label>' +
    '<div class="two"><label>' + esc(t('common.category')) + '<select name="category">' + KBK.CAT_KEYS.map(function (k) { return '<option value="' + k + '"' + (k === l.category ? ' selected' : '') + '>' + esc(KShop.catName(k)) + '</option>'; }).join('') + '</select></label><label>' + esc(t('sell.cond')) + '<select name="cond"><option value="used"' + (l.cond === 'used' ? ' selected' : '') + '>' + esc(KShop.condName('used')) + '</option><option value="new"' + (l.cond === 'new' ? ' selected' : '') + '>' + esc(KShop.condName('new')) + '</option></select></label></div>' +
    '<label>' + esc(t('sell.price')) + '<input name="price" inputmode="numeric" value="' + esc(l.price) + '"></label><label>' + esc(t('sell.descr')) + '<textarea name="descr" maxlength="1000">' + esc(l.descr || '') + '</textarea></label><p class="fe" hidden></p><div class="row end"><button type="button" class="btn g" data-n>' + esc(t('common.cancel')) + '</button><button type="submit" class="btn">' + esc(t('common.save')) + '</button></div></form>' });
  var f = m.body.querySelector('form'), er = f.querySelector('.fe'); m.body.querySelector('[data-n]').onclick = function () { m.close(); };
  f.addEventListener('submit', function (e) { e.preventDefault(); var pr = +U.digits(f.price.value); AD.listingEdit(l.id, { title: f.title.value, author: f.author.value, price: pr, category: f.category.value, cond: f.cond.value, descr: f.descr.value }).then(function () { m.close(); U.toast(t('profile.saved')); R.listings(); }).catch(function (x) { er.textContent = U.friendly(x); er.hidden = false; }); });
}
/* إعلانات البيع: نفس فكرة الطلبات (فلاتر + ترقيم صفحات من الـ API، الحد الأقصى للصفحة 50) */
var lseq = 0, lstRows = [], LADV = ['category', 'cond', 'from', 'to', 'min', 'max'];
function lstQuery() { return buildQuery(LS, ['category', 'cond'], 'min_price', 'max_price'); }
function lstFilterUi() {
  var n = activeAdv(LS, LADV), nb = $('advn'), rb = $('rst');
  if (nb) { nb.textContent = n; nb.hidden = !n; } if (rb) rb.hidden = !(n || LS.q || LS.status !== 'pending'); /* الافتراضي = المعلّق */
}
function listingCard(l) {
  var th = U.img(l.thumb_url || l.thumb); /* الإعلانات الجديدة thumb_url (Cloudinary)، والقديمة thumb (base64) */
  return '<article class="ocard" data-lid="' + l.id + '"><div class="lc"><span>' + (th ? '<img src="' + th + '" alt="" style="width:100px;aspect-ratio:5/7;object-fit:cover;border-radius:6px">' : '') + '</span><div style="display:grid;gap:.4rem"><header><h3 style="margin:0" dir="auto">' + esc(l.title) + ' <span class="statpill ' + esc(l.status) + '">' + esc(t('lst.' + l.status)) + '</span></h3><b>' + esc(money(l.price)) + '</b></header>' +
    '<p class="muted" style="margin:0" dir="auto">' + esc(l.author || '') + ' · ' + esc(KShop.condName(l.cond)) + ' · ' + esc(KShop.catName(l.category)) + '</p>' + (l.descr ? '<p style="margin:0" dir="auto">' + esc(l.descr) + '</p>' : '') +
    '<p class="muted" style="margin:0">' + esc(l.seller_name) + ' · <a href="' + U.telLink(l.seller_phone) + '">' + esc(l.seller_phone) + '</a> · ' + esc(l.seller_gov) + ' · ' + esc(l.seller_address) + ' · ' + esc(U.when(l.created_at)) + '</p>' +
    '<div class="row"><button type="button" class="btn g sm" data-photos>' + esc(t('adm.photos')) + '</button>' + (l.status !== 'sold' ? '<button type="button" class="btn g sm" data-edit>' + U.icon('edit') + esc(t('com.edit')) + '</button>' : '') +
    (l.status === 'pending' ? '<button type="button" class="btn sm" data-ls="approved">' + esc(t('adm.approve')) + '</button><button type="button" class="btn g sm danger-o" data-ls="rejected">' + esc(t('adm.reject')) + '</button>' : '') + (l.status === 'approved' ? '<button type="button" class="btn g sm" data-ls="rejected">' + esc(t('adm.unpublish')) + '</button>' : '') + (l.status === 'rejected' ? '<button type="button" class="btn g sm" data-ls="approved">' + esc(t('adm.approve')) + '</button>' : '') +
    (l.status === 'reserved' || l.status === 'sold' ? '<label class="chk" style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" data-picked' + (l.picked_up ? ' checked' : '') + '> ' + esc(t('adm.pickedUp')) + '</label>' : '') + '</div></div></div></article>';
}
function listingsLoad(scroll) {
  var err = rangeError(LS), fe = $('ofe'), box = $('llist'); lstFilterUi();
  if (fe) { fe.hidden = !err; fe.textContent = err ? t(err) : ''; } if (err || !box) return;
  var my = ++lseq, q = lstQuery(); q.page = LS.page; q.limit = LS.limit; box.setAttribute('aria-busy', 'true'); box.style.opacity = '.55';
  Promise.all([AD.listingsPage(q), AD.listingsStats(false)]).then(function (r) {
    if (my !== lseq || !$('llist')) return;
    var res = r[0], by = r[1].by_status || {}, all = 0;
    if (!res.data.length && res.meta.page > 1) { LS.page = Math.max(1, res.meta.pages); return listingsLoad(); }
    lstRows = res.data; box.removeAttribute('aria-busy'); box.style.opacity = '';
    Object.keys(by).forEach(function (k) { all += by[k]; });
    [].forEach.call(main().querySelectorAll('[data-cnt]'), function (el) { el.textContent = el.dataset.cnt === 'all' ? all : (by[el.dataset.cnt] || 0); });
    box.innerHTML = res.data.length ? res.data.map(listingCard).join('') : '<p class="empty">' + esc(t(LS.q || LS.status || activeAdv(LS, LADV) ? 'adm.noMatch' : 'adm.noListings')) + '</p>';
    var pg = pager(res.meta, PAGE_SIZES.listings); $('lpg').innerHTML = pg; $('lpgt').innerHTML = pg.replace('<nav class="pager" aria-label="' + esc(t('pg.nav')) + '"', '<nav class="pager" aria-label="' + esc(t('pg.nav') + ' · ' + I18N.num(2)) + '"');
    if (scroll === true) toPageTop();
  }).catch(function (e) { if (my === lseq && $('llist')) { box.style.opacity = ''; box.removeAttribute('aria-busy'); box.innerHTML = errBox(e); } });
}
R.listings = function (quiet) {
  if (quiet && $('llist')) { listingsLoad(); return; }
  var n = activeAdv(LS, LADV);
  main().innerHTML = '<div class="head"><h2>' + esc(t('adm.listings')) + '</h2><button type="button" class="btn g sm" data-r>' + esc(t('common.refresh')) + '</button></div>' +
    '<div class="filters" id="ffbar"><label class="search" style="max-width:340px">' + U.icon('search') + '<input id="lq" data-f="q" type="search" value="' + esc(LS.q) + '" placeholder="' + esc(t('adm.searchListings')) + '" aria-label="' + esc(t('adm.searchListings')) + '"></label>' +
    ['pending', 'approved', 'reserved', 'sold', 'rejected', ''].map(function (s) { return '<button type="button" class="pill" data-lst="' + s + '" aria-pressed="' + (LS.status === s) + '">' + esc(s ? t('lst.' + s) : t('common.all')) + ' <span class="n" data-cnt="' + (s || 'all') + '">·</span></button>'; }).join('') +
    '<button type="button" class="btn g sm" data-adv aria-controls="advf" aria-expanded="' + (n > 0) + '">' + esc(t('adm.f.more')) + ' <span class="tag" id="advn"' + (n ? '' : ' hidden') + '>' + n + '</span></button><button type="button" class="btn g sm" id="rst" data-reset hidden>' + esc(t('adm.f.reset')) + '</button></div>' +
    '<div class="advf" id="advf"' + (n ? '' : ' hidden') + '>' +
    '<label class="fctl"><span>' + esc(t('common.category')) + '</span><select data-f="category"><option value="">' + esc(t('common.all')) + '</option>' + KBK.CAT_KEYS.map(function (k) { return '<option value="' + k + '"' + (LS.category === k ? ' selected' : '') + '>' + esc(KShop.catName(k)) + '</option>'; }).join('') + '</select></label>' +
    '<label class="fctl"><span>' + esc(t('sell.cond')) + '</span><select data-f="cond"><option value="">' + esc(t('adm.f.allConds')) + '</option><option value="new"' + (LS.cond === 'new' ? ' selected' : '') + '>' + esc(KShop.condName('new')) + '</option><option value="used"' + (LS.cond === 'used' ? ' selected' : '') + '>' + esc(KShop.condName('used')) + '</option></select></label>' +
    dateRangeCtl(LS) + numCtl(LS, 'min', t('adm.f.minPrice')) + numCtl(LS, 'max', t('adm.f.maxPrice')) + sortSel(LS, ['newest', 'oldest', 'price_desc', 'price_asc']) + '</div>' +
    '<p class="fe" id="ofe" role="alert" hidden></p><div id="lpgt"></div><div id="llist" style="display:grid;gap:.9rem"><div class="skel" style="height:240px"></div></div><div id="lpg"></div>';
  bindList(LS, listingsLoad, function (e) {
    var b;
    if (e.target.closest('[data-r]')) { AD.refresh(); R.listings(); badges(); return; }
    if (e.target.closest('[data-reset]')) { LS.q = LS.category = LS.cond = LS.from = LS.to = LS.min = LS.max = ''; LS.status = 'pending'; LS.sort = 'newest'; LS.page = 1; R.listings(); return; }
    if ((b = e.target.closest('[data-lst]'))) { LS.status = b.dataset.lst; LS.page = 1; [].forEach.call(main().querySelectorAll('[data-lst]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); listingsLoad(); return; }
    var card = e.target.closest('[data-lid]'); if (!card) return; var id = +card.dataset.lid, l = lstRows.filter(function (x) { return x.id === id; })[0];
    if ((b = e.target.closest('[data-ls]'))) { AD.listingUpdate(id, b.dataset.ls).then(function () { U.toast(t('profile.saved')); listingsLoad(); badges(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); return; }
    if (e.target.closest('[data-edit]')) { listingEdit(l); return; }
    if (e.target.closest('[data-photos]')) { (l.photo_url ? Promise.resolve({ photo: l.photo_url, photo2: l.photo2_url }) : AD.photos(id)).then(function (p) { var a = U.img(p.photo), c = U.img(p.photo2); U.modal({ title: l.title, wide: true, body: (a ? '<img src="' + a + '" alt="" style="max-width:100%;border-radius:10px">' : '') + (c ? '<img src="' + c + '" alt="" style="max-width:100%;border-radius:10px">' : '') || '<p class="empty">—</p>' }); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); return; }
    if (e.target.closest('[data-picked]')) { AD.listingUpdate(id, null, e.target.checked).then(function () { U.toast(t('profile.saved')); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); }
  });
  listingsLoad();
};

/* ---------- المتجر: الأسعار والتوفر ---------- */
var ST = { q: '', cat: '', only: false };
function addBookDialog(edit) {
  var c = edit || {}, thumb = null;
  var m = U.modal({ title: t(edit ? 'adm.editBook' : 'adm.addBook'), body: '<form class="form" style="max-width:none" novalidate><label>' + esc(t('sell.bookName')) + '<input name="title" maxlength="200" value="' + esc(c.title || '') + '"></label><label>' + esc(t('sell.author')) + '<input name="author" maxlength="200" value="' + esc(c.author || '') + '"></label>' +
    '<div class="two"><label>' + esc(t('common.category')) + '<select name="category">' + KBK.CAT_KEYS.map(function (k) { return '<option value="' + k + '"' + (k === (c.category || 'other') ? ' selected' : '') + '>' + esc(KShop.catName(k)) + '</option>'; }).join('') + '</select></label><label>' + esc(t('adm.priceEgp')) + '<input name="price" inputmode="numeric" value="' + (c.price == null ? '' : esc(c.price)) + '"></label></div>' +
    '<label>' + esc(t('adm.coverImg')) + '<input name="photo" type="file" accept="image/*"></label><p class="fe" hidden></p><div class="row end"><button type="button" class="btn g" data-n>' + esc(t('common.cancel')) + '</button><button type="submit" class="btn">' + esc(t('common.save')) + '</button></div></form>' });
  var f = m.body.querySelector('form'), er = f.querySelector('.fe'); m.body.querySelector('[data-n]').onclick = function () { m.close(); };
  f.addEventListener('submit', function (e) {
    e.preventDefault(); er.hidden = true; var title = f.title.value.trim(), pr = U.digits(f.price.value);
    if (!title) { er.textContent = t('err.title'); er.hidden = false; return; }
    if (pr && (!/^\d{1,6}$/.test(pr) || +pr > 100000)) { er.textContent = t('err.price'); er.hidden = false; return; }
    var file = f.photo.files[0], p = file ? KShop.shrink(file, 320, 0.7).then(function (u) { return u.length > 110000 ? KShop.shrink(file, 220, 0.6) : u; }) : Promise.resolve(null);
    p.then(function (u) { thumb = u; var d = { title: title, author: f.author.value.trim(), category: f.category.value, price: pr ? +pr : null, thumb: thumb }; return edit ? AD.storeEdit(edit.id, d) : AD.storeAdd(d); }).then(function () { m.close(); U.toast(t('profile.saved')); return KAPI.loadStore(); }).then(function () { R.store(); }).catch(function (x) { er.textContent = U.friendly(x); er.hidden = false; });
  });
}
R.store = function () {
  KAPI.loadStore().then(function () {
    var all = []; KKB_rows().forEach(function (s) { all.push(s); }); if (!main()) return;
    var q = ST.q.toLowerCase(), rows = all.filter(function (s) { return (!ST.cat || s.cat === ST.cat) && (!ST.only || s.price == null) && (!q || (s.title + ' ' + s.author + ' ' + s.ref).toLowerCase().indexOf(q) > -1); });
    var unpriced = all.filter(function (s) { return s.price == null; }).length;
    main().innerHTML = '<div class="head"><div><h2>' + esc(t('adm.store')) + '</h2><p class="muted">' + esc(t('adm.storeSub')) + '</p></div><button type="button" class="btn sm" data-add>' + U.icon('plus') + esc(t('adm.addBook')) + '</button></div>' +
      '<div class="panel"><div class="filters"><label class="search" style="max-width:300px">' + U.icon('search') + '<input id="sq2" type="search" value="' + esc(ST.q) + '" placeholder="' + esc(t('common.searchBook')) + '" aria-label="' + esc(t('common.searchBook')) + '"></label>' +
      '<select id="scat" style="min-height:40px;padding:.1rem .8rem;border:1px solid var(--line);border-radius:999px;background:var(--bg)"><option value="">' + esc(t('common.all')) + '</option>' + KBK.CAT_KEYS.map(function (k) { return '<option value="' + k + '"' + (ST.cat === k ? ' selected' : '') + '>' + esc(KShop.catName(k)) + '</option>'; }).join('') + '</select>' +
      '<label class="chk" style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" id="sonly"' + (ST.only ? ' checked' : '') + '> ' + esc(t('adm.onlyUnpriced')) + ' <span class="tag warn">' + unpriced + '</span></label></div>' +
      '<div class="row" style="margin-block-start:.8rem"><b>' + esc(t('adm.bulk')) + '</b><input id="bprice" type="number" min="0" max="100000" inputmode="numeric" placeholder="' + esc(t('adm.priceEgp')) + '" style="width:120px;min-height:40px;padding:.2rem .7rem;border:1px solid var(--line);border-radius:10px;background:var(--bg)"><button type="button" class="btn g sm" data-bulk="unpriced">' + esc(t('adm.bulkUnpriced')) + '</button><button type="button" class="btn g sm" data-bulk="shown">' + esc(t('adm.bulkShown', { n: rows.filter(function (s) { return !s.custom; }).length })) + '</button></div></div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th></th><th>' + esc(t('sell.bookName')) + '</th><th>' + esc(t('common.category')) + '</th><th>' + esc(t('adm.priceEgp')) + '</th><th>' + esc(t('store.available')) + '</th><th>' + esc(t('adm.visible')) + '</th><th></th></tr></thead><tbody>' +
      rows.map(function (s) { return '<tr data-ref="' + esc(s.ref) + '"' + (s.custom ? ' data-custom="' + s.idx + '"' : '') + '><td><span class="mc">' + (s.cover ? '<img src="' + esc(s.cover) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '</span></td><td dir="auto"><b>' + esc(s.title) + '</b><br><small class="muted" dir="auto">' + esc(s.author) + (s.custom ? ' · <span class="tag">' + esc(t('adm.custom')) + '</span>' : '') + '</small></td><td>' + esc(KShop.catName(s.cat)) + '</td>' +
        '<td><input type="number" min="0" max="100000" inputmode="numeric" data-price value="' + esc(s.price == null ? '' : s.price) + '" placeholder="—" aria-label="' + esc(t('adm.priceEgp')) + '"></td><td><input type="checkbox" data-stock' + (s.inStock ? ' checked' : '') + ' aria-label="' + esc(t('store.available')) + '"></td><td><input type="checkbox" data-vis' + (s.hidden ? '' : ' checked') + ' aria-label="' + esc(t('adm.visible')) + '"></td>' +
        '<td><div class="bt"><button type="button" class="btn sm" data-save hidden>' + esc(t('common.save')) + '</button>' + (s.custom ? '<button type="button" class="btn g sm" data-editc>' + U.icon('edit') + '</button><button type="button" class="btn g sm danger-o" data-delc>' + U.icon('trash') + '</button>' : '') + '</div></td></tr>'; }).join('') + '</tbody></table></div>';
    var m = main(); m.querySelector('#sq2').addEventListener('input', U.debounce(function () { ST.q = this.value.trim(); R.store(); }, 280));
    $('scat').onchange = function () { ST.cat = this.value; R.store(); }; $('sonly').onchange = function () { ST.only = this.checked; R.store(); };
    function rowOf(el) { var tr = el.closest('tr'); return { tr: tr, ref: tr.dataset.ref, s: all.filter(function (x) { return x.ref === tr.dataset.ref; })[0] }; }
    function saveRow(r) { var inp = r.tr.querySelector('[data-price]'), v = inp.value === '' ? null : parseInt(U.digits(inp.value), 10); if (v != null && !(v >= 0 && v <= 100000)) { U.toast(t('err.price'), { kind: 'err' }); return; }
      var o = v == null ? { clear: true } : { price: v }; if (r.tr.dataset.custom) { var s = r.s; AD.storeEdit(s.idx - 1000, { title: s.title, author: s.author, category: s.cat, price: v }).then(done).catch(fail); } else AD.storeSet(r.ref, o).then(done).catch(fail);
      function done() { U.toast(t('profile.saved')); inp.classList.remove('dirty'); r.tr.querySelector('[data-save]').hidden = true; KAPI.loadStore(); } function fail(x) { U.toast(U.friendly(x), { kind: 'err' }); } }
    m.addEventListener('input', function (e) { var p = e.target.closest('[data-price]'); if (p) { p.classList.add('dirty'); p.closest('tr').querySelector('[data-save]').hidden = false; } });
    m.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('[data-price]')) { e.preventDefault(); saveRow(rowOf(e.target)); } });
    m.addEventListener('change', function (e) {
      var r, c;
      if ((c = e.target.closest('[data-stock]'))) { r = rowOf(c); (r.tr.dataset.custom ? AD.storeSet(r.ref, { in_stock: c.checked }) : AD.storeSet(r.ref, { in_stock: c.checked })).then(function () { U.toast(t('profile.saved')); KAPI.loadStore(); }).catch(function (x) { c.checked = !c.checked; U.toast(U.friendly(x), { kind: 'err' }); }); }
      if ((c = e.target.closest('[data-vis]'))) { r = rowOf(c); AD.storeSet(r.ref, { hidden: !c.checked }).then(function () { U.toast(t('profile.saved')); KAPI.loadStore(); }).catch(function (x) { c.checked = !c.checked; U.toast(U.friendly(x), { kind: 'err' }); }); }
    });
    m.addEventListener('click', function (e) {
      var b;
      if (e.target.closest('[data-add]')) return addBookDialog();
      if ((b = e.target.closest('[data-save]'))) return saveRow(rowOf(b));
      if ((b = e.target.closest('[data-editc]'))) { var r = rowOf(b), c = KBK.custom.filter(function (x) { return 1000 + x.id === r.s.idx; })[0]; return addBookDialog(c); }
      if ((b = e.target.closest('[data-delc]'))) { var rr = rowOf(b); U.confirm(t('adm.delBookQ', { t: rr.s.title }), { danger: true, ok: t('common.delete') }).then(function (y) { if (y) AD.storeDelete(rr.ref).then(function () { U.toast(t('com.deleted')); return KAPI.loadStore(); }).then(function () { R.store(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); }); return; }
      if ((b = e.target.closest('[data-bulk]'))) {
        var v = parseInt(U.digits($('bprice').value), 10); if (!(v >= 0 && v <= 100000)) { U.toast(t('err.price'), { kind: 'err' }); $('bprice').focus(); return; }
        var target = (b.dataset.bulk === 'unpriced' ? all.filter(function (s) { return s.price == null && !s.custom && (!ST.cat || s.cat === ST.cat); }) : rows.filter(function (s) { return !s.custom; })), refs = target.map(function (s) { return s.ref; });
        if (!refs.length) { U.toast(t('adm.nothing')); return; }
        U.confirm(t('adm.bulkQ', { n: refs.length, p: money(v) }), { ok: t('adm.apply') }).then(function (y) { if (y) AD.storeBulk(refs.slice(0, 300), v).then(function () { U.toast(t('profile.saved')); return KAPI.loadStore(); }).then(function () { R.store(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); });
      }
    });
  });
};
function KKB_rows() { var out = []; KBK.STORE.forEach(function (b, i) { out.push(KBK.storeInfo(i)); }); KBK.custom.forEach(function (c) { out.push(KBK.storeInfo(1000 + c.id)); }); return out.filter(Boolean); }

/* ---------- المجتمع (الإشراف) ---------- */
R.community = function () {
  AD.moderation().then(function (d) {
    if (!main()) return;
    main().innerHTML = '<div class="head"><h2>' + esc(t('adm.community')) + '</h2><button type="button" class="btn g sm" data-r>' + esc(t('common.refresh')) + '</button></div>' +
      '<div class="panel"><h3>' + U.icon('flag') + esc(t('adm.reports')) + ' <span class="tag bad">' + (d.reports || []).length + '</span></h3>' + ((d.reports || []).length ? (d.reports || []).map(function (r) {
        return '<div class="ocard" data-rid="' + esc(r.id) + '" data-kind="' + esc(r.kind) + '" data-tid="' + esc(r.target_id) + '"><header><b>' + esc(t('adm.kind.' + r.kind)) + ' #' + esc(r.target_id) + ' · ' + esc(r.author || '') + '</b><span class="muted">' + esc(U.when(r.created_at)) + (r.reason ? ' · ' + esc(t('com.r.' + r.reason) === 'com.r.' + r.reason ? r.reason : t('com.r.' + r.reason)) : '') + '</span></header><p dir="auto" style="margin:0">' + esc(r.snippet || '—') + '</p><div class="row">' +
          (r.kind !== 'review' ? '<button type="button" class="btn g sm danger-o" data-hide>' + esc(t('adm.hide')) + '</button>' : '') + '<button type="button" class="btn g sm" data-dismiss>' + esc(t('adm.dismiss')) + '</button></div></div>'; }).join('') : '<p class="muted">' + esc(t('adm.noReports')) + '</p>') + '</div>' +
      '<div class="panel"><h3>' + U.icon('comment') + esc(t('adm.recentPosts')) + '</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>' + esc(t('com.title')) + '</th><th></th><th></th></tr></thead><tbody>' + (d.posts || []).map(function (p) {
        return '<tr data-pid="' + esc(p.id) + '"><td dir="auto"><b>' + esc(p.book_title) + '</b> ' + U.stars(p.rating) + ' <span class="statpill ' + esc(p.status) + '">' + esc(t('st.' + p.status)) + '</span><br><small class="muted">' + esc(p.user_name) + ' · ' + esc(U.when(p.created_at)) + ' · ♥ ' + esc(p.likes) + ' · 💬 ' + esc(p.comments) + '</small><br><span dir="auto">' + esc(p.body) + '</span></td><td></td><td><div class="bt"><button type="button" class="btn g sm" data-pset="' + (p.status === 'ok' ? 'hidden' : 'ok') + '">' + esc(t(p.status === 'ok' ? 'adm.hide' : 'adm.unhide')) + '</button><button type="button" class="btn g sm danger-o" data-pdel>' + U.icon('trash') + '</button></div></td></tr>'; }).join('') + '</tbody></table></div></div>' +
      '<div class="panel"><h3>' + U.icon('comment') + esc(t('adm.recentComments')) + '</h3><div class="tblwrap"><table class="tbl"><tbody>' + (d.comments || []).map(function (c) {
        return '<tr data-cid="' + esc(c.id) + '"><td dir="auto"><small class="muted">#' + esc(c.post_id) + ' · ' + esc(c.user_name) + ' · ' + esc(U.when(c.created_at)) + ' <span class="statpill ' + esc(c.status) + '">' + esc(t('st.' + c.status)) + '</span></small><br>' + esc(c.body) + '</td><td><div class="bt"><button type="button" class="btn g sm" data-cset="' + (c.status === 'ok' ? 'hidden' : 'ok') + '">' + esc(t(c.status === 'ok' ? 'adm.hide' : 'adm.unhide')) + '</button><button type="button" class="btn g sm danger-o" data-cdel>' + U.icon('trash') + '</button></div></td></tr>'; }).join('') + '</tbody></table></div></div>';
    function ok() { U.toast(t('profile.saved')); R.community(); badges(); } function fail(x) { U.toast(U.friendly(x), { kind: 'err' }); }
    main().onclick = function (e) {
      var b, row;
      if (e.target.closest('[data-r]')) return R.community();
      if ((row = e.target.closest('[data-rid]'))) {
        var id = +row.dataset.rid, kind = row.dataset.kind, tid = +row.dataset.tid;
        if (e.target.closest('[data-dismiss]')) return AD.reportDone(id).then(ok).catch(fail);
        if (e.target.closest('[data-hide]')) return (kind === 'post' ? AD.postSet(tid, 'hidden') : AD.commentSet(tid, 'hidden')).then(function () { return AD.reportDone(id); }).then(ok).catch(fail);
      }
      if ((row = e.target.closest('[data-pid]'))) { var pid = +row.dataset.pid; if ((b = e.target.closest('[data-pset]'))) return AD.postSet(pid, b.dataset.pset).then(ok).catch(fail); if (e.target.closest('[data-pdel]')) return U.confirm(t('com.delPostQ'), { danger: true, ok: t('common.delete') }).then(function (y) { if (y) KAPI.postDelete(pid).then(ok).catch(fail); }); }
      if ((row = e.target.closest('[data-cid]'))) { var cid = +row.dataset.cid; if ((b = e.target.closest('[data-cset]'))) return AD.commentSet(cid, b.dataset.cset).then(ok).catch(fail); if (e.target.closest('[data-cdel]')) return U.confirm(t('com.delCommentQ'), { danger: true, ok: t('common.delete') }).then(function (y) { if (y) KAPI.commentDelete(cid).then(ok).catch(fail); }); }
    };
  }).catch(function (e) { if (main()) main().innerHTML = errBox(e); });
};

/* ---------- التقييمات ---------- */
R.reviews = function () {
  AD.reviews().then(function (rows) {
    if (!main()) return;
    main().innerHTML = '<div class="head"><h2>' + esc(t('adm.reviews')) + '</h2></div><div class="tblwrap"><table class="tbl"><tbody>' + ((rows || []).length ? rows.map(function (r) {
      var b = KBK.byKey(r.book_key);
      return '<tr data-id="' + r.id + '"><td dir="auto"><b>' + esc(b ? b.title : r.book_key) + '</b> ' + U.stars(r.rating) + '<br><small class="muted">' + esc(r.user_name) + ' · ' + esc(U.when(r.created_at)) + '</small>' + (r.body ? '<br><span dir="auto">' + esc(r.body) + '</span>' : '') + '</td><td><button type="button" class="btn g sm danger-o" data-del>' + U.icon('trash') + '</button></td></tr>';
    }).join('') : '<tr><td class="empty">' + esc(t('adm.nothing')) + '</td></tr>') + '</tbody></table></div>';
    main().onclick = function (e) { var b = e.target.closest('[data-del]'); if (!b) return; var id = +b.closest('tr').dataset.id; U.confirm(t('rev.delConfirm'), { danger: true, ok: t('common.delete') }).then(function (y) { if (y) AD.reviewDelete(id).then(function () { U.toast(t('com.deleted')); R.reviews(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); }); };
  }).catch(function (e) { if (main()) main().innerHTML = errBox(e); });
};

/* ---------- المستخدمين ---------- */
var UQ = '';
R.users = function () {
  AD.users(UQ).then(function (rows) {
    if (!main()) return; var keep = document.activeElement && document.activeElement.id === 'uq';
    main().innerHTML = '<div class="head"><h2>' + esc(t('adm.users')) + '</h2></div><label class="search" style="max-width:360px">' + U.icon('search') + '<input id="uq" type="search" value="' + esc(UQ) + '" placeholder="' + esc(t('adm.searchUsers')) + '" aria-label="' + esc(t('adm.searchUsers')) + '"></label>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>' + esc(t('profile.name')) + '</th><th>Email</th><th>' + esc(t('adm.joined')) + '</th><th>' + esc(t('adm.lastSeen')) + '</th><th>' + esc(t('adm.orders')) + '</th><th>' + esc(t('profile.posts')) + '</th><th></th></tr></thead><tbody>' + (rows || []).map(function (u) {
        return '<tr data-id="' + esc(u.id) + '"><td dir="auto"><b>' + esc(u.name || '—') + '</b> ' + (u.role ? '<span class="tag ok">' + esc(t('role.' + u.role)) + '</span>' : '') + (u.banned ? ' <span class="tag bad">' + esc(t('adm.banned')) + '</span>' : '') + '</td><td dir="ltr" style="text-align:start">' + esc(u.email || '') + '<br><small class="muted">' + esc(u.provider) + '</small></td><td>' + esc(U.date(u.created_at, { dateStyle: 'medium' })) + '</td><td>' + esc(u.last_sign_in_at ? U.when(u.last_sign_in_at) : '—') + '</td><td>' + u.orders + '</td><td>' + u.posts + '</td>' +
          '<td>' + (u.role ? '' : (u.banned ? '<button type="button" class="btn g sm" data-unban>' + esc(t('adm.unban')) + '</button>' : '<button type="button" class="btn g sm danger-o" data-ban>' + esc(t('adm.ban')) + '</button>')) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    if (keep) { var i = $('uq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    $('uq').addEventListener('input', U.debounce(function () { UQ = $('uq').value.trim(); R.users(); }, 350));
    main().onclick = function (e) {
      var b = e.target.closest('[data-ban],[data-unban]'); if (!b) return; var id = b.closest('tr').dataset.id;
      if (b.hasAttribute('data-unban')) { AD.unban(id).then(function () { U.toast(t('profile.saved')); R.users(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); return; }
      var m = U.modal({ title: t('adm.ban'), cls: 'small', body: '<label class="form" style="max-width:none">' + esc(t('adm.banReason')) + '<input id="brs" maxlength="200"></label><label class="form" style="max-width:none">' + esc(t('adm.banFor')) + '<select id="bdays"><option value="1">1</option><option value="7" selected>7</option><option value="30">30</option><option value="">' + esc(t('adm.permanent')) + '</option></select></label><div class="row end"><button type="button" class="btn g" data-n>' + esc(t('common.cancel')) + '</button><button type="button" class="btn danger" data-y>' + esc(t('adm.ban')) + '</button></div>' });
      m.body.querySelector('[data-n]').onclick = function () { m.close(); };
      m.body.querySelector('[data-y]').onclick = function () { AD.ban(id, $('brs').value.trim(), $('bdays').value ? +$('bdays').value : null).then(function () { m.close(); U.toast(t('profile.saved')); R.users(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); };
    };
  }).catch(function (e) { if (main()) main().innerHTML = errBox(e); });
};

/* ---------- الفريق والصلاحيات ---------- */
R.team = function () {
  AD.team().then(function (rows) {
    if (!main()) return;
    main().innerHTML = '<div class="head"><div><h2>' + esc(t('adm.team')) + '</h2><p class="muted">' + esc(t('adm.teamSub')) + '</p></div></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Email</th><th>' + esc(t('adm.role')) + '</th><th>' + esc(t('adm.perms')) + '</th><th></th></tr></thead><tbody>' + (rows || []).map(function (a) {
      return '<tr data-uid="' + esc(a.user_id) + '"><td dir="ltr" style="text-align:start">' + esc(a.email || a.user_id) + '</td><td><span class="tag ok">' + esc(t('role.' + a.role)) + '</span></td><td>' + (a.role === 'owner' ? esc(t('adm.allPerms')) : (a.perms || []).map(function (p) { return '<span class="tag">' + esc(t('perm.' + p)) + '</span>'; }).join(' ')) + '</td><td>' + (a.user_id === KA.user.id ? '' : '<button type="button" class="btn g sm danger-o" data-rm>' + esc(t('common.remove')) + '</button>') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="panel"><h3>' + U.icon('plus') + esc(t('adm.addMember')) + '</h3><form class="form" id="tform" style="max-width:none" novalidate><label>Email<input name="email" type="email" dir="ltr" autocapitalize="none" placeholder="name@example.com"></label><p class="hint" style="margin:0">' + esc(t('adm.memberHint')) + '</p>' +
      '<label>' + esc(t('adm.role')) + '<select name="role"><option value="admin">' + esc(t('role.admin')) + '</option><option value="moderator">' + esc(t('role.moderator')) + '</option><option value="orders">' + esc(t('role.orders')) + '</option><option value="catalog">' + esc(t('role.catalog')) + '</option><option value="owner">' + esc(t('role.owner')) + '</option></select></label>' +
      '<div class="permgrid" id="perms">' + ALL_PERMS.map(function (p) { return '<label><input type="checkbox" value="' + p + '"> ' + esc(t('perm.' + p)) + '</label>'; }).join('') + '</div><p class="fe" hidden></p><button class="btn" type="submit" style="justify-self:start">' + esc(t('adm.addMember')) + '</button></form></div>';
    var f = $('tform'); function preset() { var r = f.role.value; [].forEach.call($('perms').querySelectorAll('input'), function (c) { c.checked = ROLE_PERMS[r].indexOf(c.value) > -1; c.disabled = r === 'owner'; }); } f.role.onchange = preset; preset();
    f.addEventListener('submit', function (e) { e.preventDefault(); var er = f.querySelector('.fe'); er.hidden = true; var perms = [].filter.call($('perms').querySelectorAll('input'), function (c) { return c.checked; }).map(function (c) { return c.value; });
      AD.teamSet(f.email.value.trim(), f.role.value, f.role.value === 'owner' ? null : perms).then(function () { U.toast(t('profile.saved')); R.team(); }).catch(function (x) { er.textContent = U.friendly(x); er.hidden = false; }); });
    main().onclick = function (e) { var b = e.target.closest('[data-rm]'); if (!b) return; var id = b.closest('tr').dataset.uid; U.confirm(t('adm.rmMemberQ'), { danger: true, ok: t('common.remove') }).then(function (y) { if (y) AD.teamRemove(id).then(function () { U.toast(t('profile.saved')); R.team(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); }); };
  }).catch(function (e) { if (main()) main().innerHTML = errBox(e); });
};

/* ---------- الإعدادات: إعلان، تواصل، رسوم الشحن ---------- */
R.settings = function () {
  Promise.all([KAPI.settings(), KAPI.fees()]).then(function (r) {
    var s = r[0] || {}, fees = r[1] || [], an = s.announcement || { active: false, kind: 'info', text: {} }, ct = s.contact || {}; if (!main()) return;
    main().innerHTML = '<div class="head"><h2>' + esc(t('adm.settings')) + '</h2></div>' +
      '<div class="panel"><h3>' + U.icon('info') + esc(t('adm.announce')) + '</h3><form class="form" id="aform" style="max-width:none" novalidate><label class="chk" style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" name="active"' + (an.active ? ' checked' : '') + '> ' + esc(t('adm.announceOn')) + '</label>' +
      '<label>' + esc(t('adm.announceKind')) + '<select name="kind"><option value="info"' + (an.kind === 'info' ? ' selected' : '') + '>' + esc(t('adm.kindInfo')) + '</option><option value="warn"' + (an.kind === 'warn' ? ' selected' : '') + '>' + esc(t('adm.kindWarn')) + '</option></select></label>' +
      ['ar', 'en', 'fr'].map(function (l) { return '<label>' + esc(I18N.LANGS[l].name) + '<input name="t_' + l + '" maxlength="200" dir="' + I18N.LANGS[l].dir + '" value="' + esc((an.text || {})[l] || '') + '"></label>'; }).join('') + '<button class="btn" type="submit" style="justify-self:start">' + esc(t('common.save')) + '</button></form></div>' +
      '<div class="panel"><h3>' + U.icon('mail') + esc(t('adm.contact')) + '</h3><form class="form" id="cform2" style="max-width:none" novalidate><label>WhatsApp<input name="wa" type="tel" dir="ltr" maxlength="20" value="' + esc(ct.whatsapp || '') + '"></label><label>Email<input name="em" type="email" dir="ltr" maxlength="80" value="' + esc(ct.email || '') + '"></label><button class="btn" type="submit" style="justify-self:start">' + esc(t('common.save')) + '</button></form></div>' +
      (can('settings') ? '<div class="panel"><h3>' + U.icon('box') + esc(t('adm.shipping')) + '</h3><div class="tblwrap"><table class="tbl"><tbody>' + fees.map(function (f) { return '<tr data-gov="' + esc(f.gov) + '"><td>' + esc(f.gov) + '</td><td style="width:140px"><input type="number" min="0" max="1000" value="' + esc(f.fee) + '" data-fee aria-label="' + esc(f.gov) + '"></td><td style="width:90px"><button type="button" class="btn sm" data-sf hidden>' + esc(t('common.save')) + '</button></td></tr>'; }).join('') + '</tbody></table></div></div>' : '');
    function fail(x) { U.toast(U.friendly(x), { kind: 'err' }); }
    $('aform').addEventListener('submit', function (e) { e.preventDefault(); var f = e.target; AD.settingSet('announcement', { active: f.active.checked, kind: f.kind.value, text: { ar: f.t_ar.value.trim(), en: f.t_en.value.trim(), fr: f.t_fr.value.trim() } }).then(function () { U.toast(t('profile.saved')); if (window.KApp) KApp.loadSite(); }).catch(fail); });
    $('cform2').addEventListener('submit', function (e) { e.preventDefault(); var f = e.target, wa = U.digits(f.wa.value); if (wa && !/^[0-9+]{8,16}$/.test(wa)) { U.toast(t('err.whatsapp'), { kind: 'err' }); return; } AD.settingSet('contact', { whatsapp: wa, email: f.em.value.trim() }).then(function () { U.toast(t('profile.saved')); if (window.KApp) KApp.loadSite(); }).catch(fail); });
    main().addEventListener('input', function (e) { var i = e.target.closest('[data-fee]'); if (i) i.closest('tr').querySelector('[data-sf]').hidden = false; });
    main().addEventListener('click', function (e) { var b = e.target.closest('[data-sf]'); if (!b) return; var tr = b.closest('tr'), v = parseInt(tr.querySelector('[data-fee]').value, 10); if (!(v >= 0 && v <= 1000)) { U.toast(t('err.price'), { kind: 'err' }); return; } AD.shippingSet(tr.dataset.gov, v).then(function () { b.hidden = true; U.toast(t('profile.saved')); }).catch(fail); });
  }).catch(function (e) { if (main()) main().innerHTML = errBox(e); });
};

/* ---------- سجل النشاط ---------- */
R.audit = function () {
  AD.audit().then(function (rows) {
    if (!main()) return;
    main().innerHTML = '<div class="head"><div><h2>' + esc(t('adm.audit')) + '</h2><p class="muted">' + esc(t('adm.auditSub')) + '</p></div></div><ul class="audit panel" style="padding:.6rem 1rem">' + ((rows || []).length ? rows.map(function (a) {
      var label = I18N.has('audit.' + a.action) ? t('audit.' + a.action) : a.action; var meta = a.meta ? JSON.stringify(a.meta) : '';
      return '<li><time>' + esc(U.date(a.at)) + '</time><b dir="ltr">' + esc(a.actor_email || '—') + '</b><span>' + esc(label) + '</span>' + (a.target ? '<code dir="ltr">' + esc(a.target) + '</code>' : '') + (meta && meta !== 'null' ? '<small class="muted" dir="ltr">' + esc(meta.slice(0, 120)) + '</small>' : '') + '</li>'; }).join('') : '<li class="muted">' + esc(t('adm.nothing')) + '</li>') + '</ul>';
  }).catch(function (e) { if (main()) main().innerHTML = errBox(e); });
};

KR.add({ admin: page });
})();
