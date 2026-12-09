/* كتابي: التطبيق (الراوتر، الدخول والزائر، الهيدر وقائمة الحساب، الرئيسية، المكتبة المجانية، صفحة الكتاب، الإعلانات). */
(function () {
'use strict';
var U = window.KU, esc = U.esc, $ = U.$, CFG = window.KITABI_CONFIG || {};
var SHELF_ITEMS = [['shelf.nov', 'nov', 214, 36, 'k0'], ['shelf.sci', 'sci', 186, 30, 'k3'], ['shelf.hist', 'hist', 252, 38, 'k1'], ['shelf.think', 'faith', 192, 30, 'k4'], ['shelf.kids', 'kids', 218, 34, 'k2'], ['shelf.poetry', 'other', 168, 26, 'k5'], ['shelf.prog', 'sci', 236, 36, 'k0'], ['shelf.phil', 'faith', 202, 30, 'k3'], ['shelf.study', 'study', 224, 36, 'k1']];
var state = { lib: { cat: '', q: '' }, shelf: null, cleanup: null };

/* ============================ الدخول والزائر ============================ */
var mode = 'in', pendingHash = null;
function showLoginView(overlay, reasonKey) {
  var v = $('login-view'); v.hidden = false; v.classList.toggle('overlay', !!overlay);
  var au = v.querySelector('.auth'); if (au) { if (overlay) au.removeAttribute('role'); else au.setAttribute('role', 'main'); } /* main واحد بس: في الـ overlay التطبيق اللي ورا عنده main */ $('login-close').hidden = !overlay;
  var r = $('login-reason'); r.hidden = !reasonKey; if (reasonKey) r.textContent = t(reasonKey);
  $('err').hidden = true; if (overlay) { pendingHash = location.hash; document.documentElement.classList.add('lock'); }
  var mini = $('login-mini'); if (mini && !mini.firstChild) { mini.innerHTML = [['k0', 90], ['k1', 120], ['k2', 100], ['k3', 130], ['k4', 85], ['k5', 110], ['k0', 140]].map(function (x, i) { return '<i class="' + x[0] + '" style="--h:' + x[1] + 'px;--n:' + i + '"></i>'; }).join(''); }
  setTimeout(function () { $('li').focus(); }, 60);
}
function hideLoginView() { $('login-view').hidden = true; $('login-view').classList.remove('overlay'); document.documentElement.classList.remove('lock'); }
U.showLogin = function (reasonKey) { showLoginView(true, reasonKey); };
function setMode(m) {
  mode = m; $('t-in').setAttribute('aria-selected', m === 'in'); $('t-up').setAttribute('aria-selected', m === 'up'); $('l-name').hidden = m === 'in'; $('lgo').textContent = t(m === 'in' ? 'login.go' : 'login.create'); $('forgot').hidden = m === 'up';
  $('lp').autocomplete = m === 'in' ? 'current-password' : 'new-password'; $('err').hidden = true; clearFieldErrors();
}
function loginError(m) { var e = $('err'); e.className = 'alert'; e.textContent = m; e.hidden = !m; }
/* validation لحظي في الدخول/التسجيل: بنفس .fe و .inp[data-bad] الموجودين. بتتفحص عند الخروج من الحقل (لو اتكتب فيه حاجة) وبعدين مع كل كتابة لحد ما يتصلّح. */
function fieldErr(id, msg) {
  var i = $(id), w = $('w-' + id), e = $('fe-' + id);
  if (msg) {
    if (!e) { e = document.createElement('small'); e.className = 'fe'; e.id = 'fe-' + id; i.closest('label').appendChild(e); }
    e.textContent = msg; e.hidden = false; i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', 'fe-' + id); if (w) w.setAttribute('data-bad', '1');
  } else { if (e) e.hidden = true; i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); if (w) w.removeAttribute('data-bad'); }
  return !msg;
}
var LOGIN_RULES = {
  ln: function (v) { return mode === 'up' && !v.trim() ? t('login.needName') : ''; },
  li: function (v) { v = v.trim(); return !v ? t('login.needEmail') : (/^[^\s@]+@[^\s@]+$/.test(v) ? '' : t('auth.err.email')); },
  lp: function (v) { return !v ? t('login.fill') : (mode === 'up' && v.length < 8 ? t('auth.err.weak') : ''); }
};
function checkField(id) { return fieldErr(id, LOGIN_RULES[id]($(id).value)); }
function bindLiveValidation() {
  ['ln', 'li', 'lp'].forEach(function (id) {
    var el = $(id), touched = false;
    el.addEventListener('input', function () { touched = true; if (el.getAttribute('aria-invalid') || (id === 'lp' && mode === 'up')) checkField(id); });
    el.addEventListener('blur', function () { if (touched || el.value) { touched = true; checkField(id); } });
  });
}
function clearFieldErrors() { ['ln', 'li', 'lp'].forEach(function (id) { fieldErr(id, ''); }); }
function bindLogin() {
  bindLiveValidation();
  $('t-in').onclick = function () { setMode('in'); }; $('t-up').onclick = function () { setMode('up'); };
  $('eye').onclick = function () { var p = $('lp'), s = p.type === 'password'; p.type = s ? 'text' : 'password'; this.textContent = t(s ? 'login.hide' : 'login.show'); this.setAttribute('aria-pressed', s); };
  $('login-close').onclick = function () { hideLoginView(); };
  $('guest-btn').onclick = function () { KA.setGuest(true); hideLoginView(); enterApp(); var back = pendingHash; pendingHash = null; if (back && back !== location.hash) location.hash = back; else route(); };
  $('gbtn').onclick = function () { loginError(''); KA.google().catch(function (e) { loginError(KA.nice(e)); }); };
  $('forgot').onclick = function () {
    var em = $('li').value.trim(); if (!em) { loginError(t('login.needEmail')); $('li').focus(); return; }
    KA.forgot(em).then(function () { var e = $('err'); e.className = 'alert okm'; e.textContent = t('login.resetSent'); e.hidden = false; }).catch(function (e) { loginError(KA.nice(e)); });
  };
  $('f-in').addEventListener('submit', function (e) {
    e.preventDefault(); loginError('');
    var bad = ['ln', 'li', 'lp'].filter(function (id) { return !checkField(id); }); if (bad.length) { $(bad[0]).focus(); return; }
    var em = $('li').value.trim(), pw = $('lp').value, nm = $('ln').value.trim();
    if (!em || !pw) return loginError(t('login.fill')); if (mode === 'up' && !nm) return loginError(t('login.needName')); if (mode === 'up' && pw.length < 8) return loginError(t('auth.err.weak'));
    var b = $('lgo'); b.disabled = true; b.textContent = t('login.wait');
    (mode === 'in' ? KA.signIn(em, pw, $('rem').checked) : KA.signUp(nm, em, pw, $('rem').checked)).then(function (r) {
      if (r && r.needConfirm) { var m = $('err'); m.className = 'alert okm'; m.textContent = t('login.confirm'); m.hidden = false; return; }
      var back = pendingHash; pendingHash = null; hideLoginView(); afterAuth(back);
    }).catch(function (x) { loginError(KA.nice(x)); }).then(function () { b.disabled = false; b.textContent = t(mode === 'in' ? 'login.go' : 'login.create'); });
  });
}
function afterAuth(back) {
  KA.setGuest(false); enterApp(); KSet.pull(); KSO.SH.load(); loadMyProfile();
  if (back && back !== location.hash) location.hash = back; else route();
}
function loadMyProfile() {
  if (!KA.user) return; KAPI.profileGet(KA.user.id).then(function (p) { if (p && p.exists) { KA.user.name = p.name || KA.user.name; KA.user.avatar = p.avatar; renderAcct(); } }).catch(function () { });
}

/* ============================ الهيدر ============================ */
function renderAcct() {
  var a = $('acct'), u = KA.user; if (!a) return;
  if (!u) { a.innerHTML = '<button type="button" class="btn sm" id="loginbtn">' + esc(t('login.go')) + '</button>'; $('loginbtn').onclick = function () { showLoginView(true); }; return; }
  var first = (u.name || '').split(' ')[0] || '';
  a.innerHTML = '<button type="button" class="acct-btn" id="acctbtn" aria-label="' + esc(u.name || first) + '" aria-haspopup="menu" aria-expanded="false">' + U.avatar({ name: u.name, avatar: u.avatar }, 34) + '<span class="nm">' + esc(first) + '</span></button>';
  $('acctbtn').onclick = function (e) { e.stopPropagation(); toggleMenu(); };
}
function toggleMenu() {
  var old = document.querySelector('.menu.am'); if (old) { old.remove(); $('acctbtn').setAttribute('aria-expanded', 'false'); return; }
  var u = KA.user, m = document.createElement('div'); m.className = 'menu am'; m.setAttribute('role', 'menu');
  m.innerHTML = '<div class="who">' + esc(u.email || '') + '</div><a role="menuitem" href="#profile">' + U.icon('user') + esc(t('menu.profile')) + '</a><a role="menuitem" href="#orders">' + U.icon('box') + esc(t('menu.orders')) + '</a><a role="menuitem" href="#sell">' + U.icon('tag') + esc(t('nav.sell')) + '</a>' +
    (u.admin ? '<a role="menuitem" href="#admin">' + U.icon('shield') + esc(t('menu.admin')) + '</a>' : '') + '<hr><button type="button" role="menuitem" data-settings>' + U.icon('gear') + esc(t('settings.title')) + '</button><button type="button" role="menuitem" data-logout>' + U.icon('lock') + esc(t('menu.logout')) + '</button>';
  $('acct').appendChild(m); $('acctbtn').setAttribute('aria-expanded', 'true');
  function close(ev) { if (ev && m.contains(ev.target) && !ev.target.closest('a,button')) return; m.remove(); if ($('acctbtn')) $('acctbtn').setAttribute('aria-expanded', 'false'); document.removeEventListener('click', close, true); document.removeEventListener('keydown', esc_); }
  function esc_(e) { if (e.key === 'Escape') close(); }
  setTimeout(function () { document.addEventListener('click', close, true); document.addEventListener('keydown', esc_); }, 0);
  m.addEventListener('click', function (e) {
    if (e.target.closest('[data-settings]')) KSet.open('general');
    if (e.target.closest('[data-logout]')) { KA.signOut().then(function () { location.hash = ''; location.reload(); }); }
  });
}
function enterApp() {
  hideLoginView(); $('app').hidden = false; renderAcct(); KShop.badge();
  var tgl = $('navtoggle'); tgl.onclick = function () { var o = $('nav').classList.toggle('open'); tgl.setAttribute('aria-expanded', o); };
  $('nav').addEventListener('click', function (e) { if (e.target.closest('a')) { $('nav').classList.remove('open'); tgl.setAttribute('aria-expanded', 'false'); } });
}

/* ============================ الإعلان + إعدادات الموقع ============================ */
function loadSite() {
  return KAPI.settings().then(function (s) { KR.site.settings = s || {}; announce(); }).catch(function () { });
}
function announce() {
  var a = (KR.site.settings && KR.site.settings.announcement), box = $('announce'); if (!box) return;
  var txt = a && a.active && ((a.text || {})[I18N.lang] || (a.text || {}).ar || ''); var dismissed = sessionStorage.getItem('kann') === txt;
  if (!txt || dismissed) { box.hidden = true; return; }
  box.className = 'announce' + (a.kind === 'warn' ? ' warn' : ''); box.innerHTML = '<span></span><button type="button" aria-label="' + esc(t('common.close')) + '">×</button>'; box.firstChild.textContent = txt; box.hidden = false;
  box.querySelector('button').onclick = function () { try { sessionStorage.setItem('kann', txt); } catch (e) { } box.hidden = true; };
}

/* ============================ الراوتر ============================ */
var HOME_NAV = { '': '', library: 'library', book: 'library', read: 'library', store: 'store', request: 'store', market: 'market', shop: 'market', item: 'market', cart: 'market', done: 'market', community: 'community', u: 'community', sell: 'sell' };
var LEGACY = { books: 'library', catalog: 'store', shop: 'market', mine: 'orders' };
function parseHash() { var h = location.hash.replace(/^#\/?/, ''), i = h.indexOf('/'), name = i < 0 ? h : h.slice(0, i), arg = i < 0 ? '' : h.slice(i + 1); try { arg = decodeURIComponent(arg); } catch (e) { } return { name: name, arg: arg }; }
function route() {
  if (!KA.user && !KA.isGuest()) { showLoginView(false); return; }
  hideLoginView(); $('app').hidden = false;
  var p = parseHash(); if (LEGACY[p.name]) { location.replace('#' + LEGACY[p.name]); return; }
  if (state.cleanup) { try { state.cleanup(); } catch (e) { } state.cleanup = null; }
  if (state.shelf) { state.shelf.destroy(); state.shelf = null; }
  var f = KR.routes[p.name] || (p.name === '' ? pageHome : null); if (!f) f = pageHome;
  [].forEach.call(document.querySelectorAll('[data-nav]'), function (a) { var on = a.dataset.nav === (HOME_NAV[p.name] || ''); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  var r = f(p.arg, $('view')); if (typeof r === 'function') state.cleanup = r;
  if (p.name !== 'admin' || !state.lastAdmin) window.scrollTo(0, 0); state.lastAdmin = p.name === 'admin';
  document.title = t('meta.title'); var m = $('view'); if (document.activeElement === document.body) m.focus({ preventScroll: true });
  I18N.apply($('app'));
}

/* ============================ الرئيسية ============================ */
function door(cls, ic, href, title, text, tag) { return '<a class="door ' + cls + '" href="' + href + '"><span class="dic">' + U.icon(ic) + '</span><span class="dtag">' + esc(tag) + '</span><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><span class="dgo">' + esc(t('home.explore')) + U.icon('chev') + '</span></a>'; }
function pageHome() {
  var c = { free: KBK.FREE.length, store: KBK.storeList().length };
  KShop.view('<div class="hero"><div class="wrap"><div><span class="seclabel gold">' + U.icon('sparkle') + esc(t('home.badge')) + '</span><h1>' + esc(t('home.h1a')) + '<br>' + esc(t('home.h1b')) + '</h1><p class="lead">' + esc(t('home.lead')) + '</p><div class="row cta"><a class="btn" href="#library">' + esc(t('home.ctaLib')) + '</a><a class="btn g" href="#community">' + esc(t('home.ctaCom')) + '</a></div>' +
    '<div class="stats"><div><b>' + I18N.num(c.free) + '</b><span>' + esc(t('home.statFree')) + '</span></div><div><b>' + I18N.num(c.store) + '</b><span>' + esc(t('home.statStore')) + '</span></div><div><b id="stat-m">…</b><span>' + esc(t('home.statMarket')) + '</span></div></div></div>' +
    '<div class="hero-shelf"><div id="shelf3d" role="group" aria-label="' + esc(t('home.shelfAria')) + '"></div><div class="s3d-cap" id="shelfcap" aria-live="polite"></div></div></div></div>' +
    '<div class="wrap"><div class="doors">' + door('d1', 'headphones', '#library', t('home.d1t'), t('home.d1p'), t('home.d1tag')) + door('d2', 'tag', '#store', t('home.d2t'), t('home.d2p'), t('home.d2tag')) + door('d3', 'users', '#market', t('home.d3t'), t('home.d3p'), t('home.d3tag')) + '</div></div>' +
    '<section class="sec"><div class="wrap"><div class="head"><div><span class="seclabel">' + U.icon('headphones') + esc(t('lib.label')) + '</span><h2>' + esc(t('lib.title')) + '</h2></div><a class="btn g sm" href="#library">' + esc(t('home.seeAll')) + '</a></div><div class="grid" id="hfree"></div></div></section>' +
    '<section class="sec"><div class="wrap"><div class="head"><div><span class="seclabel gold">' + U.icon('tag') + esc(t('store.label')) + '</span><h2>' + esc(t('store.title')) + '</h2></div><a class="btn g sm" href="#store">' + esc(t('home.seeAll')) + '</a></div><div class="grid" id="hstore"></div></div></section>' +
    '<section class="sec"><div class="wrap"><div class="head"><div><span class="seclabel rose">' + U.icon('users') + esc(t('market.label')) + '</span><h2>' + esc(t('market.title')) + '</h2></div><a class="btn g sm" href="#market">' + esc(t('home.seeAll')) + '</a></div><div class="grid" id="hmarket"><div class="skel card-s"></div><div class="skel card-s"></div><div class="skel card-s"></div></div></div></section>' +
    '<section class="sec"><div class="wrap"><div class="head"><div><span class="seclabel">' + U.icon('comment') + esc(t('com.label')) + '</span><h2>' + esc(t('com.title')) + '</h2></div><a class="btn g sm" href="#community">' + esc(t('home.seeAll')) + '</a></div><div id="hcom" style="display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))"></div></div></section>');
  $('hfree').innerHTML = KBK.FREE.filter(function (b) { return KBK.readable(b[0]); }).slice(0, 8).map(freeCard).join('');
  $('hstore').innerHTML = KBK.storeList().slice(0, 8).map(KShop.scard).join('');
  KShop.loadListings(true).then(function (r) { $('stat-m').textContent = I18N.num(r.length); $('hmarket').innerHTML = r.length ? r.slice(0, 8).map(KShop.lcard).join('') : '<p class="empty">' + esc(t('market.none')) + '</p>'; }).catch(function () { $('stat-m').textContent = '0'; $('hmarket').innerHTML = '<p class="empty">' + esc(t('market.none')) + '</p>'; });
  KAPI.feed({ sort: 'new', limit: 3 }).then(function (rows) {
    var el = $('hcom'); if (!el) return;
    el.innerHTML = (rows || []).length ? rows.map(function (p) { return '<a class="post" href="#community" style="text-decoration:none"><div class="phead"><span class="av" style="width:40px;height:40px;background:var(--pri);color:#fff;border-color:transparent">' + esc(U.initials(p.name)) + '</span><div class="who"><b dir="auto">' + esc(p.name) + '</b><small>' + esc(U.when(p.created_at)) + '</small></div></div><b dir="auto">' + esc(p.title) + '</b>' + U.stars(p.rating) + '<p class="muted pbody clamp" dir="auto" style="margin:0">' + esc(p.body) + '</p></a>'; }).join('') : '<p class="empty">' + esc(t('com.none')) + '</p>';
  }).catch(function () { });
  /* الرف 3D */
  var items = SHELF_ITEMS.map(function (s) { return { label: t(s[0]), cat: s[1], h: s[2], w: s[3], tone: s[4], key: s[0] }; });
  var cap = $('shelfcap');
  function capIdle() { cap.innerHTML = '<span class="hintx">' + esc(t('home.shelfHint')) + '</span>'; }
  KFX.fonts().then(function () {
    if (!$('shelf3d')) return;
    state.shelf = new KShelf.Shelf($('shelf3d'), { items: items, onSelect: function (it) {
      if (!it) { capIdle(); return; }
      var n = KBK.FREE.filter(function (b) { return b[3] === it.cat; }).length + KBK.storeList().filter(function (s) { return s.cat === it.cat; }).length;
      cap.innerHTML = '<b>' + esc(it.label) + '</b><span class="muted">' + esc(tn('count.books', n)) + '</span><a class="btn sm" href="#library/cat:' + it.cat + '">' + esc(t('home.browseShelf')) + '</a>';
    }, onPick: function (it) { location.hash = 'library/cat:' + it.cat; } });
    capIdle();
  });
}

/* ============================ المكتبة المجانية ============================ */
function freeCard(b) {
  var id = b[0], bk = KBK.byKey('f' + id), rd = KBK.readable(id);
  return '<article class="card"><a class="cl" href="#book/' + id + '">' + U.coverBox(bk) + '<h3 dir="auto">' + esc(bk.title) + '</h3></a><span class="muted" dir="auto">' + esc(bk.author) + '</span><span class="tag ok">' + esc(t('bot.free')) + '</span><a class="btn sm" href="' + esc(KBK.freeHref(id)) + '"' + (rd ? '' : ' target="_blank" rel="noopener noreferrer"') + '>' + esc(t(rd ? 'lib.read' : 'lib.open')) + '</a></article>';
}
function drawLib() {
  var q = state.lib.q.toLowerCase(), r = KBK.FREE.filter(function (b) { var k = 'f' + b[0], bk = KBK.byKey(k); return (!state.lib.cat || b[3] === state.lib.cat) && (!q || (bk.title + ' ' + bk.author + ' ' + b[1] + ' ' + b[2]).toLowerCase().indexOf(q) > -1); });
  $('lres').textContent = tn('count.books', r.length); $('lgrid').innerHTML = r.length ? r.map(freeCard).join('') : '<p class="empty">' + esc(t('market.noMatch')) + '</p>';
  [].forEach.call(document.querySelectorAll('#lchips .chip'), function (c) { c.setAttribute('aria-pressed', c.dataset.c === state.lib.cat); });
}
function pageLibrary(arg) {
  if (/^cat:/.test(arg || '')) { state.lib.cat = arg.slice(4); state.lib.q = ''; } else if (arg) { state.lib.q = arg; state.lib.cat = ''; }
  KShop.view('<section class="sec first"><div class="wrap">' + KShop.demoBar() + '<div class="head"><div><span class="seclabel">' + U.icon('headphones') + esc(t('lib.label')) + '</span><h2>' + esc(t('lib.title')) + '</h2><p class="muted">' + esc(t('lib.sub')) + '</p></div><p id="lres" class="muted" aria-live="polite"></p></div>' +
    '<div class="tools"><label class="search">' + U.icon('search') + '<input id="lq" type="search" placeholder="' + esc(t('common.searchBook')) + '" value="' + esc(state.lib.q) + '" aria-label="' + esc(t('common.searchBook')) + '"></label></div><div class="chips" id="lchips" role="group"><button type="button" class="chip" data-c="">' + esc(t('common.all')) + '</button>' +
    KBK.CAT_KEYS.map(function (k) { return '<button type="button" class="chip" data-c="' + k + '">' + esc(t('cat.' + k)) + '</button>'; }).join('') + '</div><div class="grid" id="lgrid"></div></div></section>');
  $('lq').addEventListener('input', function () { state.lib.q = this.value.trim(); drawLib(); });
  $('lchips').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) { state.lib.cat = b.dataset.c; drawLib(); } });
  drawLib();
}

/* ============================ صفحة كتاب مجاني ============================ */
function pageBook(id) {
  id = +id; var bk = KBK.byKey('f' + id);
  if (!bk) { KShop.view('<section class="sec first"><div class="wrap"><p class="empty">' + esc(t('request.notFound')) + '</p><a class="btn" href="#library">' + esc(t('nav.library')) + '</a></div></section>'); return; }
  var rd = KBK.readable(id), key = 'f' + id, b = KBK.free(id);
  KShop.view('<section class="sec first"><div class="wrap"><a class="note" href="#library">← ' + esc(t('nav.library')) + '</a><div class="bk"><div class="bkvisual"><div id="big3d"></div><p class="hint" style="margin:0;text-align:center">' + esc(t('book.dragHint')) + '</p></div>' +
    '<div><span class="seclabel">' + U.icon('headphones') + esc(t('lib.label')) + '</span><h1 dir="auto">' + esc(bk.title) + '</h1><p class="muted" dir="auto">' + esc(bk.author) + '</p><p><span class="tag">' + esc(t('cat.' + b[3])) + '</span> <span class="tag">' + esc(KBK.freeMeta(id)) + '</span> <span class="tag ok">' + esc(t('bot.free')) + '</span></p><p dir="auto">' + esc(KBK.freeDesc(id)) + '</p>' +
    '<div class="row btns">' + (rd ? '<a class="btn" id="b-read" href="#read/' + id + '">' + U.icon('book') + esc(t('lib.readNow')) + '</a><a class="btn g" id="b-listen" href="#read/' + id + '">' + U.icon('headphones') + esc(t('lib.listenNow')) + '</a>' : '<a class="btn" href="' + esc(b[6]) + '" target="_blank" rel="noopener noreferrer">' + esc(t('lib.openSource')) + '</a>') +
    '<button type="button" class="btn g" data-share="' + key + '" data-title="' + esc(bk.title) + '">' + U.icon('share') + esc(t('common.share')) + '</button>' + (rd ? '<a class="btn g" href="' + esc(b[7]) + '" download>' + esc(t('rd.download')) + '</a>' : '') + '</div>' + KSO.SH.bar(key) +
    '<p style="margin-block-start:1rem"><button type="button" class="btn g sm" id="b-post">' + U.icon('edit') + esc(t('book.writePost')) + '</button> <a class="btn g sm" href="#community/' + key + '">' + esc(t('book.seePosts')) + '</a></p></div></div><div id="brev" style="margin-block-start:2rem"></div></div></section>');
  var v3 = new KShelf.Book3D($('big3d'), { cover: bk.img, alt: bk.alt, title: bk.title, author: bk.author, pages: KBK.freePages(id) || 220, rtl: bk.lang === 'ar', width: 230 });
  var bl = $('b-listen'), br = $('b-read');
  if (br) { br.addEventListener('pointerenter', function () { v3.fx('ebook'); }); br.addEventListener('focus', function () { v3.fx('ebook'); }); }
  if (bl) { bl.addEventListener('pointerenter', function () { v3.fx('audio'); }); bl.addEventListener('focus', function () { v3.fx('audio'); }); }
  [br, bl].forEach(function (x) { if (x) { x.addEventListener('pointerleave', function () { v3.fx(null); }); x.addEventListener('blur', function () { v3.fx(null); }); } });
  $('b-post').onclick = function () { KCommunity.compose(key); };
  KSO.reviews($('brev'), key);
  return function () { v3.destroy(); };
}

/* ============================ تشغيل ============================ */
function bootstrap() {
  I18N.setLang(I18N.detect(), true); KSet.set('theme', KSet.get('theme'), true);
  bindLogin(); setMode('in');
  var gi = $('gear-ic'); if (gi) gi.innerHTML = U.icon('gear').replace(/^<svg[^>]*>|<\/svg>$/g, '');
  KR.add({ library: pageLibrary, book: pageBook });
  var finish = function () {
    if (KA.authError) { showLoginView(false); loginError(KA.authError); KA.authError = null; }
    if (KA.user) { KSet.pull(); KSO.SH.load(); loadMyProfile(); KA.refreshMe().then(function () { renderAcct(); if (parseHash().name === 'admin') route(); }).catch(function () { /* فشل تحديث الصلاحيات: نكمّل بالبيانات المحفوظة والصفحات بتعرض أخطاءها بنفسها */ }); }
    return loadSite();
  };
  Promise.all([KAPI.loadStore(), finish()]).then(function () { if (KA.user || KA.isGuest()) enterApp(); route(); }).catch(function (e) { /* لو تحميل الأساسيات فشل ما نسيبش الشاشة فاضية: ندخل التطبيق وبنبّه */ if (KA.user || KA.isGuest()) enterApp(); route(); U.toast(U.friendly(e), { kind: 'err' }); });
  if (!KA.user && !KA.isGuest()) route();
  window.addEventListener('hashchange', route);
  I18N.onChange(function () { setMode(mode); renderAcct(); KShop.badge(); announce(); if (!$('login-view').hidden) I18N.apply($('login-view')); route(); });
  KA.onChange(function () { renderAcct(); KSO.SH.load(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var n = $('nav'); if (n) n.classList.remove('open'); } });
}
window.KApp = { renderAcct: renderAcct, loadSite: loadSite, route: route };
function ready(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f); else f(); }
ready(function () { KA.init().catch(function () { }).then(bootstrap); });
})();
