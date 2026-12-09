import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { routes } from '../src/router/routes.js';
import {
  NAV_ITEMS, FOOT_NAV, HOME_NAV, navOf, hashTarget, LEGACY_PAGES, isLegacyPage, legacyBaseOf, legacyHref,
  cartCountOf, cartLabel, announcementOf, settingsFromRows, avatarModel, safeImg, settingsDiff
} from '../src/components/shell/shellLogic.js';

const ROOT = path.resolve(process.env.KITABI_LEGACY_DIR || '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/* core.js الأصلي في sandbox: بنقارن الأفاتار بتاعنا بـ KU.avatar الحقيقي */
function loadKU() {
  const ctx = { document: { addEventListener() {}, getElementById: () => null, documentElement: { classList: { toggle() {} } } }, localStorage: { getItem: () => null, setItem() {} }, I18N: {}, t: (k) => k, console, navigator: {} };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('core.js'), ctx);
  return ctx.KU;
}

test('الـ nav والفوتر في shellLogic = index.html الأصلي (نفس الترتيب والمفاتيح)', () => {
  const html = read('index.html');
  const nav = html.match(/<nav class="nav"[\s\S]*?<\/nav>/)[0];
  const found = [...nav.matchAll(/<a href="#(\w+)" data-nav="(\w+)" data-i18n="([\w.]+)">/g)].map((m) => ({ id: m[2], key: m[3], href: m[1] }));
  assert.deepEqual(found.map(({ id, key }) => ({ id, key })), NAV_ITEMS);
  for (const f of found) assert.equal(f.href, f.id);
  const foot = html.match(/<div class="foot-links"><a href="#library"[\s\S]*?<\/div>/)[0];
  assert.deepEqual([...foot.matchAll(/href="#(\w+)" data-i18n="([\w.]+)"/g)].map((m) => ({ id: m[1], key: m[2] })), FOOT_NAV);
});

test('تبويب الـ nav النشط: meta.nav في routes.js = HOME_NAV في app.js القديم', () => {
  const appSrc = read('app.js');
  const legacy = Function('return ' + appSrc.match(/var HOME_NAV = (\{[^}]*\});/)[1])();
  assert.deepEqual(HOME_NAV, legacy);
  for (const r of routes.filter((x) => x.name)) assert.equal(navOf({ name: r.name, meta: r.meta }), legacy[r.name] ?? '', r.name);
  assert.equal(navOf({ name: 'book', meta: {} }), 'library', 'من غير meta.nav يرجع للاحتياطي');
  assert.equal(navOf(null), '');
});

test('hashTarget: روابط الـ nav القديمة بتتحوّل لمسارات الراوتر', () => {
  assert.deepEqual(hashTarget('#library'), { name: 'library', arg: '', path: '/library' });
  assert.deepEqual(hashTarget('#u/abc-1'), { name: 'u', arg: 'abc-1', path: '/u/abc-1' });
  assert.deepEqual(hashTarget('#'), { name: '', arg: '', path: '/' });
  assert.deepEqual(hashTarget('#cart'), { name: 'cart', arg: '', path: '/cart' });
  assert.equal(hashTarget('#a b'), null);
  for (const n of NAV_ITEMS) assert.ok(hashTarget('#' + n.id), n.id);
});

test('الصفحات legacy: القايمة المطلوبة + رابط القديم من غير لفّة في دايرة', () => {
  assert.deepEqual(LEGACY_PAGES, ['', 'book', 'read', 'request', 'market', 'item', 'done', 'community', 'u', 'profile', 'sell']);
  assert.ok(isLegacyPage('sell') && !isLegacyPage('library') && !isLegacyPage('admin'));
  // Vue تحت /app/ → القديم في الجذر بشكل افتراضي. على / → مفيش مكان معروف
  assert.equal(legacyBaseOf('', '/app/'), '/');
  assert.equal(legacyBaseOf('', '/'), '');
  assert.equal(legacyBaseOf(' http://localhost:3000/ ', '/'), 'http://localhost:3000/');
  const o = 'https://kitabi.test';
  assert.equal(legacyHref('community', '', { legacyBase: '/', appBase: '/app/', origin: o }), o + '/#community');
  assert.equal(legacyHref('u', '12', { legacyBase: '/', appBase: '/app/', origin: o }), o + '/#u/12');
  assert.equal(legacyHref('', '', { legacyBase: '/', appBase: '/app/', origin: o }), o + '/');
  assert.equal(legacyHref('sell', '', { legacyBase: 'http://localhost:3000/', appBase: '/', origin: 'http://localhost:5173' }), 'http://localhost:3000/#sell');
  assert.equal(legacyHref('sell', '', { legacyBase: '', appBase: '/', origin: o }), null, 'مفيش قديم');
  assert.equal(legacyHref('sell', '', { legacyBase: '/', appBase: '/', origin: o }), null, 'نفس مكان Vue: لا redirect (كان هيلفّ للأبد)');
  assert.equal(legacyHref('sell', '', { legacyBase: '/app', appBase: '/app/', origin: o }), null);
  assert.equal(legacyHref('sell', '', { legacyBase: 'http://[bad', appBase: '/', origin: o }), null);
});

