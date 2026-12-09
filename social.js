/* كتابي: بيانات المستخدم (آخر صفحة/تظليل/إعدادات)، التقييمات، نافذة المشاركة، أزرار الرفوف، دليل الأشخاص. */
(function () {
'use strict';
var U = window.KU, CFG = window.KITABI_CONFIG || {}, LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY);
var esc = U.esc;
function uid() { return KA.user ? KA.user.id : null; }

/* ---------- بيانات المستخدم (محلي + مزامنة مع الحساب). الزائر بيحفظ محليًا بس ---------- */
var timers = {};
var UD = {
  _k: function (k) { return 'ud:' + (uid() || 'guest') + ':' + k; },
  get: function (k) {
    var loc = U.lsGet(UD._k(k), null);
    if (!LIVE || !uid()) return Promise.resolve(loc && loc.v);
    return KA.http('GET', '/rest/v1/kitabi_userdata?k=eq.' + encodeURIComponent(k) + '&select=v').then(function (r) {
      var rem = r && r[0] && r[0].v; if (rem && (!loc || rem.at > loc.at)) { U.lsSet(UD._k(k), rem); return rem.v; } return loc && loc.v;
    }).catch(function () { return loc && loc.v; });
  },
  set: function (k, v) {
    var w = { at: Date.now(), v: v }; U.lsSet(UD._k(k), w);
    if (!LIVE || !uid()) return; clearTimeout(timers[k]);
    timers[k] = setTimeout(function () { UD.flush(k); }, 1500);
  },
  flush: function (k) {
    if (!LIVE || !uid()) return; clearTimeout(timers[k]); var w = U.lsGet(UD._k(k), null); if (!w) return;
    KA.http('POST', '/rest/v1/kitabi_userdata', { user_id: uid(), k: k, v: w }, { Prefer: 'resolution=merge-duplicates,return=minimal' }).catch(function () { });
  }
};
window.addEventListener('pagehide', function () { Object.keys(timers).forEach(function (k) { UD.flush(k); }); });

/* ---------- التقييمات ---------- */
function localRev() { return U.lsGet('krev', []); }
var R = {
  list: function (key) {
    if (!LIVE) return Promise.resolve(localRev().filter(function (r) { return r.book_key === key; }).sort(function (a, b) { return b.id - a.id; }));
    return KA.http('GET', '/rest/v1/kitabi_reviews?book_key=eq.' + encodeURIComponent(key) + '&select=id,created_at,user_id,user_name,rating,body&order=id.desc&limit=60');
  },
  add: function (key, rating, body) {
    if (!LIVE) {
      var all = localRev().filter(function (r) { return !(r.book_key === key && r.user_id === uid()); });
      all.push({ id: Date.now(), book_key: key, user_id: uid(), user_name: KA.user.name, rating: rating, body: body || null, created_at: new Date().toISOString() }); U.lsSet('krev', all); return Promise.resolve();
    }
    return KA.rpc('kitabi_add_review', { p_book: key, p_rating: rating, p_body: body || null });
  },
  del: function (id) {
    if (!LIVE) { U.lsSet('krev', localRev().filter(function (r) { return r.id !== id; })); return Promise.resolve(); }
    return KA.rpc('kitabi_delete_review', { p_id: id });
  }
};
function starPicker(name, val) {
  val = +val || 0;
  var s = ''; for (var i = 1; i <= 5; i++) s += '<button type="button" class="sp' + (i <= val ? ' on' : '') + '" data-v="' + i + '" aria-label="' + esc(t('rev.starsN', { n: i })) + '">★</button>';
  return '<div class="starpick" data-name="' + esc(name) + '" data-val="' + (val || 0) + '" role="group" aria-label="' + esc(t('rev.rating')) + '">' + s + '</div>';
}
document.addEventListener('click', function (e) {
  var b = e.target.closest('.starpick .sp'); if (!b) return;
  var p = b.parentNode, v = +b.dataset.v; p.dataset.val = v;
  [].forEach.call(p.children, function (x) { x.classList.toggle('on', +x.dataset.v <= v); });
});

function reviews(el, key) {
  if (!el) return;
  var guest = !KA.user;
  el.innerHTML = '<section class="rv" aria-label="' + esc(t('rev.title')) + '"><h3>' + esc(t('rev.title')) + '</h3><div class="rv-sum">…</div>' +
    (guest ? '<div class="gatebox"><span>' + esc(t('rev.guest')) + '</span><button type="button" class="btn sm" data-needlogin="rev.guestReason">' + esc(t('login.go')) + '</button></div>' :
    '<form class="rv-form" novalidate><p class="muted" style="margin:0">' + esc(t('rev.prompt')) + '</p>' + starPicker('r', 0) +
    '<textarea maxlength="1000" placeholder="' + esc(t('rev.ph')) + '" aria-label="' + esc(t('rev.ph')) + '"></textarea><p class="fe" hidden></p><button class="btn sm" type="submit">' + esc(t('rev.publish')) + '</button></form>') +
    '<ul class="rv-list"></ul></section>';
  var form = el.querySelector('form'), err = form && form.querySelector('.fe'), mine = null;
  function draw() {
    R.list(key).then(function (rows) {
      var n = rows.length, avg = n ? rows.reduce(function (a, r) { return a + r.rating; }, 0) / n : 0;
      el.querySelector('.rv-sum').innerHTML = n ? U.stars(avg) + ' <b>' + I18N.num(avg, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '</b> <span class="muted">(' + esc(tn('count.reviews', n)) + ')</span>' : '<span class="muted">' + esc(t('rev.none')) + '</span>';
      mine = rows.filter(function (r) { return r.user_id === uid(); })[0];
      if (form && mine) { var sp = form.querySelector('.starpick'); sp.dataset.val = mine.rating; [].forEach.call(sp.children, function (x) { x.classList.toggle('on', +x.dataset.v <= mine.rating); }); if (!form.querySelector('textarea').value) form.querySelector('textarea').value = mine.body || ''; form.querySelector('button[type=submit]').textContent = t('rev.update'); }
      el.querySelector('.rv-list').innerHTML = rows.map(function (r) {
        var can = r.user_id === uid() || (KA.user && KA.user.admin);
        return '<li><div class="rv-h"><b>' + esc(r.user_name) + '</b>' + U.stars(r.rating) + '<span class="muted">' + esc(U.when(r.created_at)) + '</span>' + (can ? '<button type="button" class="note linkbtn" data-rvdel="' + esc(r.id) + '">' + esc(t('common.delete')) + '</button>' : '') + '</div>' + (r.body ? '<p class="pre">' + esc(r.body) + '</p>' : '') + '</li>';
      }).join('');
    }).catch(function (e) { el.querySelector('.rv-sum').innerHTML = '<span class="muted">' + esc(U.friendly(e)) + '</span>'; });
  }
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault(); err.hidden = true;
    var v = +form.querySelector('.starpick').dataset.val; if (!v) { err.textContent = t('rev.pickStars'); err.hidden = false; return; }
    var btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    R.add(key, v, form.querySelector('textarea').value.trim()).then(function () { U.toast(t('rev.published')); draw(); }).catch(function (x) { err.textContent = U.friendly(x); err.hidden = false; }).then(function () { btn.disabled = false; });
  });
  el.addEventListener('click', function (e) {
    var d = e.target.closest('[data-rvdel]'); if (!d) return;
    U.confirm(t('rev.delConfirm'), { danger: true, ok: t('common.delete') }).then(function (y) { if (!y) return; R.del(+d.dataset.rvdel).then(function () { if (mine && mine.id === +d.dataset.rvdel && form) { form.querySelector('textarea').value = ''; } draw(); }).catch(function (x) { U.toast(U.friendly(x)); }); });
  });
  draw();
}

