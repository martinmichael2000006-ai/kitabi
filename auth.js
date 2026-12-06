/* كتابي: الحسابات (إيميل + جوجل) + الأدمن. بيشتغل على Supabase Auth، وفي وضع التجربة بيشتغل محلي. */
(function () {
'use strict';
var CFG = window.KITABI_CONFIG || {}, LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY), BASE = (CFG.SUPABASE_URL || '').replace(/\/+$/, '');
var subs = [];
function jget(s, k) { try { return JSON.parse(s.getItem(k) || 'null'); } catch (e) { return null; } }
function sess() { return jget(sessionStorage, 'kat') || jget(localStorage, 'kat'); }
function put(a) { try { sessionStorage.removeItem('kat'); localStorage.removeItem('kat'); (a.remember ? localStorage : sessionStorage).setItem('kat', JSON.stringify(a)); } catch (e) { } }
function drop() { try { sessionStorage.removeItem('kat'); localStorage.removeItem('kat'); } catch (e) { } }

function raw(method, path, body, headers) {
  var h = { apikey: CFG.SUPABASE_KEY, 'Content-Type': 'application/json' };
  for (var k in (headers || {})) h[k] = headers[k];
  return fetch(BASE + path, { method: method, headers: h, body: body == null ? undefined : JSON.stringify(body) }).then(function (r) {
    return r.text().then(function (t) {
      var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
      if (!r.ok) { var e = new Error((j && (j.message || j.msg || j.error_description || j.error)) || ('HTTP ' + r.status)); e.status = r.status; e.code = j && (j.code || j.error_code); throw e; }
      return j;
    });
  });
}
function nameOf(u) { var m = (u && u.user_metadata) || {}; return (m.full_name || m.name || (u && u.email ? u.email.split('@')[0] : '') || 'قارئ').slice(0, 40); }

var KA = { live: LIVE, user: null };
KA.onChange = function (fn) { subs.push(fn); };
function emit() { subs.forEach(function (f) { try { f(KA.user); } catch (e) { console.error(e); } }); }

/* توكن صالح (بيجدّد لوحده) */
function token() {
  var a = sess(); if (!a) return Promise.resolve(null);
  if (a.exp - 30000 > Date.now()) return Promise.resolve(a.t);
  if (!a.r) { drop(); return Promise.resolve(null); }
  return raw('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: a.r }).then(function (j) {
    var n = { t: j.access_token, r: j.refresh_token, exp: Date.now() + j.expires_in * 1000, remember: a.remember, user: a.user }; put(n); return n.t;
  }).catch(function (e) { if (e.status === 400 || e.status === 401) { drop(); KA.user = null; emit(); } return null; });
}
/* طلب HTTP: بيبعت توكن المستخدم لو موجود */
KA.http = function (method, path, body, headers) {
  return token().then(function (t) { var h = {}; for (var k in (headers || {})) h[k] = headers[k]; if (t) h.Authorization = 'Bearer ' + t; return raw(method, path, body, h); });
};
KA.token = token; /* توكن صالح (بيجدّد لوحده)، بيستخدمه realtime.js */
KA.rpc = function (name, args) { return KA.http('POST', '/rest/v1/rpc/' + name, args || {}); };

function finish(a, remember) {
  a.remember = !!remember; put(a); KA.setGuest(false);
  KA.user = { id: a.user.id, email: a.user.email, name: a.user.name, admin: false };
  return KA.refreshMe().then(function () { emit(); return KA.user; });
}
KA.refreshMe = function () {
  if (!KA.user) return Promise.resolve();
  if (!LIVE) return Promise.resolve();
  return KA.rpc('kitabi_me').then(function (m) {
    KA.user.admin = !!(m && m.is_admin); KA.user.role = m && m.role || null; KA.user.perms = (m && m.perms) || []; KA.user.banned = !!(m && m.banned);
  }).catch(function () { KA.user.admin = false; KA.user.perms = []; });
};
KA.can = function (p) { return !!(KA.user && KA.user.admin && (KA.user.role === 'owner' || (KA.user.perms || []).indexOf(p) > -1)); };
function pack(j) {
  var u = j.user || {};
  return { t: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, user: { id: u.id, email: u.email, name: nameOf(u) } };
}
function nice(e) {
  var m = (e && e.message) || '';
  if (/invalid login|invalid_credentials|Invalid login/i.test(m)) return t('auth.err.invalid');
  if (/already registered|already been registered|user_already_exists/i.test(m)) return t('auth.err.exists');
  if (/password.*(short|least|weak)|weak_password/i.test(m)) return t('auth.err.weak');
  if (/email.*(invalid|valid)|validate/i.test(m)) return t('auth.err.email');
  if (/not confirmed|email_not_confirmed/i.test(m)) return t('auth.err.confirm');
  if (/rate limit|too many|over_email_send_rate_limit/i.test(m)) return t('auth.err.rate');
  if (/signups? (not allowed|disabled)|signup_disabled/i.test(m)) return t('auth.err.signup');
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return t('err.network');
  return t('err.generic', { m: m });
}
KA.nice = nice;