test('عداد السلة زي KShop.badge', () => {
  assert.equal(cartCountOf('[{"id":1},{"id":2}]'), 2);
  for (const bad of [null, '', 'x', '{}', '[]']) assert.equal(cartCountOf(bad), 0, String(bad));
  assert.equal(cartLabel('السلة', 0), 'السلة');
  assert.equal(cartLabel('السلة', 3), 'السلة 3');
});

test('الإعلان زي announce() في app.js', () => {
  const s = { announcement: { active: true, kind: 'warn', text: { ar: 'مرحبا', en: 'Hello', fr: '' } } };
  assert.deepEqual(announcementOf(s, 'en', null), { text: 'Hello', kind: 'warn' });
  assert.deepEqual(announcementOf(s, 'fr', null), { text: 'مرحبا', kind: 'warn' }, 'لغة من غير نص ترجع للعربي');
  assert.equal(announcementOf(s, 'ar', 'مرحبا'), null, 'اتقفل في الجلسة');
  assert.equal(announcementOf({ announcement: { active: false, text: { ar: 'x' } } }, 'ar', null), null);
  assert.equal(announcementOf({}, 'ar', null), null);
  assert.equal(announcementOf({ announcement: { active: true, kind: 'x', text: { ar: 'a' } } }, 'ar', null).kind, 'info');
  assert.deepEqual(settingsFromRows([{ k: 'announcement', v: { a: 1 } }, null, { k: 'contact', v: 2 }]), { announcement: { a: 1 }, contact: 2 });
  assert.deepEqual(settingsFromRows(null), {});
});

/* بنركّب نفس HTML اللي الـ template بتاع ShellAccount بيطلّعه من الموديل، ونقارنه بـ KU.avatar الحقيقي */
test('الأفاتار: الموديل بيطلّع نفس HTML بتاع KU.avatar في core.js', () => {
  const KU = loadKU();
  const esc = KU.esc;
  const render = (m) => (m.img
    ? '<span class="av" style="' + m.base + '"><img src="' + m.img + '" alt="" loading="lazy"></span>'
    : '<span class="av" style="' + m.style + '" aria-hidden="true">' + esc(m.initials) + (m.icon ? KU.icon('user') : '') + '</span>');
  const cases = [
    [{ name: 'أحمد علي', avatar: '' }, 34], [{ name: 'Sara' }, 34], [{ name: '' }, 34], [{}, 40], [undefined, undefined],
    [{ name: 'Zed Q', avatar: 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg' }, 34],
    [{ name: 'X', avatar: 'https://evil.test/a.jpg' }, 34], [{ name: 'a<b>', avatar: 'data:image/png;base64,AAAA' }, 20], [{ display_name: 'مها' }, 64]
  ];
  for (const [p, size] of cases) assert.equal(render(avatarModel(p, size)), KU.avatar(p, size), JSON.stringify(p));
  for (const u of ['', null, 'https://res.cloudinary.com/x/y.png', 'javascript:alert(1)', 'data:image/svg+xml;base64,AA']) assert.equal(safeImg(u), KU.img(u), String(u));
});

test('settingsDiff: بيرجّع المفاتيح المختلفة بس', () => {
  assert.deepEqual(settingsDiff({ theme: 'dark', fontScale: 1 }, { theme: 'auto', fontScale: 1 }), { theme: 'dark' });
  assert.deepEqual(settingsDiff({ theme: 'dark' }, { theme: 'dark' }), {});
});
