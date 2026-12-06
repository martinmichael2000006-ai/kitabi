import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { transformLang } from '../build/legacyPlugin.js';
import { createI18n, LANGS } from '../src/i18n/core.js';
import { fakeWin } from './helpers.js';

const LANG_DIR = path.resolve(process.env.KITABI_LEGACY_DIR || '..', 'lang');
async function loadDict(l) {
  const code = transformLang(fs.readFileSync(path.join(LANG_DIR, l + '.js'), 'utf8'));
  const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  return mod.default[l];
}

test('ملفات lang/ الأصلية بتتحوّل من غير أي تعديل عليها وبتطلع قواميس كاملة', async () => {
  const d = {};
  for (const l of ['ar', 'en', 'fr']) { d[l] = await loadDict(l); assert.ok(Object.keys(d[l]).length > 500, l + ' فيها مفاتيح كتير'); }
  for (const k of ['meta.title', 'auth.err.invalid', 'err.network', 'common.save']) for (const l of ['ar', 'en', 'fr']) assert.ok(d[l][k], l + ' ناقصها ' + k);
  // البلوك التاني (I18N.add اللي في آخر الملف) اتدمج مش اتمسح
  assert.ok(d.ar['adm.f.dateErr'] && d.en['adm.f.dateErr'] && d.fr['adm.f.dateErr']);
});

test('الملف الأصلي ما اتغيّرش (الانتقال بدون لمس القديم)', () => {
  const src = fs.readFileSync(path.join(LANG_DIR, 'ar.js'), 'utf8');
  assert.match(src, /^\/\* كتابي: القاموس العربي/);
});

test('i18n: fallback، الجمع، التنسيق، الاتجاه، klang', async () => {
  const dicts = { ar: await loadDict('ar'), en: await loadDict('en'), fr: await loadDict('fr') };
  const win = fakeWin();
  win.document = { documentElement: {}, title: '', querySelector: () => null };
  const i = createI18n({ dicts, win });

  assert.equal(i.detect(), 'ar');
  i.setLang('en'); assert.equal(win.document.documentElement.dir, 'ltr'); assert.equal(win.localStorage.getItem('klang'), 'en');
  assert.equal(win.document.title, dicts.en['meta.title']);
  i.setLang('ar'); assert.equal(win.document.documentElement.dir, 'rtl'); assert.equal(win.document.documentElement.lang, 'ar');
  i.setLang('fr'); assert.equal(i.detect(), 'fr'); assert.equal(i.lang, 'fr');
  i.setLang('xx'); assert.equal(i.lang, 'ar', 'لغة مش معروفة ترجع للعربي');

  // مفتاح ناقص بيرجع نفسه، ومتغيّرات {n}
  assert.equal(i.t('no.such.key'), 'no.such.key');
  i.setLang('ar');
  assert.equal(i.tn('count.books', 1), dicts.ar['count.books.one']);
  assert.equal(i.tn('count.books', 2), dicts.ar['count.books.two']);
  assert.match(i.tn('count.books', 5), /5|٥/);
  i.setLang('en'); assert.ok(i.tn('count.books', 3).includes('3'));

  // المشتركين
  let got = null; const off = i.onChange((l) => { got = l; });
  i.setLang('fr'); assert.equal(got, 'fr'); off(); got = null; i.setLang('en'); assert.equal(got, null);
  i.setLang('ar', true);
});

test('detect بيحترم لغة المتصفح لما مفيش klang', () => {
  const win = fakeWin(); win.navigator.language = 'fr-FR';
  assert.equal(createI18n({ win }).detect(), 'fr');
  win.navigator.language = 'de-DE';
  assert.equal(createI18n({ win }).detect(), 'ar');
  assert.deepEqual(Object.keys(LANGS), ['ar', 'en', 'fr']);
});

test('بلجن Vite: الموديول الافتراضي virtual:kitabi-lang بيطلع {ar,en,fr} كاملين', async () => {
  const { kitabiLegacy } = await import('../build/legacyPlugin.js');
  const p = kitabiLegacy({ legacyDir: path.resolve(LANG_DIR, '..') });
  assert.equal(p.resolveId('virtual:kitabi-lang'), '\0virtual:kitabi-lang');
  assert.equal(p.resolveId('other'), null);
  const watched = [];
  const code = p.load.call({ addWatchFile: (f) => watched.push(f) }, '\0virtual:kitabi-lang');
  assert.equal(watched.length, 3);
  const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  for (const l of ['ar', 'en', 'fr']) assert.ok(Object.keys(mod.default[l]).length > 500, l);
  assert.equal(mod.default.ar['common.save'], (await loadDict('ar'))['common.save']);
});
