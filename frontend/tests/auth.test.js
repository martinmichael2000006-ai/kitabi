import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../src/services/auth.js';
import { fakeWin, mockFetch, LIVE_CFG, T } from './helpers.js';

const mk = (cfg, win, extra) => createAuth({ cfg, t: T, state: { user: null }, win, ...extra });

test('وضع التجربة: تسجيل، دخول، خروج، وأدمن admin@demo', async () => {
  const win = fakeWin(); const KA = mk({}, win);
  assert.equal(KA.live, false);
  const u = await KA.signUp('سارة', 'Sara@Mail.com', 'pw1', false);
  assert.equal(u.email, 'sara@mail.com'); assert.equal(u.admin, false);
  assert.ok(win.sessionStorage.getItem('kat'), 'من غير remember → sessionStorage');
  assert.equal(win.localStorage.getItem('kat'), null);
  await assert.rejects(KA.signUp('x', 'sara@mail.com', 'pw2'), /auth.err.exists/);
  await KA.signOut(); assert.equal(KA.user, null);
  await assert.rejects(KA.signIn('sara@mail.com', 'bad'), /auth.err.demo/);
  const again = await KA.signIn('sara@mail.com', 'pw1', true);
  assert.equal(again.name, 'سارة'); assert.ok(win.localStorage.getItem('kat'), 'remember → localStorage');

  const adm = await KA.signIn('admin@demo', 'demo');
  assert.equal(adm.admin, true); assert.equal(adm.role, 'owner'); assert.equal(KA.can('anything'), true);
});

test('تغيّر الحالة بيوصل للمشتركين، وقيمة admin بتكون جاهزة وقت الإشعار', async () => {
  const KA = mk({}, fakeWin()); const seen = [];
  KA.onChange((u) => seen.push(u && u.admin));
  await KA.signIn('admin@demo', 'demo'); await KA.signOut();
  assert.deepEqual(seen, [true, null]);
});

test('الزائر: setGuest / isGuest، ودخول حساب بيلغي الزائر', async () => {
  const win = fakeWin(); const KA = mk({}, win);
  assert.equal(KA.isGuest(), false); KA.setGuest(true); assert.equal(KA.isGuest(), true);
  assert.equal(win.localStorage.getItem('kguest'), '1');
  await KA.signIn('admin@demo', 'demo'); assert.equal(KA.isGuest(), false);
});

test('Supabase: دخول بالباسورد + kitabi_me + صلاحيات', async () => {
  const f = mockFetch([
    [/POST .*\/auth\/v1\/token\?grant_type=password/, (r) => (r.body.password === 'ok'
      ? { json: { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'u1', email: 'a@b.c', user_metadata: { full_name: 'علي' } } } }
      : { status: 400, json: { error_description: 'Invalid login credentials' } })],
    [/POST .*\/rest\/v1\/rpc\/kitabi_me/, () => ({ json: { is_admin: true, role: 'admin', perms: ['orders'], banned: false } })]
  ]);
  const win = fakeWin({ fetch: f }); const KA = mk(LIVE_CFG, win);
  await assert.rejects(KA.signIn('a@b.c', 'no'), /auth.err.invalid/);
  const u = await KA.signIn(' A@B.c ', 'ok', true);
  assert.equal(u.name, 'علي'); assert.equal(u.admin, true); assert.deepEqual(u.perms, ['orders']);
  assert.equal(KA.can('orders'), true); assert.equal(KA.can('users'), false);
  const rpc = f.calls.find((c) => /kitabi_me/.test(c.url));
  assert.equal(rpc.headers.Authorization, 'Bearer AT'); assert.equal(rpc.headers.apikey, 'sb_pub');
  assert.equal(f.calls[1].body.email, 'a@b.c'.toLowerCase());
});

test('Supabase: kitabi_me بيفشل → مش أدمن (زي القديم)', async () => {
  const f = mockFetch([
    [/grant_type=password/, () => ({ json: { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'u1', email: 'a@b.c' } } })],
    [/kitabi_me/, () => ({ status: 500, json: { message: 'boom' } })]
  ]);
  const KA = mk(LIVE_CFG, fakeWin({ fetch: f })); const u = await KA.signIn('a@b.c', 'x');
  assert.equal(u.admin, false); assert.deepEqual(u.perms, []); assert.equal(u.name, 'a');
});

test('تجديد التوكن لما يقرّب ينتهي، وتسجيل الخروج لو الـ refresh اترفض', async () => {
  let refreshes = 0;
  const f = mockFetch([[/grant_type=refresh_token/, (r) => { refreshes++; return r.body.refresh_token === 'RT' ? { json: { access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600 } } : { status: 400, json: { msg: 'bad' } }; }]]);
  const win = fakeWin({ fetch: f }); const KA = mk(LIVE_CFG, win);
  win.localStorage.setItem('kat', JSON.stringify({ t: 'AT', r: 'RT', exp: Date.now() + 1000, remember: true, user: { id: 'u1', email: 'a@b.c', name: 'a' } }));
  assert.equal(await KA.token(), 'AT2'); assert.equal(refreshes, 1);
  assert.equal(JSON.parse(win.localStorage.getItem('kat')).r, 'RT2');
  assert.equal(await KA.token(), 'AT2'); assert.equal(refreshes, 1, 'التوكن لسه صالح');

  win.localStorage.setItem('kat', JSON.stringify({ t: 'x', r: 'WRONG', exp: 0, remember: true, user: { id: 'u1', email: 'a@b.c', name: 'a' } }));
  KA.user = { id: 'u1' }; let emitted = 0; KA.onChange(() => emitted++);
  assert.equal(await KA.token(), null); assert.equal(KA.user, null); assert.equal(emitted, 1); assert.equal(win.localStorage.getItem('kat'), null);
});

