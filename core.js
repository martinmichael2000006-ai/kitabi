/* كتابي: أدوات مشتركة (KU): تنسيق، توست، مودال، تأكيد، أيقونات، أخطاء، بوابة تسجيل الدخول. */
(function () {
'use strict';
var $ = function (i) { return document.getElementById(i); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"'`]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function digits(s) { return String(s || '').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }).trim(); }
function money(n) { return I18N.num(Number(n || 0)) + ' ' + t('cur'); }
function img(u) { return /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+|https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_\/.,:%-]{1,400})$/.test(u || '') ? u : ''; }
function waLink(phone, text) { var p = digits(phone).replace(/[^0-9]/g, ''); if (p.charAt(0) === '0') p = '20' + p.slice(1); return 'https://wa.me/' + p + (text ? '?text=' + encodeURIComponent(text) : ''); }
function telLink(phone) { return 'tel:' + digits(phone).replace(/[^0-9+]/g, ''); }
function copy(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt).then(function () { return true; }, function () { return fallbackCopy(txt); });
  return Promise.resolve(fallbackCopy(txt));
}
function fallbackCopy(txt) { var a = document.createElement('textarea'); a.value = txt; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(a); a.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { } a.remove(); return ok; }
function debounce(fn, ms) { var h; return function () { var a = arguments, c = this; clearTimeout(h); h = setTimeout(function () { fn.apply(c, a); }, ms); }; }
function uid() { return window.KA && KA.user ? KA.user.id : null; }
function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?').charAt(0) + (p[1] ? p[1].charAt(0) : '')).toUpperCase(); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/* ---------- أيقونات ---------- */
var P = {
  heart: '<path d="M12 20.5S3.5 15.4 3.5 9.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.6c0 5.8-8.5 10.9-8.5 10.9z"/>',
  comment: '<path d="M4 5h16v11H10l-4 4v-4H4z"/>',
  share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.1M8.3 13.3l7.4 4.1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  cart: '<path d="M3 4h2.5l2.2 10.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 8H6.2"/><circle cx="9.5" cy="19" r="1.2"/><circle cx="17" cy="19" r="1.2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  bookmark: '<path d="M6 3h12v18l-6-4.5L6 21z"/>',
  star: '<path d="m12 3.5 2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.8l6-.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 4 5.7 4 9s-1.4 6.3-4 9c-2.6-2.7-4-5.7-4-9s1.4-6.3 4-9z"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pause: '<path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5"/>',
  lens: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  pen: '<path d="m15 4 5 5L9 20H4v-5z"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 2.9 8.2 7 10 4.1-1.8 7-5.5 7-10V6z"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-8"/>',
  box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 5.5a3.2 3.2 0 0 1 0 6M18 14.5c2.2.7 3.5 2.6 3.5 5.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.1"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'
};
function icon(n, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true" class="ic-svg' + (cls ? ' ' + cls : '') + '">' + (P[n] || '') + '</svg>'; }
function stars(n) { var s = ''; for (var i = 1; i <= 5; i++) s += '<span class="' + (i <= Math.round(n) ? 'on' : '') + '">★</span>'; return '<span class="starsv" role="img" aria-label="' + esc(n) + ' / 5">' + s + '</span>'; }

/* ---------- أفاتار ---------- */
var AVCOL = ['#1f4a4d', '#6e3640', '#a9792f', '#4a6a58', '#3f5670', '#7b5a8a', '#8a5a3c'];
function avatar(p, size) {
  p = p || {}; size = size || 40; var n = p.name || p.display_name || '', a = img(p.avatar);
  var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  var st = 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * .38) + 'px';
  if (a) return '<span class="av" style="' + st + '"><img src="' + a + '" alt="" loading="lazy"></span>';
  return '<span class="av" style="' + st + ';background:' + AVCOL[h % AVCOL.length] + ';color:#fff;border-color:transparent" aria-hidden="true">' + esc(n ? initials(n) : '') + (n ? '' : icon('user')) + '</span>';
}

