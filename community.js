/* كتابي: المجتمع. بوستات حقيقية بتتحفظ (إعجابات وتعليقات كمان)، كاتب بوست، تعليقات، مشاركة، إبلاغ، بروفايلات القرّاء. */
(function () {
'use strict';
var U = window.KU, esc = U.esc, $ = U.$, PAGE = 12;
var S = { sort: 'new', q: '', book: '', items: [], more: false, loading: false, token: 0 };

function bookOf(key) { return key ? KBK.byKey(key) : null; }
function avatarFor(userId, name, size) { var p = KSO.people.get(userId); return '<a href="#u/' + esc(userId) + '" class="avl" data-uid="' + esc(userId) + '" aria-label="' + esc(name) + '">' + U.avatar({ name: (p && p.name) || name, avatar: p && p.avatar }, size || 44) + '</a>'; }
function fixAvatars(root) {
  var ids = [].map.call(root.querySelectorAll('[data-uid]'), function (a) { return a.dataset.uid; });
  KSO.people.fetch(ids).then(function () {
    [].forEach.call(root.querySelectorAll('a.avl[data-uid]'), function (a) {
      var p = KSO.people.get(a.dataset.uid); if (p && p.avatar) { var size = parseInt(a.querySelector('.av').style.width, 10) || 44; a.innerHTML = U.avatar({ name: p.name, avatar: p.avatar }, size); }
    });
  });
}

/* ---------------- كارت البوست ---------------- */
function postHtml(p) {
  var b = bookOf(p.book_key), mine = KA.user && p.user_id === KA.user.id, long = p.body.length > 320 || p.body.split('\n').length > 5;
  var cover = b ? '<span class="mc">' + (b.img ? '<img src="' + esc(b.img) + '"' + (b.alt ? ' data-alt="' + esc(b.alt) + '"' : '') + ' alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '</span>' : '<span class="mc" aria-hidden="true"></span>';
  var chipTag = b ? 'a' : 'div';
  return '<article class="post" data-id="' + esc(p.id) + '" aria-label="' + esc(p.title) + '"><header class="phead">' + avatarFor(p.user_id, p.name) +
    '<div class="who"><a href="#u/' + esc(p.user_id) + '" dir="auto">' + esc(p.name) + '</a><small>' + esc(U.when(p.created_at)) + (p.edited ? ' · ' + esc(t('com.edited')) : '') + (p.verified ? ' · <span class="ver">' + esc(t('com.verified')) + '</span>' : '') + '</small></div>' +
    '<div class="acct"><button type="button" class="btn g ic sm" data-menu aria-haspopup="menu" aria-label="' + esc(t('com.more')) + '">' + U.icon('more') + '</button></div></header>' +
    '<' + chipTag + ' class="pbook2"' + (b ? ' href="' + esc(b.link) + '"' : '') + '>' + cover + '<span style="min-width:0"><b dir="auto">' + esc(p.title) + '</b>' + U.stars(p.rating) + '</span></' + chipTag + '>' +
    '<div class="pbody' + (long ? ' clamp' : '') + '" dir="auto">' + esc(p.body) + '</div>' + (long ? '<button type="button" class="morebtn" data-more>' + esc(t('com.readMore')) + '</button>' : '') +
    '<footer class="pact"><button type="button" class="lk" data-like aria-pressed="' + !!p.liked + '" aria-label="' + esc(t('com.like')) + '">' + U.icon('heart') + '<span data-lc>' + I18N.num(p.likes) + '</span></button>' +
    '<button type="button" data-cm aria-expanded="false">' + U.icon('comment') + '<span data-cc>' + I18N.num(p.comments) + '</span><span class="sr">' + esc(t('com.comments')) + '</span></button>' +
    '<button type="button" data-sharepost>' + U.icon('share') + '<span>' + esc(t('common.share')) + '</span></button><span class="sp"></span></footer><div class="thread" hidden></div></article>';
}
function draw() {
  var el = $('cfeed'); if (!el) return;
  if (!S.items.length) { el.innerHTML = '<div class="empty">' + esc(t(S.q || S.book ? 'com.noMatch' : 'com.none')) + '</div>'; }
  else el.innerHTML = S.items.map(postHtml).join('');
  $('cmore').hidden = !S.more; fixAvatars(el);
}
function load(reset) {
  if (S.loading) return; S.loading = true; var tok = ++S.token;
  if (reset) { S.items = []; $('cfeed').innerHTML = '<div class="skel" style="height:190px"></div><div class="skel" style="height:190px"></div>'; }
  $('cmore').disabled = true;
  KAPI.feed({ sort: S.sort, q: S.q, book: S.book, limit: PAGE + 1, offset: S.items.length }).then(function (rows) {
    if (tok !== S.token) return; rows = rows || []; S.more = rows.length > PAGE; S.items = S.items.concat(rows.slice(0, PAGE)); draw();
  }).catch(function (e) { if (tok !== S.token) return; $('cfeed').innerHTML = '<div class="empty">' + esc(U.friendly(e)) + '</div>'; }).then(function () { S.loading = false; var m = $('cmore'); if (m) m.disabled = false; });
}
function find(id) { return S.items.filter(function (p) { return p.id === id; })[0]; }

/* ---------------- كتابة بوست ---------------- */
function bookMatches(q) {
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  var out = []; KBK.all().forEach(function (b) { if (out.length < 8 && (b.title + ' ' + (b.author || '')).toLowerCase().indexOf(q) > -1) out.push(b); }); return out;
}
function composer(pre) {
  if (!U.need('need.post')) return;
  var chosen = pre ? bookOf(pre) : null;
  var m = U.modal({ title: t('com.newPost'), wide: true, body: '<form class="cmp-form" novalidate><label class="form" style="max-width:none"><span style="font-weight:600">' + esc(t('com.whichBook')) + '</span><span class="picker"><input name="book" maxlength="200" autocomplete="off" placeholder="' + esc(t('com.bookPh')) + '" value="' + esc(chosen ? chosen.title : '') + '" aria-autocomplete="list" role="combobox" aria-expanded="false"><span class="picklist" hidden role="listbox"></span></span></label>' +
    '<div><div style="font-weight:600">' + esc(t('com.yourRating')) + '</div>' + KSO.starPicker('r', 0) + '</div>' +
    '<label class="form" style="max-width:none"><span style="font-weight:600">' + esc(t('com.yourThoughts')) + '</span><textarea name="body" maxlength="2000" rows="6" placeholder="' + esc(t('com.bodyPh')) + '" style="min-height:140px"></textarea></label><span class="counter" id="ccount">0 / 2000</span>' +
    '<p class="fe" hidden></p><div class="row end"><button type="button" class="btn g" data-cancel>' + esc(t('common.cancel')) + '</button><button type="submit" class="btn">' + esc(t('com.publish')) + '</button></div></form>' });
  var f = m.body.querySelector('form'), list = f.querySelector('.picklist'), inp = f.book, er = f.querySelector('.fe'), body = f.body;
  m.body.querySelector('[data-cancel]').onclick = function () { m.close(); };
  body.addEventListener('input', function () { $('ccount').textContent = I18N.num(body.value.length) + ' / 2000'; });
  function showList(rows) {
    if (!rows.length) { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); return; }
    list.innerHTML = rows.map(function (b, i) { return '<button type="button" role="option" data-i="' + i + '"><span class="mc">' + (b.img ? '<img src="' + esc(b.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '</span><span style="min-width:0"><b dir="auto">' + esc(b.title) + '</b><small dir="auto">' + esc(b.author || '') + '</small></span></button>'; }).join('');
    list._rows = rows; list.hidden = false; inp.setAttribute('aria-expanded', 'true');
  }
  inp.addEventListener('input', function () { chosen = null; showList(bookMatches(inp.value)); });
  inp.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); list.hidden = true; } });
  list.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (!b) return; chosen = list._rows[+b.dataset.i]; inp.value = chosen.title; list.hidden = true; });
  f.addEventListener('submit', function (e) {
    e.preventDefault(); er.hidden = true; var title = inp.value.trim(), rating = +f.querySelector('.starpick').dataset.val, text = body.value.trim();
    if (!title) { er.textContent = t('err.title'); er.hidden = false; return; }
    if (!rating) { er.textContent = t('rev.pickStars'); er.hidden = false; return; }
    if (text.length < 10) { er.textContent = t('err.body'); er.hidden = false; return; }
    var btn = f.querySelector('[type=submit]'); btn.disabled = true;
    KAPI.postCreate({ title: title, book: chosen ? chosen.key : null, rating: rating, body: text }).then(function () { m.close(); U.toast(t('com.published')); S.sort = 'new'; S.q = ''; S.book = ''; refreshBar(); load(true); }).catch(function (x) { er.textContent = U.friendly(x); er.hidden = false; btn.disabled = false; });
  });
}
function editPost(p) {
  var m = U.modal({ title: t('com.editPost'), wide: true, body: '<form class="cmp-form" novalidate><div>' + KSO.starPicker('r', p.rating) + '</div><textarea name="body" maxlength="2000" rows="6" style="min-height:140px;width:100%;padding:.6rem .9rem;border:1px solid var(--line);border-radius:12px;background:var(--bg)"></textarea><p class="fe" hidden></p><div class="row end"><button type="button" class="btn g" data-cancel>' + esc(t('common.cancel')) + '</button><button type="submit" class="btn">' + esc(t('common.save')) + '</button></div></form>' });
  var f = m.body.querySelector('form'), er = f.querySelector('.fe'); f.body.value = p.body;
  m.body.querySelector('[data-cancel]').onclick = function () { m.close(); };
  f.addEventListener('submit', function (e) {
    e.preventDefault(); var r = +f.querySelector('.starpick').dataset.val, text = f.body.value.trim();
    if (text.length < 10) { er.textContent = t('err.body'); er.hidden = false; return; }
    KAPI.postEdit(p.id, text, r || p.rating).then(function () { p.body = text; p.rating = r || p.rating; p.edited = true; m.close(); draw(); U.toast(t('profile.saved')); }).catch(function (x) { er.textContent = U.friendly(x); er.hidden = false; });
  });
}
function reportDialog(kind, id) {
  if (!U.need('need.report')) return;
  var m = U.modal({ title: t('com.report'), cls: 'small', body: '<p class="muted">' + esc(t('com.reportWhy')) + '</p><div class="sel"><select id="rsn"><option value="spam">' + esc(t('com.r.spam')) + '</option><option value="abuse">' + esc(t('com.r.abuse')) + '</option><option value="spoiler">' + esc(t('com.r.spoiler')) + '</option><option value="other">' + esc(t('com.r.other')) + '</option></select></div><div class="row end"><button type="button" class="btn g" data-n>' + esc(t('common.cancel')) + '</button><button type="button" class="btn" data-y>' + esc(t('com.sendReport')) + '</button></div>' });
  m.body.querySelector('[data-n]').onclick = function () { m.close(); };
  m.body.querySelector('[data-y]').onclick = function () { KAPI.report(kind, id, $('rsn').value).then(function () { m.close(); U.toast(t('com.reported')); }).catch(function (e) { U.toast(U.friendly(e), { kind: 'err' }); }); };
}

