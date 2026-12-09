/* اختبارات المكتبة المجانية: المنطق (فلترة/arg/روابط) على بيانات data.js و catalog.js الحقيقية، + مطابقة الـ classes والـ ids للأصل.
   ملاحظة: ملفات .vue نفسها ما بتتشغّلش في node:test (محتاجة Vite)، فالمنطق متفصول في components/library/libraryFilter.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyArg, filterFree, coverSrc, freeLink } from '../src/components/library/libraryFilter.js';

/* catalog.js القديم محتاج window و I18N و t و tn: نوفّرها قبل ما نحمّل الملفين الأصليين (نفس اللي بيعمله legacyGlobals.js) */
globalThis.window = globalThis;
globalThis.I18N = { lang: 'ar' };
globalThis.t = (k) => k;
globalThis.tn = (k, n) => k + ':' + n;
await import('../../data.js');
await import('../../catalog.js');
const KBK = globalThis.KBK;
const ids = (rows) => rows.map((b) => b[0]);

test('البيانات الحقيقية اتحمّلت: كل الكتب بتظهر من غير فلتر', () => {
  assert.ok(KBK.FREE.length >= 20);
  assert.deepEqual(ids(filterFree(KBK, '', '')), ids(KBK.FREE));
});

test('فلتر التصنيف', () => {
  assert.deepEqual(ids(filterFree(KBK, 'kids', '')), [20, 26, 29]);
  assert.deepEqual(filterFree(KBK, 'faith', ''), []); // تصنيف مفيهوش كتب مجانية
});

test('البحث: عنوان ومؤلف، وكبير/صغير ما يفرقش، والمسافات الزايدة بتتشال قبل ما توصل (trim في الكومبوننت)', () => {
  assert.deepEqual(ids(filterFree(KBK, '', 'دراكيولا')), [14]);
  assert.deepEqual(ids(filterFree(KBK, '', 'جين أوستن')), [11, 12]);
  assert.deepEqual(filterFree(KBK, '', 'zzzz-مفيش'), []);
});

test('البحث بيتبع لغة الواجهة (العنوان الإنجليزي بيتلاقي لما اللغة en بس)', () => {
  globalThis.I18N.lang = 'ar';
  assert.deepEqual(filterFree(KBK, '', 'dracula'), []);
  globalThis.I18N.lang = 'en';
  assert.deepEqual(ids(filterFree(KBK, '', 'DRACULA')), [14]);
  assert.equal(KBK.byKey('f14').title, 'Dracula');
  globalThis.I18N.lang = 'ar';
});

test('تصنيف + بحث مع بعض', () => {
  assert.deepEqual(ids(filterFree(KBK, 'kids', 'توين')), [26]);
  assert.deepEqual(filterFree(KBK, 'hist', 'دراكيولا'), []);
});

test('applyArg: cat: / كلمة بحث / من غير arg (الحالة بتفضل)', () => {
  assert.deepEqual(applyArg({ cat: 'sci', q: 'x' }, 'cat:nov'), { cat: 'nov', q: '' });
  assert.deepEqual(applyArg({ cat: 'sci', q: 'x' }, 'سوير'), { cat: '', q: 'سوير' });
  const cur = { cat: 'sci', q: 'x' };
  assert.equal(applyArg(cur, ''), cur);
  assert.equal(applyArg(cur, undefined), cur);
});

test('روابط الأغلفة بتتثبّت على الجذر، والكاملة زي ما هي', () => {
  assert.equal(coverSrc('covers/f11.jpg'), '/covers/f11.jpg');
  assert.equal(coverSrc('covers/f11.jpg', '/app/'), '/app/covers/f11.jpg');
  assert.equal(coverSrc('https://archive.org/x.jpg'), 'https://archive.org/x.jpg');
  assert.equal(coverSrc('/covers/a.jpg'), '/covers/a.jpg');
  assert.equal(coverSrc(''), '');
});

test('رابط الزرار: بيتقرا عندنا = /read/ID، وإلا المصدر الخارجي', () => {
  assert.deepEqual(freeLink(KBK, 11), { to: '/read/11', external: false });
  const ext = freeLink(KBK, 1); // كليلة ودمنة: المصدر archive.org
  assert.equal(ext.external, true); assert.match(ext.to, /^https:\/\//);
  assert.deepEqual(freeLink(KBK, 99999), { to: '/library', external: false });
});

/* ---- مطابقة الأصل: كل class و id في كود المكتبة القديم موجود في ملفات Vue ---- */
const rd = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const vue = ['../src/views/Library.vue', '../src/components/library/BookCard.vue', '../src/components/library/BookCover.vue'].map(rd).join('\n');
const app = rd('../../app.js'), core = rd('../../core.js');
const legacy = app.slice(app.indexOf('function freeCard'), app.indexOf('function pageBook')) + core.slice(core.indexOf('function coverBox'), core.indexOf('window.KU ='));

test('مطابقة الأصل: كل ids الأصل موجودة', () => {
  const found = [...legacy.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(found.includes('lq') && found.includes('lchips') && found.includes('lgrid') && found.includes('lres'));
  for (const id of found) assert.ok(vue.includes('id="' + id + '"'), 'ناقص id: ' + id);
});

test('مطابقة الأصل: كل classes الأصل موجودة', () => {
  const toks = new Set();
  for (const m of legacy.matchAll(/\bclass="([^"'+]+)/g)) m[1].split(/\s+/).filter(Boolean).forEach((c) => toks.add(c));
  assert.ok(toks.has('card') && toks.has('chip') && toks.has('cover') && toks.has('ct'));
  toks.add('nocover');
  for (const c of toks) assert.ok(new RegExp('(class="[^"]*|[\\s{\'"])' + c + '(?=[\\s"\'}:])').test(vue), 'ناقص class: ' + c);
});

test('قواعد المشروع: من غير <style> ولا CDN ولا inline script ولا v-html ولا API call، وملفات CSS الأصلية متستورَدة', () => {
  const lib = rd('../src/views/Library.vue');
  for (const f of [lib, vue]) {
    assert.ok(!/<style/i.test(f), '<style');
    assert.ok(!/<script[^>]*\ssrc=/i.test(f), 'script src');
    assert.ok(!/v-html|innerHTML/.test(f), 'v-html');
    assert.ok(!/fetch\(|axios|https?:\/\/(cdn|unpkg|cdnjs|fonts)/i.test(f), 'network/CDN');
  }
  for (const css of ['app.css', 'shop.css', 'ui.css']) assert.ok(!lib.includes(css), 'الـ CSS بيتحقن من الـ shell، مبيتستوردش هنا: ' + css);
});