/* ---------- توست ---------- */
var tt;
function toast(m, o) {
  var el = $('toast'); if (!el) return; o = o || {};
  el.innerHTML = '<span></span>' + (o.action ? '<button type="button" class="tbtn">' + esc(o.action.label) + '</button>' : '');
  el.firstChild.textContent = m; el.hidden = false; el.className = 'toast' + (o.kind ? ' ' + o.kind : '');
  if (o.action) el.querySelector('.tbtn').onclick = function () { el.hidden = true; o.action.fn(); };
  clearTimeout(tt); tt = setTimeout(function () { el.hidden = true; }, o.ms || 3600);
}

/* ---------- مودال ---------- */
var stack = [];
function lockScroll(on) { document.documentElement.classList.toggle('lock', on); }
function modal(o) {
  o = o || {}; var prev = document.activeElement;
  var d = document.createElement('div'); d.className = 'modal' + (o.cls ? ' ' + o.cls : ''); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
  var id = 'mt' + Date.now() + Math.floor(Math.random() * 99); if (o.title) d.setAttribute('aria-labelledby', id);
  d.innerHTML = '<div class="mbox' + (o.wide ? ' wide' : '') + '"><header class="mhead">' + (o.title ? '<h3 id="' + id + '"></h3>' : '<span></span>') + '<button type="button" class="btn g ic" data-mx aria-label="' + esc(t('common.close')) + '">' + icon('close') + '</button></header><div class="mbody"></div></div>';
  if (o.title) d.querySelector('h3').textContent = o.title;
  var body = d.querySelector('.mbody'); if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
  document.body.appendChild(d); lockScroll(true);
  var closed = false;
  function close(v) {
    if (closed) return; closed = true; d.classList.add('out');
    document.removeEventListener('keydown', key, true); stack = stack.filter(function (x) { return x !== api; });
    setTimeout(function () { d.remove(); if (!stack.length) lockScroll(false); }, 160);
    try { prev && prev.focus && prev.focus(); } catch (e) { }
    if (o.onClose) o.onClose(v);
  }
  function key(e) {
    if (stack[stack.length - 1] !== api) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { // محبس التركيز
      var f = [].filter.call(d.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'), function (x) { return x.offsetParent !== null; });
      if (!f.length) return; var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }
  var api = { el: d, body: body, close: close };
  stack.push(api); document.addEventListener('keydown', key, true);
  d.addEventListener('mousedown', function (e) { if (e.target === d && !o.sticky) close(); });
  d.querySelector('[data-mx]').onclick = function () { close(); };
  setTimeout(function () { var f = d.querySelector(o.focus || 'input,textarea,select,button:not([data-mx])') || d.querySelector('[data-mx]'); f && f.focus(); }, 30);
  return api;
}
function confirmBox(msg, o) {
  o = o || {};
  return new Promise(function (res) {
    var m = modal({ title: o.title || '', cls: 'small', sticky: false, body: '<p class="cmsg"></p><div class="row end"><button type="button" class="btn g" data-n></button><button type="button" class="btn' + (o.danger ? ' danger' : '') + '" data-y></button></div>', onClose: function () { res(false); } });
    m.body.querySelector('.cmsg').textContent = msg;
    m.body.querySelector('[data-n]').textContent = o.cancel || t('common.cancel'); m.body.querySelector('[data-y]').textContent = o.ok || t('common.ok');
    m.body.querySelector('[data-n]').onclick = function () { res(false); m.close(); };
    m.body.querySelector('[data-y]').onclick = function () { res(true); m.close(true); };
    m.body.querySelector('[data-y]').focus();
  });
}
function askBox(msg, o) {
  o = o || {};
  return new Promise(function (res) {
    var done = false, m = modal({ title: o.title || '', cls: 'small', body: '<label class="cmsg"></label><' + (o.multiline ? 'textarea rows="3"' : 'input') + ' class="ask" maxlength="' + (o.max || 300) + '" placeholder="' + esc(o.placeholder || '') + '">' + (o.multiline ? '</textarea>' : '') + '<div class="row end"><button type="button" class="btn g" data-n></button><button type="button" class="btn" data-y></button></div>', onClose: function () { if (!done) res(null); } });
    m.body.querySelector('.cmsg').textContent = msg;
    var inp = m.body.querySelector('.ask'); if (o.value) inp.value = o.value;
    m.body.querySelector('[data-n]').textContent = t('common.cancel'); m.body.querySelector('[data-y]').textContent = o.ok || t('common.ok');
    var go = function () { var v = inp.value.trim(); if (o.required && !v) { inp.focus(); return; } done = true; res(v); m.close(); };
    m.body.querySelector('[data-n]').onclick = function () { m.close(); };
    m.body.querySelector('[data-y]').onclick = go;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !o.multiline) { e.preventDefault(); go(); } });
  });
}

