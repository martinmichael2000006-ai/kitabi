/* اختبارات الدخول. Login.vue نفسه ما بيتشغّلش في node:test (محتاج Vite)، فهنا:
   1) مطابقة الـ HTML للأصل (ids/classes) + قواعد المشروع،
   2) عقود الخدمات اللي الصفحة بتعتمد عليها (الزائر، التسجيل بتأكيد إيميل، نسيت الباسورد، جوجل)،
   3) حرّاس الراوتر اللي بتحدد الرجوع بعد الدخول (redirect آمن). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createAuth } from '../src/services/auth.js';
import { resolveAccess, safePath } from '../src/router/guards.js';
import { fakeWin, mockFetch, LIVE_CFG, T } from './helpers.js';

const rd = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const vue = rd('../src/views/Login.vue');
const html = rd('../../index.html');
const block = html.slice(html.indexOf('<div id="login-view"'), html.indexOf('<!-- ===== التطبيق'));

test('مطابقة الأصل: كل ids شاشة الدخول موجودة في Login.vue', () => {
  const ids = [...block.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 20, 'الاستخراج من index.html فشل');
  for (const id of ids) assert.ok(vue.includes('id="' + id + '"'), 'ناقص id: ' + id);
});

test('مطابقة الأصل: كل classes شاشة الدخول موجودة في Login.vue', () => {
  const toks = new Set();
  for (const m of block.matchAll(/\bclass="([^"]+)"/g)) m[1].split(/\s+/).forEach((c) => toks.add(c));
  assert.ok(toks.has('auth') && toks.has('guestbox') && toks.has('inp'));
  for (const c of toks) assert.ok(new RegExp('class="[^"]*\\b' + c + '\\b').test(vue), 'ناقص class: ' + c);
});

test('الـ validation بيستخدم #err بس: من غير عنصر .fe ولا fe-<id> ولا إنشاء عناصر', () => {
  assert.ok(!/class="fe"|fe-|createElement|insertAdjacent/.test(vue));
  assert.equal((vue.match(/id="err"/g) || []).length, 1);
});

test('قواعد المشروع: من غير <style> ولا CDN ولا inline script ولا v-html، وملفات CSS الأصلية متستورَدة', () => {
  assert.ok(!/<style/i.test(vue) && !/v-html|innerHTML/.test(vue) && !/<script[^>]*\ssrc=/i.test(vue));
  assert.ok(!/https?:\/\/(cdn|unpkg|cdnjs)/i.test(vue.replace(/xmlns="[^"]*"/g, '')));
  for (const css of ['app.css', 'shop.css', 'ui.css']) assert.ok(!vue.includes(css), 'الـ CSS بيتحقن من الـ shell، مبيتستوردش هنا: ' + css);
});

test('كل مفاتيح الترجمة المستخدمة في Login.vue موجودة في lang/ar.js', () => {
  const ar = rd('../../lang/ar.js');
  const keys = new Set([...vue.matchAll(/\bt\(\s*'((?:login|auth|settings)\.[\w.]+)'/g)].map((m) => m[1]));
  for (const k of ['login.go', 'login.create', 'login.hide', 'login.show']) keys.add(k);
  assert.ok(keys.size > 15);
  for (const k of keys) assert.ok(ar.includes("'" + k + "'"), 'مفتاح ناقص في ar.js: ' + k);
});

/* ---------- عقود الخدمات ---------- */
const mk = (cfg, win) => createAuth({ cfg, t: T, state: { user: null }, win });

test('زر الزائر: setGuest بيتحفظ في kguest، ودخول حساب بيلغيه', async () => {
  const win = fakeWin(); const A = mk({}, win);
  A.setGuest(true);
  assert.equal(win.localStorage.getItem('kguest'), '1'); assert.equal(A.isGuest(), true);
  await A.signIn('admin@demo', 'demo');
  assert.equal(A.isGuest(), false);
});

test('تسجيل حساب جديد: لو السيرفر مستني تأكيد الإيميل بيرجّع needConfirm من غير جلسة', async () => {
  const f = mockFetch([[/POST .*\/auth\/v1\/signup/, (r) => ({ json: { id: 'u1', email: r.body.email } })]]);
  const win = fakeWin({ fetch: f }); const A = mk(LIVE_CFG, win);
  const r = await A.signUp(' سارة ', 'Sara@Mail.com', 'longenough1', true);
  assert.deepEqual(r, { needConfirm: true });
  assert.equal(win.localStorage.getItem('kat'), null);
  assert.deepEqual(f.calls[0].body, { email: 'sara@mail.com', password: 'longenough1', data: { full_name: 'سارة' } });
});

test('نسيت الباسورد: بيبعت للـ endpoint الأصلي، ووضع التجربة بيرفض', async () => {
  const f = mockFetch([[/POST .*\/auth\/v1\/recover/, () => ({ json: {} })]]);
  await mk(LIVE_CFG, fakeWin({ fetch: f })).forgot(' A@B.c ');
  assert.equal(f.calls[0].body.email, 'a@b.c');
  await assert.rejects(mk({}, fakeWin()).forgot('a@b.c'), /auth.err.demoOnly/);
});

test('جوجل: بيحفظ المسار المطلوب في kpend ويتجاهل / و /login، ووضع التجربة بيرفض', async () => {
  const win = fakeWin(); const A = mk(LIVE_CFG, win);
  A.google('/orders');
  assert.equal(win.sessionStorage.getItem('kpend'), '/orders');
  assert.match(win.location.href, /\/auth\/v1\/authorize\?provider=google/);
  const w2 = fakeWin(); mk(LIVE_CFG, w2).google('/login');
  assert.equal(w2.sessionStorage.getItem('kpend'), null);
  await assert.rejects(mk({}, fakeWin()).google('/orders'), /auth.err.googleDemo/);
});

/* ---------- الرجوع بعد الدخول (redirect) ---------- */
test('redirect: مسار داخلي بس، وأي حاجة تانية بترجع للرئيسية', () => {
  assert.equal(safePath('/orders'), '/orders');
  assert.equal(safePath('/library/cat:nov'), '/library/cat:nov');
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '/login', '/login?redirect=/x', undefined, ['/a']]) assert.equal(safePath(bad), '/');
});

test('على /login: اللي معاه جلسة حقيقية بيتحوّل للمسار المحفوظ، والزائر وغيره بيفضلوا (الزائر يقدر يسجّل دخول)', () => {
  const to = { meta: { guestOnly: true }, query: { redirect: '/orders' } };
  assert.deepEqual(resolveAccess(to, { user: { id: 1 } }), { path: '/orders', replace: true });
  assert.equal(resolveAccess(to, { user: null, isGuest: true }), true);
  assert.equal(resolveAccess(to, { user: null, isGuest: false }), true);
});
