/* كتابي: البروفايل (صورة + معلومات شخصية + رفوف: المفضلة / قريتها / عايز أقراها / بقرا دلوقتي) + بروفايل القرّاء التانيين. */
(function () {
'use strict';
var U = window.KU, esc = U.esc, $ = U.$;
var SHELF_DEF = [['fav', 'heart', 'shelf.fav'], ['reading', 'book', 'shelf.reading'], ['read', 'check', 'shelf.read'], ['want', 'bookmark', 'shelf.want']];

function view(html) { return KShop.view(html); }
function resizeAvatar(file) {
  return new Promise(function (res, rej) {
    var im = new Image(), u = URL.createObjectURL(file);
    im.onload = function () {
      var s = Math.min(im.width, im.height), c = document.createElement('canvas'), n = 192; c.width = c.height = n;
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, n, n); URL.revokeObjectURL(u);
      var q = 0.82, out = c.toDataURL('image/jpeg', q); while (out.length > 45000 && q > 0.4) { q -= 0.08; out = c.toDataURL('image/jpeg', q); } res(out);
    };
    im.onerror = function () { URL.revokeObjectURL(u); rej(new Error(t('form.e.image'))); };
    im.src = u;
  });
}
function bookTile(key) {
  var b = KBK.byKey(key);
  if (!b) return '<span class="pbook" aria-hidden="true" style="opacity:.35"><div class="cover nocover"><span class="ct">?</span></div></span>';
  return '<a class="pbook" href="' + esc(b.link) + '" title="' + esc(b.title) + '">' + U.coverBox(b) + '<span class="t" dir="auto">' + esc(b.title) + '</span></a>';
}
function shelfRow(def, keys, self) {
  var list = (keys || []).filter(function (k) { return /^[fkl]\d+$/.test(k); });
  return '<section class="shelfrow" aria-label="' + esc(t(def[2])) + '"><h2>' + U.icon(def[1]) + esc(t(def[2])) + '<small>' + esc(I18N.num(list.length)) + '</small></h2><div class="plank">' +
    (list.length ? list.map(bookTile).join('') : '<p class="empty">' + esc(t(self ? 'profile.emptyShelfSelf' : 'profile.emptyShelf')) + '</p>') + '</div></section>';
}
function joinedText(iso) { try { return t('profile.since', { d: new Date(iso).toLocaleDateString(I18N.locale, { year: 'numeric', month: 'long' }) }); } catch (e) { return ''; } }

function render(p, self) {
  var shelves = p.shelves || {}, readN = (shelves.read || []).length, goal = +p.goal || 0, pct = goal ? Math.min(100, Math.round(readN / goal * 100)) : 0;
  var yr = new Date().getFullYear();
  view('<div class="wrap pro">' + KShop.demoBar() + '<header class="prohead"><div class="proav">' + U.avatar({ name: p.name, avatar: p.avatar }, 104) + (self ? '<button type="button" class="editav" data-editav aria-label="' + esc(t('profile.changePhoto')) + '">' + U.icon('camera') + '</button>' : '') + '</div>' +
    '<div><h1 dir="auto">' + esc(p.name) + '</h1><div class="prometa">' + (p.city ? '<span>📍 ' + esc(p.city) + '</span>' : '') + (p.since ? '<span>' + esc(joinedText(p.since)) + '</span>' : '') + (self ? '<span class="tag ' + (p.public ? 'ok' : 'warn') + '">' + esc(t(p.public ? 'profile.public' : 'profile.private')) + '</span>' : '') + '</div>' +
    (p.bio ? '<p dir="auto" style="margin-block-start:.5rem">' + esc(p.bio) + '</p>' : self ? '<p class="muted">' + esc(t('profile.noBio')) + '</p>' : '') + (p.quote ? '<p class="proquote" dir="auto">“' + esc(p.quote) + '”</p>' : '') + '</div>' +
    '<div class="row" style="justify-content:center;flex-direction:column;align-items:stretch"><div class="prostats"><div><b>' + I18N.num(readN) + '</b><span>' + esc(t('shelf.read')) + '</span></div><div><b>' + I18N.num(p.posts || 0) + '</b><span>' + esc(t('profile.posts')) + '</span></div><div><b>' + I18N.num(p.reviews || 0) + '</b><span>' + esc(t('profile.reviews')) + '</span></div></div>' +
    (self ? '<button type="button" class="btn sm" data-edit style="margin-block-start:.6rem">' + U.icon('edit') + esc(t('profile.edit')) + '</button>' : '<button type="button" class="btn g sm" data-shareprofile style="margin-block-start:.6rem">' + U.icon('share') + esc(t('common.share')) + '</button>') + '</div></header>' +
    (goal ? '<div class="goal"><div class="row" style="justify-content:space-between"><b>' + esc(t('profile.goalTitle', { y: yr })) + '</b><span class="muted">' + esc(t('profile.goalOf', { n: readN, g: goal })) + '</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div></div>' : (self ? '<div class="goal"><div class="row" style="justify-content:space-between"><span>' + esc(t('profile.goalNone')) + '</span><button type="button" class="btn g sm" data-edit>' + esc(t('profile.goalSet')) + '</button></div></div>' : '')) +
    '<div class="shelves">' + SHELF_DEF.map(function (d) { return shelfRow(d, shelves[d[0]], self); }).join('') + '</div>' +
    (self ? '<div class="row"><a class="btn g sm" href="#orders">' + esc(t('menu.orders')) + '</a><a class="btn g sm" href="#community">' + esc(t('nav.community')) + '</a><button type="button" class="btn g sm" data-shareprofile>' + U.icon('share') + esc(t('profile.shareMine')) + '</button></div>' : '<div class="row"><a class="btn g sm" href="#community">' + esc(t('profile.seePosts')) + '</a></div>') + '</div>');
  var root = $('view');
  root.onclick = function (e) {
    if (e.target.closest('[data-edit]')) return editor(p);
    if (e.target.closest('[data-editav]')) return avatarPicker(p);
    if (e.target.closest('[data-shareprofile]')) KSO.share({ url: location.origin + location.pathname + '#u/' + p.id, title: p.name, text: t('profile.shareText', { name: p.name }) });
  };
}

function avatarPicker(p) {
  var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = function () { var f = inp.files[0]; if (!f) return; resizeAvatar(f).then(function (a) { return save(p, { avatar: a }); }).catch(function (e) { U.toast(U.friendly(e), { kind: 'err' }); }); };
  inp.click();
}
function save(p, patch) {
  var d = { name: p.name, bio: p.bio, city: p.city, quote: p.quote, avatar: p.avatar, goal: p.goal, public: p.public };
  for (var k in patch) d[k] = patch[k];
  return KAPI.profileSave(d).then(function () { KSO.people.put(KA.user.id, { name: d.name, avatar: d.avatar, public: d.public }); KA.user.name = d.name; KA.user.avatar = d.avatar; if (window.KApp) KApp.renderAcct(); U.toast(t('profile.saved')); pageProfile(); }).catch(function (e) { U.toast(U.friendly(e), { kind: 'err' }); throw e; });
}
function editor(p) {
  var m = U.modal({ title: t('profile.edit'), wide: true, body: '<form class="formgrid" novalidate><div class="avedit">' + U.avatar({ name: p.name, avatar: p.avatar }, 64) + '<div class="row"><button type="button" class="btn g sm" data-pick>' + esc(t('profile.changePhoto')) + '</button>' + (p.avatar ? '<button type="button" class="btn g sm danger-o" data-rmav>' + esc(t('profile.removePhoto')) + '</button>' : '') + '</div></div>' +
    '<div class="form" style="max-width:none"><label>' + esc(t('profile.name')) + '<input name="name" maxlength="40" required value="' + esc(p.name) + '"></label>' +
    '<label>' + esc(t('profile.bio')) + '<textarea name="bio" maxlength="300" placeholder="' + esc(t('profile.bioPh')) + '">' + esc(p.bio || '') + '</textarea></label>' +
    '<div class="formgrid two"><label>' + esc(t('profile.city')) + '<input name="city" maxlength="60" value="' + esc(p.city || '') + '"></label><label>' + esc(t('profile.goal', { y: new Date().getFullYear() })) + '<input name="goal" inputmode="numeric" maxlength="4" value="' + esc(p.goal || '') + '"></label></div>' +
    '<label>' + esc(t('profile.quote')) + '<input name="quote" maxlength="160" value="' + esc(p.quote || '') + '"></label>' +
    '<label class="chk"><input type="checkbox" name="public"' + (p.public !== false ? ' checked' : '') + '> <span>' + esc(t('profile.publicLbl')) + '</span></label></div><p class="fe" hidden></p><div class="row end"><button type="button" class="btn g" data-cancel>' + esc(t('common.cancel')) + '</button><button type="submit" class="btn">' + esc(t('common.save')) + '</button></div></form>' });
  var f = m.body.querySelector('form'), er = f.querySelector('.fe'), avatar = p.avatar;
  m.body.querySelector('[data-cancel]').onclick = function () { m.close(); };
  m.body.querySelector('[data-pick]').onclick = function () { var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.onchange = function () { if (inp.files[0]) resizeAvatar(inp.files[0]).then(function (a) { avatar = a; m.body.querySelector('.avedit .av').outerHTML = U.avatar({ name: f.name.value, avatar: a }, 64); }).catch(function (e) { er.textContent = U.friendly(e); er.hidden = false; }); }; inp.click(); };
  var rm = m.body.querySelector('[data-rmav]'); if (rm) rm.onclick = function () { avatar = null; m.body.querySelector('.avedit .av').outerHTML = U.avatar({ name: f.name.value, avatar: null }, 64); };
  f.addEventListener('submit', function (e) {
    e.preventDefault(); er.hidden = true; var name = f.name.value.trim(), goal = U.digits(f.goal.value);
    if (!name) { er.textContent = t('err.name'); er.hidden = false; return; }
    if (goal && (!/^\d{1,4}$/.test(goal) || +goal > 1000)) { er.textContent = t('profile.e.goal'); er.hidden = false; return; }
    save(p, { name: name, bio: f.bio.value.trim() || null, city: f.city.value.trim() || null, quote: f.quote.value.trim() || null, goal: goal ? +goal : null, public: f.public.checked, avatar: avatar }).then(function () { m.close(); }).catch(function () { });
  });
}

function setupView(p) {
  view('<div class="wrap pro"><div class="gate"><span class="gic">' + U.icon('user') + '</span><h2>' + esc(t('profile.setupTitle')) + '</h2><p class="muted">' + esc(t('profile.setupBody')) + '</p><button type="button" class="btn" id="psetup">' + esc(t('profile.setupGo')) + '</button></div></div>');
  $('psetup').onclick = function () { editor({ name: (KA.user && KA.user.name) || '', bio: null, city: null, quote: null, avatar: null, goal: null, public: true }); };
}
function pageProfile() {
  if (!KA.user) { view(KShop.gate('need.profile', 'user')); return; }
  view('<div class="wrap pro"><div class="skel" style="height:180px"></div><div class="skel" style="height:160px"></div></div>');
  KAPI.profileGet(KA.user.id).then(function (p) {
    if (!p || !p.exists) { var sh = {}; return KAPI.myShelves().then(function (s) { sh = s || {}; setupView({}); }); }
    render(p, true);
  }).catch(function (e) { view('<div class="wrap pro"><p class="empty">' + esc(U.friendly(e)) + '</p></div>'); });
}
function pageUser(id) {
  if (KA.user && id === KA.user.id) { location.replace('#profile'); return; }
  view('<div class="wrap pro"><div class="skel" style="height:180px"></div><div class="skel" style="height:160px"></div></div>');
  KAPI.profileGet(id).then(function (p) {
    if (!p || !p.exists) { view('<div class="wrap pro"><p class="empty">' + esc(t('profile.notFound')) + '</p><a class="btn" href="#community">' + esc(t('nav.community')) + '</a></div>'); return; }
    if (p.private) { view('<div class="wrap pro"><div class="gate"><span class="gic">' + U.icon('lock') + '</span>' + U.avatar({ name: p.name, avatar: p.avatar }, 72) + '<h2 dir="auto">' + esc(p.name) + '</h2><p class="muted">' + esc(t('profile.isPrivate')) + '</p><a class="btn g" href="#community">' + esc(t('nav.community')) + '</a></div></div>'); return; }
    p.id = id; render(p, false); KSO.people.put(id, { name: p.name, avatar: p.avatar, public: true });
  }).catch(function (e) { view('<div class="wrap pro"><p class="empty">' + esc(U.friendly(e)) + '</p></div>'); });
}
KR.add({ profile: pageProfile, u: pageUser });
window.KProfile = { resizeAvatar: resizeAvatar };
})();