/* ====== وضع التجربة (من غير Supabase) ====== */
function users() { try { return JSON.parse(localStorage.getItem('kusers') || '[]'); } catch (e) { return []; } }
function localAuth(a) {
  return { t: 'local', r: null, exp: Date.now() + 864e5 * 30, user: a };
}

KA.signIn = function (email, pw, remember) {
  email = String(email || '').trim().toLowerCase();
  if (!LIVE) {
    var u = users().filter(function (x) { return x.email === email && x.pw === pw; })[0];
    if (email === 'admin@demo' && pw === 'demo') u = { id: 'demo-admin', email: email, name: t('auth.demoAdmin') };
    if (!u) return Promise.reject(new Error(t('auth.err.demo')));
    return finish(localAuth({ id: u.id, email: u.email, name: u.name }), remember).then(function (usr) { if (email === 'admin@demo') { usr.admin = true; usr.role = 'owner'; } return usr; });
  }
  return raw('POST', '/auth/v1/token?grant_type=password', { email: email, password: pw }).then(function (j) { return finish(pack(j), remember); }).catch(function (e) { throw new Error(nice(e)); });
};
KA.signUp = function (name, email, pw, remember) {
  email = String(email || '').trim().toLowerCase(); name = String(name || '').trim();
  if (!LIVE) {
    var us = users(); if (us.some(function (x) { return x.email === email; })) return Promise.reject(new Error(t('auth.err.exists')));
    var n = { id: 'u' + Date.now(), email: email, pw: pw, name: name }; us.push(n); try { localStorage.setItem('kusers', JSON.stringify(us)); } catch (e) { }
    return finish(localAuth({ id: n.id, email: email, name: name }), remember);
  }
  return raw('POST', '/auth/v1/signup', { email: email, password: pw, data: { full_name: name } }).then(function (j) {
    if (j && j.access_token) return finish(pack(j), remember);
    // السيرفر مستني تأكيد الإيميل
    return { needConfirm: true };
  }).catch(function (e) { throw new Error(nice(e)); });
};
KA.google = function () {
  if (!LIVE) return Promise.reject(new Error(t('auth.err.googleDemo')));
  try { var h = location.hash; if (h && h !== '#login') sessionStorage.setItem('kpend', h); } catch (e) { }
  var back = location.origin + location.pathname;
  location.href = BASE + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back);
  return new Promise(function () { });
};
/* ====== زائر: تصفح من غير حساب ====== */
KA.isGuest = function () { try { return localStorage.getItem('kguest') === '1'; } catch (e) { return false; } };
KA.setGuest = function (on) { try { if (on) localStorage.setItem('kguest', '1'); else localStorage.removeItem('kguest'); } catch (e) { } };

KA.signOut = function () {
  var a = sess(); drop(); KA.user = null; KA.setGuest(false);
  if (LIVE && a && a.t && a.t !== 'local') raw('POST', '/auth/v1/logout', null, { Authorization: 'Bearer ' + a.t }).catch(function () { });
  emit();
};
KA.forgot = function (email) {
  if (!LIVE) return Promise.reject(new Error(t('auth.err.demoOnly')));
  return raw('POST', '/auth/v1/recover', { email: String(email || '').trim().toLowerCase() }, {}).catch(function (e) { throw new Error(nice(e)); });
};
KA.pending = function () { var p = ''; try { p = sessionStorage.getItem('kpend') || ''; sessionStorage.removeItem('kpend'); } catch (e) { } return p; };

/* ====== تشغيل أولي: رجوع جوجل + استرجاع الجلسة ====== */
KA.init = function () {
  var h = location.hash.slice(1), step = Promise.resolve();
  if (LIVE && /(^|&)access_token=/.test(h)) {
    var p = new URLSearchParams(h), tok = p.get('access_token');
    history.replaceState(null, '', location.pathname + location.search);
    step = raw('GET', '/auth/v1/user', null, { Authorization: 'Bearer ' + tok }).then(function (u) {
      var a = { t: tok, r: p.get('refresh_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000, user: { id: u.id, email: u.email, name: nameOf(u) } };
      return finish(a, true);
    }).then(function () { var pend = KA.pending(); location.hash = pend || ''; }).catch(function () { KA.authError = t('auth.err.googleFail'); });
  } else if (LIVE && /(^|&)error(_description)?=/.test(h)) {
    var q = new URLSearchParams(h); KA.authError = t('auth.err.googleFail2', { m: q.get('error_description') || q.get('error') }); history.replaceState(null, '', location.pathname + location.search);
  }
  return step.then(function () {
    if (KA.user) return;
    var a = sess(); if (!a || !a.user) return;
    KA.user = { id: a.user.id, email: a.user.email, name: a.user.name, admin: false };
    if (!LIVE) { if (a.user.email === 'admin@demo') { KA.user.admin = true; KA.user.role = 'owner'; } return; }
    return token().then(function (t) { if (!t) { KA.user = null; return; } return KA.refreshMe(); });
  });
};
window.KA = KA;
})();