test('init: استرجاع جلسة محفوظة', async () => {
  const f = mockFetch([[/kitabi_me/, () => ({ json: { is_admin: true, role: 'owner', perms: [] } })]]);
  const win = fakeWin({ fetch: f }); const KA = mk(LIVE_CFG, win);
  win.sessionStorage.setItem('kat', JSON.stringify({ t: 'AT', r: 'RT', exp: Date.now() + 3600e3, user: { id: 'u1', email: 'a@b.c', name: 'علي' } }));
  await KA.init(); assert.equal(KA.user.name, 'علي'); assert.equal(KA.user.admin, true); assert.equal(KA.can('team'), true);
});

test('init: رجوع جوجل بتوكن في الـ hash → جلسة + شيل الـ hash + returnTo من kpend', async () => {
  const f = mockFetch([
    [/GET .*\/auth\/v1\/user/, (r) => (r.headers.Authorization === 'Bearer GT' ? { json: { id: 'g1', email: 'g@x.y', user_metadata: { name: 'جوجل' } } } : { status: 401, json: {} })],
    [/kitabi_me/, () => ({ json: { is_admin: false, role: null, perms: [] } })]
  ]);
  const win = fakeWin({ url: 'https://kitabi.test/#access_token=GT&refresh_token=GR&expires_in=3600', fetch: f });
  win.sessionStorage.setItem('kpend', '/book/12');
  const KA = mk(LIVE_CFG, win);
  await KA.init();
  assert.equal(KA.user.email, 'g@x.y'); assert.equal(win.location.hash, ''); assert.equal(KA.returnTo, '/book/12');
  assert.equal(win.sessionStorage.getItem('kpend'), null);
  assert.ok(win.localStorage.getItem('kat'), 'جوجل = remember');
});

test('init: خطأ جوجل في الـ hash → authError', async () => {
  const win = fakeWin({ url: 'https://kitabi.test/#error=access_denied&error_description=nope', fetch: mockFetch([]) });
  const KA = mk(LIVE_CFG, win); await KA.init();
  assert.equal(KA.user, null); assert.match(KA.authError, /auth.err.googleFail2/); assert.equal(win.location.hash, '');
});

test('google(): بيحفظ المسار في kpend ويحوّل لـ authorize (مش بيحفظ /login)', () => {
  const win = fakeWin(); const KA = mk(LIVE_CFG, win);
  KA.google('/orders'); assert.equal(win.sessionStorage.getItem('kpend'), '/orders');
  assert.match(win.location.href, /^https:\/\/x\.supabase\.co\/auth\/v1\/authorize\?provider=google&redirect_to=https%3A%2F%2Fkitabi\.test%2F$/);
  const w2 = fakeWin(); mk(LIVE_CFG, w2).google('/login'); assert.equal(w2.sessionStorage.getItem('kpend'), null);
  return assert.rejects(mk({}, fakeWin()).google(), /auth.err.googleDemo/);
});

test('signUp على Supabase: لازم تأكيد إيميل / أو جلسة فورية، وترجمة الأخطاء', async () => {
  const f1 = mockFetch([[/\/auth\/v1\/signup/, () => ({ json: { id: 'u' } })]]);
  assert.deepEqual(await mk(LIVE_CFG, fakeWin({ fetch: f1 })).signUp('a', 'a@b.c', 'pw'), { needConfirm: true });
  const f2 = mockFetch([[/\/auth\/v1\/signup/, () => ({ status: 422, json: { msg: 'User already registered' } })]]);
  await assert.rejects(mk(LIVE_CFG, fakeWin({ fetch: f2 })).signUp('a', 'a@b.c', 'pw'), /auth.err.exists/);
  const f3 = mockFetch([[/token/, () => 'network']]);
  await assert.rejects(mk(LIVE_CFG, fakeWin({ fetch: f3 })).signIn('a@b.c', 'x'), /err.network/);
});

test('signOut بيبلّغ Supabase بالـ logout ومش بيعمل كده لجلسة التجربة', async () => {
  const f = mockFetch([[/logout/, () => ({ json: null })], [/token/, () => ({ json: { access_token: 'AT', refresh_token: 'R', expires_in: 3600, user: { id: 'u', email: 'a@b.c' } } })], [/kitabi_me/, () => ({ json: {} })]]);
  const KA = mk(LIVE_CFG, fakeWin({ fetch: f })); await KA.signIn('a@b.c', 'x'); await KA.signOut();
  assert.ok(f.calls.some((c) => /logout/.test(c.url) && c.headers.Authorization === 'Bearer AT'));
});
