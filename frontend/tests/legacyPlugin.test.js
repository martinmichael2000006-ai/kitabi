import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { kitabiLegacy, STATIC, LEGACY_JS, LEGACY_CSS, legacyCssTags } from '../build/legacyPlugin.js';

const ROOT = path.resolve(process.env.KITABI_LEGACY_DIR || '..');
const indexHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const legacyIndex = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

test('كل ملفات الـ runtime والـ CSS القديمة موجودة في الجذر (بتتقدّم من هناك من غير نسخ)', () => {
  for (const f of STATIC) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('الـ CSS: نفس ملفات ../index.html بنفس الترتيب، والـ marker بيتبدّل في build وdev', () => {
  const fromLegacy = [...legacyIndex.matchAll(/<link rel="stylesheet" href="((?:app|shop|ui)\.css|lib\/page-flip\.css)">/g)].map((m) => m[1]);
  assert.deepEqual(LEGACY_CSS, fromLegacy);
  assert.ok(indexHtml.includes('<!--LEGACY-CSS-->'));
  assert.ok(!/<link[^>]*href="\/?(app|shop|ui)\.css"/.test(indexHtml), 'Vite كان هيحاول يعمل bundle لـ <link> مكتوب مباشرة');
  const h = kitabiLegacy().transformIndexHtml.handler;
  for (const ctx of [{}, { server: {} }]) {
    const out = h(indexHtml, ctx);
    assert.ok(!out.includes('<!--LEGACY-CSS-->') && !out.includes('<!--CSP-->'));
    assert.ok(out.includes(legacyCssTags()));
  }
  assert.ok(h(indexHtml, {}).includes('Content-Security-Policy'));
  assert.ok(!h(indexHtml, { server: {} }).includes('Content-Security-Policy'), 'dev من غير CSP');
});

test('index.html: scripts القديمة بترتيب ../index.html، قبل main.js، من غير inline ولا CDN', () => {
  const srcs = [...indexHtml.matchAll(/<script\b([^>]*)>/g)].map((m) => ({ attrs: m[1], src: (m[1].match(/src="([^"]+)"/) || [])[1] }));
  for (const s of srcs) { assert.ok(s.src, 'inline script: ' + s.attrs); assert.ok(s.src.startsWith('/'), 'مش من الجذر: ' + s.src); }
  const order = srcs.map((s) => s.src);
  const want = LEGACY_JS.map((f) => '/' + f);
  const pos = want.map((f) => order.indexOf(f));
  assert.ok(pos.every((i) => i >= 0), 'ناقص script: ' + want.filter((f, i) => pos[i] < 0));
  assert.deepEqual(pos, [...pos].sort((a, b) => a - b), 'ترتيب غلط');
  assert.ok(order.indexOf('/src/main.js') > pos.at(-1), 'main.js لازم يجي بعدهم');
  for (const s of srcs.filter((x) => want.includes(x.src))) assert.match(s.attrs, /\bdefer\b/, s.src);
  // نفس الترتيب النسبي في ../index.html الأصلي
  const lo = [...legacyIndex.matchAll(/<script src="([^"]+)"/g)].map((m) => '/' + m[1]);
  const rel = want.map((f) => lo.indexOf(f));
  assert.deepEqual(rel, [...rel].sort((a, b) => a - b));
  assert.ok(!/https?:\/\/(?!fonts\.g)/.test(indexHtml.replace(/<!--[\s\S]*?-->/g, '')), 'CDN');
});