/* ---------------- تعليقات ---------------- */
function cmtHtml(c, post) {
  var can = c.mine || (KA.user && post.user_id === KA.user.id) || (KA.user && KA.user.admin);
  return '<div class="cmt" data-cid="' + esc(c.id) + '">' + avatarFor(c.user_id, c.name, 34) + '<div class="bub"><b dir="auto">' + esc(c.name) + '</b><small>' + esc(U.when(c.created_at)) + '</small><p dir="auto">' + esc(c.body) + '</p></div>' +
    (can ? '<button type="button" class="xdel" data-delc aria-label="' + esc(t('common.delete')) + '">' + U.icon('trash') + '</button>' : (KA.user ? '<button type="button" class="xdel" data-repc aria-label="' + esc(t('com.report')) + '">' + U.icon('flag') + '</button>' : '')) + '</div>';
}
function openThread(card, p) {
  var th = card.querySelector('.thread'), btn = card.querySelector('[data-cm]');
  if (!th.hidden) { th.hidden = true; btn.setAttribute('aria-expanded', 'false'); return; }
  th.hidden = false; btn.setAttribute('aria-expanded', 'true'); th.innerHTML = '<div class="skel" style="height:54px"></div>';
  function paint(rows) {
    th.innerHTML = (rows.length ? rows.map(function (c) { return cmtHtml(c, p); }).join('') : '<p class="muted" style="margin:0">' + esc(t('com.noComments')) + '</p>') +
      (KA.user ? '<form class="cmform" novalidate>' + U.avatar({ name: KA.user.name, avatar: KA.user.avatar }, 34) + '<input maxlength="500" placeholder="' + esc(t('com.writeComment')) + '" aria-label="' + esc(t('com.writeComment')) + '"><button class="btn sm" type="submit">' + esc(t('com.send')) + '</button></form>' :
        '<div class="gatebox"><span>' + esc(t('com.guestComment')) + '</span><button type="button" class="btn sm" data-needlogin="need.comment">' + esc(t('login.go')) + '</button></div>');
    fixAvatars(th);
  }
  function refresh() { return KAPI.comments(p.id).then(function (rows) { p.comments = rows.length; card.querySelector('[data-cc]').textContent = I18N.num(rows.length); paint(rows); }); }
  th._refresh = refresh; refresh().catch(function (e) { th.innerHTML = '<p class="muted">' + esc(U.friendly(e)) + '</p>'; });
}