/* نافذة التقييم بعد ما يخلّص القراءة */
function rateModal(key, title) {
  if (!KA.user) return;
  var m = U.modal({ title: t('rev.finished', { title: title }), body: '<p class="muted">' + esc(t('rev.finishedD')) + '</p>' + starPicker('r', 0) + '<textarea maxlength="1000" placeholder="' + esc(t('rev.ph')) + '"></textarea><p class="fe" hidden></p><div class="row"><button type="button" class="btn" data-ok>' + esc(t('rev.publishShort')) + '</button><button type="button" class="btn g" data-no>' + esc(t('rev.notNow')) + '</button></div>' });
  m.body.querySelector('[data-no]').onclick = function () { m.close(); };
  m.body.querySelector('[data-ok]').onclick = function () {
    var v = +m.body.querySelector('.starpick').dataset.val, er = m.body.querySelector('.fe'); if (!v) { er.textContent = t('rev.pickStars'); er.hidden = false; return; }
    R.add(key, v, m.body.querySelector('textarea').value.trim()).then(function () { U.toast(t('rev.thanks')); m.close(); var box = document.querySelector('#read-root .rv-host'); if (box) reviews(box, key); }).catch(function (x) { er.textContent = U.friendly(x); er.hidden = false; });
  };
}

/* ---------- المشاركة ---------- */
function linkFor(key) {
  var c = key.charAt(0), n = key.slice(1), base = location.origin + location.pathname;
  return base + '#' + (c === 'f' ? 'book/' : c === 'k' ? 'request/' : 'item/') + n;
}
var SHARE = {
  wa: { n: 'WhatsApp', c: '#25D366', i: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.5 15.2L2 22l4.9-1.4A10 10 0 1 0 12 2zm0 1.8a8.2 8.2 0 1 1-4.2 15.2l-.3-.2-2.9.8.8-2.8-.2-.3A8.2 8.2 0 0 1 12 3.8zM9 7.9c-.2 0-.5.1-.7.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 2.4 1 2.9.8 3.4.7.5-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4l-.5-.3-1.7-.8c-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.9-.4-2-1-2.9-2.4-.1-.2 0-.3.1-.5l.4-.5.2-.4c.1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.4-.5-.6-.5z"/></svg>', h: function (s) { return 'https://wa.me/?text=' + encodeURIComponent(s.text + ' ' + s.url); } },
  fb: { n: 'Facebook', c: '#1877F2', i: '<svg viewBox="0 0 24 24"><path d="M13.5 21v-8h2.7l.4-3.2h-3.1V7.8c0-.9.3-1.5 1.6-1.5h1.7V3.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.2v2.3H7.7V13h2.7v8z"/></svg>', h: function (s) { return 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(s.url); } },
  tg: { n: 'Telegram', c: '#229ED9', i: '<svg viewBox="0 0 24 24"><path d="M21.5 3.5 2.7 10.8c-1 .4-1 1.1-.2 1.3l4.8 1.5 1.8 5.7c.2.6.4.8.9.8s.7-.2 1-.5l2.3-2.3 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.600c.3-1.200-.5-1.800-1.300-1.400zM8.500 13l9.300-5.900c.4-.3.8-.1.5.2l-7.600 6.900-.3 3.100z"/></svg>', h: function (s) { return 'https://t.me/share/url?url=' + encodeURIComponent(s.url) + '&text=' + encodeURIComponent(s.text); } },
  x: { n: 'X', c: '#111', i: '<svg viewBox="0 0 24 24"><path d="M17.8 3h3l-6.5 7.5L22 21h-6l-4.7-6.1L5.9 21h-3l7-8L2 3h6.1l4.300 5.600zm-1 16.200h1.700L7.300 4.700H5.500z"/></svg>', h: function (s) { return 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(s.text) + '&url=' + encodeURIComponent(s.url); } },
  ig: { n: 'Instagram', c: 'linear-gradient(45deg,#f9a03f,#e1306c 55%,#833ab4)', stroke: 1, i: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".6"/></svg>', copy: 1, h: function () { return 'https://www.instagram.com/'; } },
  mail: { n: 'Email', c: '#6b7280', stroke: 1, i: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>', h: function (s) { return 'mailto:?subject=' + encodeURIComponent(s.title) + '&body=' + encodeURIComponent(s.text + '\n' + s.url); }, same: 1 },
  sms: { n: 'SMS', c: '#34a853', stroke: 1, i: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H10l-4 4v-4H4z"/></svg>', h: function (s) { return 'sms:?&body=' + encodeURIComponent(s.text + ' ' + s.url); }, same: 1 }
};
function share(o) {
  o = o || {}; var title = o.title || 'كتابي', s = { url: o.url || location.href, title: title, text: o.text || t('share.text', { title: title }) };
  var keys = ['wa', 'fb', 'tg', 'x', 'ig', 'mail', 'sms'];
  var html = '<div class="sharepre"><b>' + esc(s.title) + '</b>' + esc(s.text) + '</div><div class="sharegrid">' +
    keys.map(function (k) { var d = SHARE[k]; return '<button type="button" class="sbtn" data-s="' + k + '"><i class="' + (d.stroke ? 'stroke' : '') + '" style="background:' + d.c + '">' + d.i + '</i>' + esc(d.n) + '</button>'; }).join('') +
    '<button type="button" class="sbtn" data-s="copy"><i class="stroke" style="background:var(--pri)">' + U.icon('link') + '</i>' + esc(t('share.copy')) + '</button>' +
    (navigator.share ? '<button type="button" class="sbtn" data-s="native"><i class="stroke" style="background:var(--acc)">' + U.icon('more') + '</i>' + esc(t('share.more')) + '</button>' : '') +
    '</div><div class="sharelink"><input readonly value="' + esc(s.url) + '" aria-label="' + esc(t('share.link')) + '"><button type="button" class="btn sm" data-s="copy">' + esc(t('share.copy')) + '</button></div>';
  var m = U.modal({ title: t('share.title'), body: html });
  var inp = m.body.querySelector('input'); inp.addEventListener('focus', function () { inp.select(); });
  m.body.addEventListener('click', function (e) {
    var b = e.target.closest('[data-s]'); if (!b) return; var k = b.dataset.s;
    if (k === 'copy') { U.copy(s.url).then(function () { U.toast(t('share.copied')); }); return; }
    if (k === 'native') { navigator.share({ title: s.title, text: s.text, url: s.url }).then(function () { m.close(); }).catch(function () { }); return; }
    var d = SHARE[k]; if (d.copy) U.copy(s.url).then(function () { U.toast(t('share.igCopied'), { ms: 5000 }); });
    var href = d.h(s); if (d.same) location.href = href; else window.open(href, '_blank', 'noopener,noreferrer');
  });
  return m;
}
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-share]'); if (!b) return;
  var key = b.dataset.share, h = document.querySelector('#view h1'); share({ url: linkFor(key), title: b.dataset.title || (h ? h.textContent : '') || 'كتابي' });
});

/* ---------- دليل الأشخاص (اسم + صورة) بكاش ---------- */
var people = { map: {}, pending: {} };
people.fetch = function (ids) {
  var need = ids.filter(function (i) { return i && !people.map[i] && !people.pending[i]; });
  need = need.filter(function (v, k) { return need.indexOf(v) === k; });
  if (!need.length) return Promise.resolve(people.map);
  need.forEach(function (i) { people.pending[i] = 1; });
  return KAPI.avatars(need).then(function (r) { need.forEach(function (i) { people.map[i] = r[i] || { name: '', avatar: null, public: false }; delete people.pending[i]; }); return people.map; }).catch(function () { need.forEach(function (i) { delete people.pending[i]; }); return people.map; });
};
people.get = function (id) { return people.map[id] || {}; };
people.put = function (id, o) { people.map[id] = o; };

/* ---------- أزرار الرفوف (مفضّل / قريته / عايز أقراه) ---------- */
var SH = { data: {}, loaded: false, subs: [] };
var SHELVES = [['fav', 'heart', 'shelf.fav'], ['read', 'check', 'shelf.read'], ['want', 'bookmark', 'shelf.want']];
SH.load = function () {
  if (!KA.user) { SH.data = {}; SH.loaded = true; SH.subs.forEach(function (f) { f(); }); return Promise.resolve(); }
  return KAPI.myShelves().then(function (d) { SH.data = d || {}; SH.loaded = true; SH.subs.forEach(function (f) { f(); }); }).catch(function () { });
};
SH.has = function (key, shelf) { return (SH.data[shelf] || []).indexOf(key) > -1; };
SH.onChange = function (f) { SH.subs.push(f); };
SH.toggle = function (key, shelf) {
  if (!U.need('need.shelf')) return Promise.resolve();
  var on = !SH.has(key, shelf), snap = JSON.stringify(SH.data);
  function rm(k) { SH.data[k] = (SH.data[k] || []).filter(function (x) { return x !== key; }); }
  SH.data[shelf] = SH.data[shelf] || [];
  if (on) { SH.data[shelf].unshift(key); if (shelf === 'read') { rm('want'); rm('reading'); } if (shelf === 'reading') rm('want'); } else rm(shelf);
  SH.subs.forEach(function (f) { f(); });
  return KAPI.shelfSet(key, shelf, on).then(function () { U.toast(t(on ? 'shelf.added' : 'shelf.removed', { shelf: t('shelf.' + shelf) })); }).catch(function (e) { SH.data = JSON.parse(snap); SH.subs.forEach(function (f) { f(); }); U.toast(U.friendly(e), { kind: 'err' }); });
};
SH.bar = function (key) {
  return '<div class="shelfbtns" role="group" aria-label="' + esc(t('shelf.myShelves')) + '">' + SHELVES.map(function (s) {
    return '<button type="button" class="shbtn ' + s[0] + '" data-shelf="' + s[0] + '" data-key="' + esc(key) + '" aria-pressed="' + SH.has(key, s[0]) + '">' + U.icon(s[1], s[1] === 'heart' ? 'heart' : '') + esc(t(s[2])) + '</button>';
  }).join('') + '</div>';
};
document.addEventListener('click', function (e) { var b = e.target.closest('[data-shelf]'); if (!b) return; e.preventDefault(); SH.toggle(b.dataset.key, b.dataset.shelf); });
SH.onChange(function () { [].forEach.call(document.querySelectorAll('[data-shelf]'), function (b) { b.setAttribute('aria-pressed', SH.has(b.dataset.key, b.dataset.shelf)); }); });
document.addEventListener('click', function (e) { var g = e.target.closest('[data-needlogin]'); if (g) U.need(g.dataset.needlogin); });

window.KSO = { reviews: reviews, rateModal: rateModal, share: share, linkFor: linkFor, UD: UD, people: people, SH: SH, starPicker: starPicker };
})();
