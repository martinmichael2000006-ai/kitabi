/* كتابي: الحسابات (إيميل + جوجل) + الأدمن. نقل حرفي لسلوك ../auth.js على Supabase Auth، وفي وضع التجربة (من غير Supabase) بيشتغل محلي.
   نفس مفاتيح التخزين (kat / kusers / kguest / kpend)، فجلسات المستخدمين الحاليين بتفضل شغالة.
   الفرق الوحيد عن القديم: مفيش window ولا hash. الحالة في state.user (reactive في التطبيق)، والرجوع بعد جوجل بيتقرا من auth.returnTo. */
export function createAuth({ cfg = {}, t = (k) => k, state = { user: null }, win = globalThis, redirectBase = null } = {}) {
  const LIVE = !!(cfg.SUPABASE_URL && cfg.SUPABASE_KEY);
  const BASE = String(cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const subs = [];
  const fetchFn = (...a) => win.fetch(...a);
  const ls = () => win.localStorage, ss = () => win.sessionStorage;

  function jget(s, k) { try { return JSON.parse(s.getItem(k) || 'null'); } catch (e) { return null; } }
  function sess() { return jget(ss(), 'kat') || jget(ls(), 'kat'); }
  function put(a) { try { ss().removeItem('kat'); ls().removeItem('kat'); (a.remember ? ls() : ss()).setItem('kat', JSON.stringify(a)); } catch (e) { } }
  function drop() { try { ss().removeItem('kat'); ls().removeItem('kat'); } catch (e) { } }

  function raw(method, path, body, headers) {
    const h = { apikey: cfg.SUPABASE_KEY, 'Content-Type': 'application/json' };
    for (const k in (headers || {})) h[k] = headers[k];
    return fetchFn(BASE + path, { method, headers: h, body: body == null ? undefined : JSON.stringify(body) }).then((r) =>
      r.text().then((txt) => {
        let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { }
        if (!r.ok) {
          const e = new Error((j && (j.message || j.msg || j.error_description || j.error)) || ('HTTP ' + r.status));
          e.status = r.status; e.code = j && (j.code || j.error_code); throw e;
        }
        return j;
      }));
  }
  function nameOf(u) { const m = (u && u.user_metadata) || {}; return (m.full_name || m.name || (u && u.email ? u.email.split('@')[0] : '') || 'قارئ').slice(0, 40); }

  const KA = { live: LIVE, state, returnTo: '', authError: null };
  Object.defineProperty(KA, 'user', { get: () => state.user, set: (v) => { state.user = v; }, enumerable: true });
  KA.onChange = (fn) => { subs.push(fn); return () => { const i = subs.indexOf(fn); if (i > -1) subs.splice(i, 1); }; };
  function emit() { subs.slice().forEach((f) => { try { f(state.user); } catch (e) { console.error(e); } }); }

  /* توكن صالح (بيجدّد لوحده) */
  function token() {
    const a = sess(); if (!a) return Promise.resolve(null);
    if (a.exp - 30000 > Date.now()) return Promise.resolve(a.t);
    if (!a.r) { drop(); return Promise.resolve(null); }
    return raw('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: a.r }).then((j) => {
      const n = { t: j.access_token, r: j.refresh_token, exp: Date.now() + j.expires_in * 1000, remember: a.remember, user: a.user }; put(n); return n.t;
    }).catch((e) => { if (e.status === 400 || e.status === 401) { drop(); state.user = null; emit(); } return null; });
  }
  /* طلب HTTP على Supabase: بيبعت توكن المستخدم لو موجود */
  KA.http = (method, path, body, headers) => token().then((tk) => {
    const h = {}; for (const k in (headers || {})) h[k] = headers[k];
    if (tk) h.Authorization = 'Bearer ' + tk;
    return raw(method, path, body, h);
  });
  KA.token = token;
  KA.rpc = (name, args) => KA.http('POST', '/rest/v1/rpc/' + name, args || {});

  function finish(a, remember, post) {
    a.remember = !!remember; put(a); KA.setGuest(false);
    state.user = { id: a.user.id, email: a.user.email, name: a.user.name, admin: false };
    return KA.refreshMe().then(() => { if (post && state.user) post(state.user); emit(); return state.user; });
  }
  KA.refreshMe = () => {
    if (!state.user) return Promise.resolve();
    if (!LIVE) return Promise.resolve();
    return KA.rpc('kitabi_me').then((m) => {
      const u = state.user; if (!u) return;
      u.admin = !!(m && m.is_admin); u.role = (m && m.role) || null; u.perms = (m && m.perms) || []; u.banned = !!(m && m.banned);
    }).catch(() => { const u = state.user; if (u) { u.admin = false; u.perms = []; } });
  };
  KA.can = (p) => { const u = state.user; return !!(u && u.admin && (u.role === 'owner' || (u.perms || []).indexOf(p) > -1)); };

  function pack(j) {
    const u = j.user || {};
    return { t: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, user: { id: u.id, email: u.email, name: nameOf(u) } };
  }
  function nice(e) {
    const m = (e && e.message) || '';
    if (/invalid login|invalid_credentials|Invalid login/i.test(m)) return t('auth.err.invalid');
    if (/already registered|already been registered|user_already_exists/i.test(m)) return t('auth.err.exists');
    if (/password.*(short|least|weak)|weak_password/i.test(m)) return t('auth.err.weak');
    if (/email.*(invalid|valid)|validate/i.test(m)) return t('auth.err.email');
    if (/not confirmed|email_not_confirmed/i.test(m)) return t('auth.err.confirm');
    if (/rate limit|too many|over_email_send_rate_limit/i.test(m)) return t('auth.err.rate');
    if (/signups? (not allowed|disabled)|signup_disabled/i.test(m)) return t('auth.err.signup');
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return t('err.network');
    return t('err.generic', { m });
  }
  KA.nice = nice;

  /* ====== وضع التجربة (من غير Supabase) ====== */
  function users() { try { return JSON.parse(ls().getItem('kusers') || '[]'); } catch (e) { return []; } }
  function localAuth(a) { return { t: 'local', r: null, exp: Date.now() + 864e5 * 30, user: a }; }
  const demoAdmin = (u) => { u.admin = true; u.role = 'owner'; };

  KA.signIn = (email, pw, remember) => {
    email = String(email || '').trim().toLowerCase();
    if (!LIVE) {
      let u = users().filter((x) => x.email === email && x.pw === pw)[0];
      if (email === 'admin@demo' && pw === 'demo') u = { id: 'demo-admin', email, name: t('auth.demoAdmin') };
      if (!u) return Promise.reject(new Error(t('auth.err.demo')));
      return finish(localAuth({ id: u.id, email: u.email, name: u.name }), remember, email === 'admin@demo' ? demoAdmin : null);
    }
    return raw('POST', '/auth/v1/token?grant_type=password', { email, password: pw }).then((j) => finish(pack(j), remember)).catch((e) => { throw new Error(nice(e)); });
  };
  KA.signUp = (name, email, pw, remember) => {
    email = String(email || '').trim().toLowerCase(); name = String(name || '').trim();
    if (!LIVE) {
      const us = users(); if (us.some((x) => x.email === email)) return Promise.reject(new Error(t('auth.err.exists')));
      const n = { id: 'u' + Date.now(), email, pw, name }; us.push(n); try { ls().setItem('kusers', JSON.stringify(us)); } catch (e) { }
      return finish(localAuth({ id: n.id, email, name }), remember);
    }
    return raw('POST', '/auth/v1/signup', { email, password: pw, data: { full_name: name } }).then((j) => {
      if (j && j.access_token) return finish(pack(j), remember);
      return { needConfirm: true }; // السيرفر مستني تأكيد الإيميل
    }).catch((e) => { throw new Error(nice(e)); });
  };
  /* جوجل: returnTo = المسار اللي نرجعله بعد الدخول (بدل location.hash القديم). بيتحفظ في kpend. */
  KA.google = (returnTo) => {
    if (!LIVE) return Promise.reject(new Error(t('auth.err.googleDemo')));
    try { if (returnTo && returnTo !== '/login' && returnTo !== '/') ss().setItem('kpend', returnTo); } catch (e) { }
    const back = redirectBase ? redirectBase() : (win.location.origin + '/');
    win.location.href = BASE + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back);
    return new Promise(() => { });
  };
  /* ====== زائر: تصفح من غير حساب ====== */
  KA.isGuest = () => { try { return ls().getItem('kguest') === '1'; } catch (e) { return false; } };
  KA.setGuest = (on) => { try { if (on) ls().setItem('kguest', '1'); else ls().removeItem('kguest'); } catch (e) { } };

  KA.signOut = () => {
    const a = sess(); drop(); state.user = null; KA.setGuest(false);
    if (LIVE && a && a.t && a.t !== 'local') raw('POST', '/auth/v1/logout', null, { Authorization: 'Bearer ' + a.t }).catch(() => { });
    emit();
    return Promise.resolve();
  };
  KA.forgot = (email) => {
    if (!LIVE) return Promise.reject(new Error(t('auth.err.demoOnly')));
    return raw('POST', '/auth/v1/recover', { email: String(email || '').trim().toLowerCase() }, {}).catch((e) => { throw new Error(nice(e)); });
  };
  KA.pending = () => { let p = ''; try { p = ss().getItem('kpend') || ''; ss().removeItem('kpend'); } catch (e) { } return p; };

  /* ====== تشغيل أولي: رجوع جوجل + استرجاع الجلسة ====== */
  KA.init = () => {
    const loc = win.location, hist = win.history;
    const h = (loc.hash || '').slice(1);
    let step = Promise.resolve();
    if (LIVE && /(^|&)access_token=/.test(h)) {
      const p = new URLSearchParams(h), tok = p.get('access_token');
      hist.replaceState(null, '', loc.pathname + loc.search);
      step = raw('GET', '/auth/v1/user', null, { Authorization: 'Bearer ' + tok }).then((u) => {
        const a = { t: tok, r: p.get('refresh_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000, user: { id: u.id, email: u.email, name: nameOf(u) } };
        return finish(a, true);
      }).then(() => { KA.returnTo = KA.pending(); }).catch(() => { KA.authError = t('auth.err.googleFail'); });
    } else if (LIVE && /(^|&)error(_description)?=/.test(h)) {
      const q = new URLSearchParams(h); KA.authError = t('auth.err.googleFail2', { m: q.get('error_description') || q.get('error') }); hist.replaceState(null, '', loc.pathname + loc.search);
    }
    return step.then(() => {
      if (state.user) return;
      const a = sess(); if (!a || !a.user) return;
      state.user = { id: a.user.id, email: a.user.email, name: a.user.name, admin: false };
      if (!LIVE) { if (a.user.email === 'admin@demo') demoAdmin(state.user); return; }
      return token().then((tk) => { if (!tk) { state.user = null; return; } return KA.refreshMe(); });
    });
  };
  return KA;
}
