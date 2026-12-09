import test from 'node:test';
import assert from 'node:assert/strict';
import { routes } from '../src/router/routes.js';
import { resolveAccess, safePath } from '../src/router/guards.js';
import { legacyHashToPath } from '../src/router/legacy.js';
import { canOpenSection, ADMIN_SECTIONS } from '../src/router/adminSections.js';

const byName = Object.fromEntries(routes.filter((r) => r.name).map((r) => [r.name, r]));
const to = (name, extra = {}) => ({ name, meta: (byName[name] || {}).meta || {}, params: {}, query: {}, fullPath: '/' + name, ...extra });
const user = (o = {}) => ({ id: 'u', admin: false, role: null, perms: [], ...o });
const ctxOf = (u, o = {}) => ({ user: u, isGuest: false, can: (p) => !!(u && u.admin && (u.role === 'owner' || u.perms.includes(p))), loggingOut: false, ...o });

test('جدول المسارات: أسماء فريدة ومسارات صفحات القديم كلها موجودة', () => {
  const names = routes.map((r) => r.name).filter(Boolean);
  assert.equal(new Set(names).size, names.length);
  for (const n of ['home', 'library', 'book', 'read', 'store', 'request', 'market', 'item', 'cart', 'done', 'community', 'u', 'profile', 'orders', 'sell', 'admin', 'login', 'forbidden']) assert.ok(byName[n], n);
  assert.equal(routes.at(-1).path, '/:pathMatch(.*)*', 'الـ catch-all آخر واحد');
  assert.ok(byName.admin.meta.requiresAdmin);
  for (const n of ['orders', 'sell', 'profile']) assert.ok(byName[n].meta.requiresUser, n);
});

test('زائر من غير جلسة → /login مع redirect للصفحة المطلوبة', () => {
  const r = resolveAccess(to('book', { fullPath: '/book/12?x=1' }), ctxOf(null));
  assert.deepEqual(r, { name: 'login', query: { redirect: '/book/12?x=1' } });
  assert.deepEqual(resolveAccess(to('home', { fullPath: '/' }), ctxOf(null)), { name: 'login', query: {} });
});

test('زائر (تصفح من غير حساب): الصفحات العامة تفتح، وصفحات الحساب لأ', () => {
  const g = ctxOf(null, { isGuest: true });
  for (const n of ['home', 'library', 'market', 'community', 'cart']) assert.equal(resolveAccess(to(n), g), true, n);
  for (const n of ['orders', 'sell', 'profile']) assert.equal(resolveAccess(to(n), g).name, 'login', n);
  assert.equal(resolveAccess(to('admin'), g).name, 'login');
});

test('مستخدم عادي: صفحات الحساب تفتح، الأدمن → /forbidden', () => {
  const c = ctxOf(user());
  for (const n of ['orders', 'sell', 'profile', 'library']) assert.equal(resolveAccess(to(n), c), true, n);
  assert.deepEqual(resolveAccess(to('admin'), c), { name: 'forbidden' });
  assert.equal(resolveAccess(to('forbidden'), ctxOf(null)), true, 'forbidden عامة');
});

test('الأدمن: القسم بيتفحص بصلاحيته، وغير المسموح/المجهول بيرجع لنظرة عامة', () => {
  const mod = ctxOf(user({ admin: true, role: 'moderator', perms: ['community', 'reviews'] }));
  assert.equal(resolveAccess(to('admin'), mod), true);
  assert.equal(resolveAccess(to('admin', { params: { arg: 'overview' } }), mod), true);
  assert.equal(resolveAccess(to('admin', { params: { arg: 'community' } }), mod), true);
  assert.deepEqual(resolveAccess(to('admin', { params: { arg: 'orders' } }), mod), { name: 'admin' });
  assert.deepEqual(resolveAccess(to('admin', { params: { arg: 'nope' } }), mod), { name: 'admin' });
  const owner = ctxOf(user({ admin: true, role: 'owner' }));
  for (const s of ADMIN_SECTIONS) assert.equal(resolveAccess(to('admin', { params: { arg: s.id } }), owner), true, s.id);
  assert.equal(canOpenSection('store', (p) => p === 'catalog'), true, 'قسم store صلاحيته catalog');
  assert.equal(canOpenSection('team', () => false), false);
});

test('شاشة الدخول: صاحب الجلسة الحقيقية بيرجع للصفحة المحفوظة (آمنة)، والزائر يفتحها', () => {
  const login = (q) => to('login', { query: q });
  assert.equal(resolveAccess(login({}), ctxOf(null)), true);
  assert.deepEqual(resolveAccess(login({ redirect: '/orders' }), ctxOf(user())), { path: '/orders', replace: true });
  assert.deepEqual(resolveAccess(login({}), ctxOf(user())), { path: '/', replace: true });
  // الزائر (kguest) من غير جلسة: /login تفتح (قبل الإصلاح كانت بترجّعه للرئيسية فمكانش يعرف يسجّل)
  const g = ctxOf(null, { isGuest: true });
  assert.equal(resolveAccess(login({}), g), true);
  assert.equal(resolveAccess(login({ redirect: '/orders' }), g), true);
  // لو الزائر عنده جلسة فعلية كمان (دخل بعد ما كان زائر) يتعامل كصاحب جلسة
  assert.deepEqual(resolveAccess(login({ redirect: '/sell' }), ctxOf(user(), { isGuest: true })), { path: '/sell', replace: true });
  for (const bad of ['https://evil.test', '//evil.test', '/\\evil', 'javascript:alert(1)', '/login', '/login?redirect=/x', ['/a'], undefined])
    assert.equal(safePath(bad), '/', String(bad));
  assert.equal(safePath('/book/1?a=b#c'), '/book/1?a=b#c');
});

test('تسجيل خروج صريح: بدون redirect للصفحة اللي كنت فيها', () => {
  assert.deepEqual(resolveAccess(to('orders', { fullPath: '/orders' }), ctxOf(null, { loggingOut: true })), { name: 'login', query: {} });
});

test('الروابط القديمة بـ hash بتتحوّل لمسارات', () => {
  const m = legacyHashToPath;
  assert.equal(m('#library'), '/library');
  assert.equal(m('#book/12'), '/book/12');
  assert.equal(m('#library/cat:fiction'), '/library/cat:fiction');
  assert.equal(m('#/admin/orders'), '/admin/orders');
  assert.equal(m('#login'), '/login');
  assert.equal(m('#books'), '/library'); assert.equal(m('#catalog/5'), '/store/5'); assert.equal(m('#shop'), '/market'); assert.equal(m('#mine'), '/orders');
  assert.equal(m('#book/12', '/app/'), '/app/book/12');
  for (const none of ['', '#', '#/', '#access_token=x&refresh_token=y', '#error=denied', '#123', '#a b']) assert.equal(m(none), null, none);
});

test('التحويلات القديمة في جدول المسارات', () => {
  const find = (p) => routes.find((r) => r.path === p);
  assert.equal(find('/books/:arg(.*)?').redirect({ params: { arg: 'x' } }), '/library/x');
  assert.equal(find('/books/:arg(.*)?').redirect({ params: {} }), '/library');
  assert.equal(find('/catalog/:arg(.*)?').redirect({ params: {} }), '/store');
  assert.equal(find('/shop/:arg(.*)?').redirect({ params: {} }), '/market');
  assert.equal(find('/mine/:arg(.*)?').redirect, '/orders');
});