/* ---------- أخطاء مفهومة ---------- */
var CODES = ['unavailable', 'too_many', 'seller_phone', 'phone', 'whatsapp', 'name', 'seller_name', 'address', 'seller_address', 'gov', 'seller_gov', 'photo', 'price', 'title', 'empty_cart', 'login', 'forbidden', 'final', 'body', 'rating', 'banned', 'not_found', 'self_like', 'status', 'book', 'cond', 'perm', 'email', 'role', 'bio', 'limit'];
function friendly(e) {
  var m = (e && e.message) || '';
  if (CODES.indexOf(m) > -1) return t('err.' + m);
  if (/Failed to fetch|NetworkError|Load failed|abort/i.test(m)) return t('err.network');
  if (/JWT|expired/i.test(m)) return t('err.session');
  if (/does not exist|schema cache|PGRST20|42883|42P01/i.test(m)) return t('err.db');
  return t('err.generic', { m: m });
}

/* ---------- بوابة تسجيل الدخول (للزائر) ---------- */
function need(reasonKey) {
  if (window.KA && KA.user) return true;
  if (window.KU && KU.showLogin) KU.showLogin(reasonKey);
  return false;
}
function go(h) { if (location.hash === '#' + h) window.dispatchEvent(new Event('hashchange')); else location.hash = h; }

/* ---------- صور الأغلفة: بدائل لو الصورة وقعت (بدل onerror المضمّن) ---------- */
document.addEventListener('error', function (e) {
  var i = e.target; if (!i || i.tagName !== 'IMG') return;
  var a = i.dataset && i.dataset.alt;
  if (a) { var p = a.split('|'), n = p.shift(); if (p.length) i.dataset.alt = p.join('|'); else i.removeAttribute('data-alt'); i.src = n; return; }
  if (i.closest('.cover')) { i.closest('.cover').classList.add('nocover'); i.remove(); } else i.style.visibility = 'hidden';
}, true);

/* ---------- غلاف كتاب (صورة أو عنوان بديل) ---------- */
function coverBox(b, o) {
  o = o || {};
  return '<div class="cover' + (b.img ? '' : ' nocover') + '">' + (b.img ? '<img src="' + esc(b.img) + '"' + (b.alt ? ' data-alt="' + esc(b.alt) + '"' : '') + ' alt="" loading="' + (o.eager ? 'eager' : 'lazy') + '" decoding="async" referrerpolicy="no-referrer">' : '') + '<span class="ct">' + esc(b.title) + '<small>' + esc(b.author || '') + '</small></span></div>';
}

window.KU = { $: $, esc: esc, lsGet: lsGet, lsSet: lsSet, digits: digits, money: money, img: img, waLink: waLink, telLink: telLink, copy: copy, debounce: debounce, uid: uid, initials: initials, clamp: clamp,
  icon: icon, stars: stars, avatar: avatar, toast: toast, modal: modal, confirm: confirmBox, ask: askBox, friendly: friendly, need: need, go: go, coverBox: coverBox,
  when: function (x) { return I18N.ago(x); }, date: function (x, o) { return I18N.date(x, o); }, market: [], lockScroll: lockScroll };
window.KR = { routes: {}, add: function (n, f) { if (typeof n === 'object') { for (var k in n) KR.routes[k] = n[k]; } else KR.routes[n] = f; }, site: { settings: {} } };
window.$ = $;
})();