/* ---------------- تفاعلات الفيد ---------------- */
function bind(root) {
  root.addEventListener('click', function (e) {
    var card = e.target.closest('.post'); if (!card) return; var p = find(+card.dataset.id); if (!p) return;
    var t_;
    if ((t_ = e.target.closest('[data-more]'))) { var bd = card.querySelector('.pbody'); var open = bd.classList.toggle('clamp'); t_.textContent = t(open ? 'com.readMore' : 'com.readLess'); return; }
    if ((t_ = e.target.closest('[data-like]'))) {
      if (!U.need('need.like')) return;
      var was = t_.getAttribute('aria-pressed') === 'true'; t_.setAttribute('aria-pressed', !was); t_.classList.add('pop'); setTimeout(function () { t_.classList.remove('pop'); }, 460);
      var lc = t_.querySelector('[data-lc]'); lc.textContent = I18N.num(Math.max(0, p.likes + (was ? -1 : 1)));
      KAPI.like(p.id).then(function (r) { p.liked = r.liked; p.likes = r.likes; lc.textContent = I18N.num(r.likes); t_.setAttribute('aria-pressed', r.liked); }).catch(function (x) { t_.setAttribute('aria-pressed', was); lc.textContent = I18N.num(p.likes); U.toast(U.friendly(x), { kind: 'err' }); });
      return;
    }
    if ((t_ = e.target.closest('[data-cm]'))) return openThread(card, p);
    if ((t_ = e.target.closest('[data-sharepost]'))) return KSO.share({ url: location.origin + location.pathname + '#community', title: p.title, text: t('com.shareText', { name: p.name, title: p.title }) });
    if ((t_ = e.target.closest('[data-menu]'))) return postMenu(t_, p, card);
    if ((t_ = e.target.closest('[data-delc]'))) { var cid = +t_.closest('.cmt').dataset.cid; U.confirm(t('com.delCommentQ'), { danger: true, ok: t('common.delete') }).then(function (y) { if (y) KAPI.commentDelete(cid).then(function () { card.querySelector('.thread')._refresh(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); }); return; }
    if ((t_ = e.target.closest('[data-repc]'))) { reportDialog('comment', +t_.closest('.cmt').dataset.cid); }
  });
  root.addEventListener('submit', function (e) {
    var f = e.target.closest('.cmform'); if (!f) return; e.preventDefault(); var card = f.closest('.post'), p = find(+card.dataset.id), inp = f.querySelector('input'), v = inp.value.trim();
    if (!v) return; if (!U.need('need.comment')) return; inp.disabled = true;
    KAPI.commentAdd(p.id, v).then(function () { inp.value = ''; return card.querySelector('.thread')._refresh(); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }).then(function () { inp.disabled = false; var n = card.querySelector('.cmform input'); n && n.focus(); });
  });
}
function postMenu(btn, p, card) {
  var old = document.querySelector('.menu.pm'); if (old) { old.remove(); return; }
  var mine = KA.user && p.user_id === KA.user.id, adm = KA.user && KA.user.admin, m = document.createElement('div'); m.className = 'menu pm'; m.setAttribute('role', 'menu');
  m.innerHTML = (mine ? '<button type="button" role="menuitem" data-a="edit">' + U.icon('edit') + esc(t('com.edit')) + '</button>' : '') + ((mine || adm) ? '<button type="button" role="menuitem" data-a="del">' + U.icon('trash') + esc(t('common.delete')) + '</button>' : '') + (!mine ? '<button type="button" role="menuitem" data-a="rep">' + U.icon('flag') + esc(t('com.report')) + '</button>' : '') + '<a role="menuitem" href="#u/' + esc(p.user_id) + '">' + U.icon('user') + esc(t('com.viewProfile')) + '</a>';
  btn.parentNode.appendChild(m);
  function close(ev) { if (ev && m.contains(ev.target)) return; m.remove(); document.removeEventListener('click', close, true); }
  setTimeout(function () { document.addEventListener('click', close, true); }, 0);
  m.addEventListener('click', function (e) {
    var a = e.target.closest('[data-a]'); if (!a) { m.remove(); return; } m.remove(); void card;
    if (a.dataset.a === 'edit') editPost(p);
    if (a.dataset.a === 'rep') reportDialog('post', p.id);
    if (a.dataset.a === 'del') U.confirm(t('com.delPostQ'), { danger: true, ok: t('common.delete') }).then(function (y) { if (y) KAPI.postDelete(p.id).then(function () { S.items = S.items.filter(function (x) { return x.id !== p.id; }); draw(); U.toast(t('com.deleted')); }).catch(function (x) { U.toast(U.friendly(x), { kind: 'err' }); }); });
  });
}

/* ---------------- الصفحة ---------------- */
function refreshBar() {
  var q = $('cq'); if (q) q.value = S.q;
  [].forEach.call(document.querySelectorAll('[data-sort]'), function (b) { b.setAttribute('aria-checked', b.dataset.sort === S.sort); });
  var f = $('cfilter'); if (f) { if (S.book) { var b = bookOf(S.book); f.hidden = false; f.querySelector('span').textContent = b ? b.title : S.book; } else f.hidden = true; }
}
function side() {
  KAPI.feedSide().then(function (r) {
    var el = $('cside'); if (!el) return; r = r || {}; var bs = r.books || [], rs = r.readers || [];
    el.innerHTML = '<section class="sidec"><h3>' + U.icon('sparkle') + esc(t('com.trending')) + '</h3>' + (bs.length ? '<ol class="toplist">' + bs.map(function (b, i) { return '<li><button type="button" data-book="' + esc(b.book_key || '') + '" data-q="' + esc(b.title) + '"><span class="rk">' + (i + 1) + '</span><span style="min-width:0"><b dir="auto">' + esc(b.title) + '</b><small>' + esc(tn('count.posts', b.posts)) + '</small></span></button></li>'; }).join('') + '</ol>' : '<p class="muted">' + esc(t('com.sideNone')) + '</p>') + '</section>' +
      '<section class="sidec"><h3>' + U.icon('users') + esc(t('com.topReaders')) + '</h3>' + (rs.length ? '<ol class="toplist">' + rs.map(function (u, i) { return '<li><a href="#u/' + esc(u.user_id) + '" data-uid="' + esc(u.user_id) + '"><span class="rk">' + (i + 1) + '</span><span><b dir="auto">' + esc(u.name) + '</b><small>' + esc(tn('count.posts', u.posts)) + '</small></span></a></li>'; }).join('') + '</ol>' : '<p class="muted">' + esc(t('com.sideNone')) + '</p>') + '</section>' +
      '<section class="sidec"><h3>' + U.icon('shield') + esc(t('com.rules')) + '</h3><p class="muted" style="font-size:.93rem">' + esc(t('com.rulesBody')) + '</p></section>';
  }).catch(function () { });
}
function pageCommunity(arg) {
  S = { sort: S.sort || 'new', q: '', book: /^[fkl]\d+$/.test(arg || '') ? arg : '', items: [], more: false, loading: false, token: S.token || 0 };
  var guest = !KA.user;
  KShop.view('<div class="wrap cm">' + KShop.demoBar() + '<header class="cmhead"><span class="seclabel">' + U.icon('comment') + esc(t('com.label')) + '</span><h1 style="font-size:clamp(1.7rem,1.2rem + 2vw,2.5rem)">' + esc(t('com.title')) + '</h1><p class="muted" style="max-width:44rem">' + esc(t('com.sub')) + '</p></header>' +
    '<div class="cmgrid"><div style="display:grid;gap:1rem;min-width:0">' +
    '<div class="composer"><div class="cmp-top">' + (guest ? U.avatar({}, 44) : U.avatar({ name: KA.user.name, avatar: KA.user.avatar }, 44)) + '<button type="button" class="cmp-fake" data-compose>' + esc(t(guest ? 'com.fakeGuest' : 'com.fake', { name: guest ? '' : (KA.user.name || '').split(' ')[0] })) + '</button></div>' + (guest ? '' : '<div class="row"><button type="button" class="btn sm" data-compose>' + U.icon('edit') + esc(t('com.write')) + '</button></div>') + '</div>' +
    '<div class="cmbar"><label class="search">' + U.icon('search') + '<input id="cq" type="search" placeholder="' + esc(t('com.searchPh')) + '" aria-label="' + esc(t('com.searchPh')) + '"></label><div class="seg mini" role="radiogroup" aria-label="' + esc(t('common.sort')) + '"><button type="button" role="radio" data-sort="new" aria-checked="true">' + esc(t('sort.new')) + '</button><button type="button" role="radio" data-sort="top" aria-checked="false">' + esc(t('com.top')) + '</button></div></div>' +
    '<div id="cfilter" class="row" hidden><span class="tag"></span><button type="button" class="btn g sm" data-clear>' + esc(t('com.clearFilter')) + '</button></div>' +
    '<div id="cfeed" style="display:grid;gap:1rem" aria-live="polite"></div><button type="button" class="btn g loadmore" id="cmore" hidden>' + esc(t('common.showMore')) + '</button></div>' +
    '<aside class="cmside" id="cside" style="display:grid;gap:1rem" aria-label="' + esc(t('com.sidebar')) + '"><div class="skel" style="height:200px"></div></aside></div></div>');
  var root = $('view');
  bind($('cfeed'));
  root.onclick = function (e) {
    var b;
    if (e.target.closest('[data-compose]')) return composer(S.book || null);
    if ((b = e.target.closest('[data-sort]'))) { S.sort = b.dataset.sort; refreshBar(); load(true); return; }
    if (e.target.closest('[data-clear]')) { S.book = ''; S.q = ''; refreshBar(); load(true); return; }
    if ((b = e.target.closest('[data-book]'))) { if (b.dataset.book) { S.book = b.dataset.book; S.q = ''; } else { S.q = b.dataset.q; S.book = ''; } refreshBar(); load(true); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (e.target.closest('#cmore')) load(false);
  };
  $('cq').addEventListener('input', U.debounce(function () { S.q = $('cq').value.trim(); load(true); }, 320));
  refreshBar(); load(true); side();
}
KR.add({ community: pageCommunity });
window.KCommunity = { compose: composer };
})();
