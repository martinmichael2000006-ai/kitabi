/* كتابي: فحص dist بعد الـ build (بيشتغل لوحده بعد `npm run build` عن طريق postbuild، ويتشغّل يدوي بـ `npm run check:dist`).
   لو أي فحص فشل بيرجّع exit 1، فالنشر على Cloudflare Pages بيقف بدل ما ينزل موقع مكسور.
   بيتأكد من:
     1) كل ملفات الواجهة القديمة في dist وبنفس البايتات بالظبط (sha256) من الأصل. legacy.html = index.html القديم.
     2) _headers فيه CSP صارمة (script-src 'self' بس، من غير unsafe-inline/unsafe-eval، object-src 'none').
     3) الـ <meta> CSP في dist/index.html (Vue) وdist/legacy.html نفس سياسة _headers (غير frame-ancestors وupgrade-insecure-requests اللي ملهمش معنى في الـ meta).
     4) dist/index.html من غير سكريبت/ستايل inline، وكل ملفاته المحلية موجودة، والـ bundle من غير eval / new Function.
     5) لو API_URL في config.js مش فاضي: دومينه (https و wss) لازم يكون في connect-src.
     6) _redirects: كل وجهة محلية موجودة في dist، ومفيش 404.html (وجوده بيعطّل SPA fallback بتاع Pages). */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { legacyManifest, LEGACY_ENTRY } from './legacyStatic.js';

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const META_ONLY_IGNORED = new Set(['frame-ancestors', 'upgrade-insecure-requests']); // مش مدعومين في <meta>

export function parseCsp(str) {
  const m = new Map();
  for (const part of String(str || '').split(';')) {
    const t = part.trim().split(/\s+/).filter(Boolean);
    if (t.length) m.set(t[0].toLowerCase(), t.slice(1).sort());
  }
  return m;
}

/* أول Content-Security-Policy تحت أي قاعدة في _headers */
export function headersCsp(text) {
  const m = /^[ \t]+Content-Security-Policy:[ \t]*(.+)$/im.exec(text);
  return m ? m[1].trim() : '';
}

export function metaCsp(html) {
  const tag = /<meta\b[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/i.exec(html);
  if (!tag) return '';
  const c = /\scontent\s*=\s*"([^"]*)"/i.exec(tag[0]) || /\scontent\s*=\s*'([^']*)'/i.exec(tag[0]);
  return c ? c[1] : '';
}

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function checkDist({ dist, legacyRoot }) {
  const res = [];
  const ok = (name, detail = '') => res.push({ ok: true, name, detail });
  const bad = (name, detail) => res.push({ ok: false, name, detail });
  const rd = (f) => (fs.existsSync(path.join(dist, f)) ? fs.readFileSync(path.join(dist, f), 'utf8') : null);

  // 1) الواجهة القديمة بالبايت
  const { files, missing } = legacyManifest(legacyRoot);
  if (missing.length) bad('legacy: ملفات المصدر ناقصة', missing.join(', '));
  const lost = [], diff = [];
  for (const { from, to } of files) {
    const d = path.join(dist, to);
    if (!fs.existsSync(d)) lost.push(to);
    else if (sha(d) !== sha(path.join(legacyRoot, from))) diff.push(to);
  }
  if (!missing.length && !lost.length && !diff.length) ok('legacy: ' + files.length + ' ملف في dist بنفس البايتات بالظبط (legacy.html = index.html القديم)');
  else {
    if (lost.length) bad('legacy: ملفات مش في dist', lost.slice(0, 8).join(', ') + (lost.length > 8 ? ' … +' + (lost.length - 8) : ''));
    if (diff.length) bad('legacy: ملفات بتختلف عن الأصل', diff.slice(0, 8).join(', '));
  }
  if (!fs.existsSync(path.join(dist, LEGACY_ENTRY))) bad('legacy: ' + LEGACY_ENTRY + ' مش موجود');

  // 2) _headers
  const headers = rd('_headers');
  const hcsp = headers ? headersCsp(headers) : '';
  const H = parseCsp(hcsp);
  if (!headers) bad('_headers: مش موجود في dist', 'حطه في frontend/public/_headers');
  else if (!hcsp) bad('_headers: مفيش Content-Security-Policy');
  else {
    const problems = [];
    if (!same(H.get('script-src') || [], ["'self'"])) problems.push("script-src لازم يكون 'self' بس");
    for (const d of ['default-src', 'script-src']) if ((H.get(d) || []).some((s) => /^'unsafe-(inline|eval)'$/.test(s))) problems.push(d + ' فيه unsafe-inline/unsafe-eval');
    if (!same(H.get('object-src') || [], ["'none'"])) problems.push("object-src لازم 'none'");
    if (!H.has('default-src')) problems.push('مفيش default-src');
    problems.length ? bad('_headers: CSP صارمة', problems.join(' | ')) : ok("_headers: CSP صارمة (script-src 'self' بس، object-src 'none'، من غير unsafe-*)");
  }

  // 3) <meta> CSP نفس سياسة _headers
  for (const f of ['index.html', LEGACY_ENTRY]) {
    const html = rd(f);
    if (html == null) continue;
    const M = parseCsp(metaCsp(html));
    if (!M.size) { bad(f + ': مفيش <meta> CSP'); continue; }
    const diffs = [];
    for (const [k, v] of H) if (!META_ONLY_IGNORED.has(k) && !same(v, M.get(k) || [])) diffs.push(k);
    for (const k of M.keys()) if (!H.has(k)) diffs.push(k + ' (زيادة في الـ meta)');
    diffs.length ? bad(f + ': <meta> CSP بيختلف عن _headers', diffs.join(', ')) : ok(f + ': <meta> CSP = سياسة _headers');
  }

  // 4) dist/index.html + الـ bundle
  const idx = rd('index.html');
  if (idx == null) bad('index.html: مش موجود في dist');
  else {
    const inline = [...idx.matchAll(/<script\b([^>]*)>/gi)].filter((m) => !/\ssrc\s*=/.test(m[1]));
    const styles = idx.match(/<style\b/gi) || [];
    inline.length || styles.length ? bad('index.html: سكريبت/ستايل inline (هتتمنع بالـ CSP)', inline.length + ' script، ' + styles.length + ' style') : ok('index.html: من غير سكريبت ولا ستايل inline');
    const dead = [];
    for (const m of idx.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
      const u = m[1].split(/[?#]/)[0];
      if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(u)) { if (/<script/i.test(m[0])) dead.push('سكريبت خارجي ' + u); continue; }
      if (!fs.existsSync(path.join(dist, u.replace(/^\//, '')))) dead.push(u);
    }
    dead.length ? bad('index.html: روابط مش موجودة/خارجية', dead.join(', ')) : ok('index.html: كل السكريبتات والـ CSS المحلية موجودة في dist');
  }
  const assets = path.join(dist, 'assets');
  const evals = fs.existsSync(assets) ? fs.readdirSync(assets).filter((f) => f.endsWith('.js') && /\bnew Function\(|\beval\(/.test(fs.readFileSync(path.join(assets, f), 'utf8'))) : [];
  evals.length ? bad('bundle: فيه eval/new Function (محتاج unsafe-eval)', evals.join(', ')) : ok('bundle: من غير eval ولا new Function');

  // 5) API_URL ضمن connect-src
  const cfg = rd('config.js') || '';
  const api = (/API_URL\s*:\s*["']([^"']*)["']/.exec(cfg) || [])[1] || '';
  if (!api) ok('config.js: API_URL فاضي (مفيش حاجة تتفحص في connect-src لسه)');
  else {
    let host = '';
    try { host = new URL(api).host; } catch { bad('config.js: API_URL مش رابط صحيح', api); }
    if (host) {
      const cs = H.get('connect-src') || [];
      const miss = ['https://' + host, 'wss://' + host].filter((s) => !cs.includes(s));
      miss.length ? bad('connect-src: دومين الـ API ناقص', miss.join(' و') + ' (حطهم في _headers و<meta> بتاع legacy وبلجن legacyPlugin.js)') : ok('connect-src: فيه دومين الـ API (' + host + ') https و wss');
    }
  }

  // 6) _redirects + SPA fallback
  const red = rd('_redirects');
  if (red == null) bad('_redirects: مش موجود في dist');
  else {
    const dead = [];
    for (const line of red.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const [, dest] = t.split(/\s+/);
      if (!dest || !dest.startsWith('/')) continue;
      const p = dest.split(/[?#]/)[0].replace(/\/+$/, '') || '/index.html';
      const f = path.join(dist, p);
      if (!(fs.existsSync(f) && fs.statSync(f).isFile()) && !fs.existsSync(f + '.html')) dead.push(t);
    }
    dead.length ? bad('_redirects: وجهات مش موجودة في dist', dead.join(' | ')) : ok('_redirects: كل الوجهات المحلية موجودة');
  }
  fs.existsSync(path.join(dist, '404.html')) ? bad('404.html موجود: بيعطّل SPA fallback بتاع Pages') : ok('مفيش 404.html (SPA fallback شغّال)');
  return res;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(process.argv[2] || 'dist');
  const legacyRoot = path.resolve(process.env.KITABI_LEGACY_DIR || '..');
  if (!fs.existsSync(dist)) { console.error('check:dist: مفيش ' + dist + '. شغّل npm run build الأول'); process.exit(2); }
  const r = checkDist({ dist, legacyRoot });
  for (const x of r) console.log((x.ok ? 'PASS  ' : 'FAIL  ') + x.name + (x.detail ? '\n      -> ' + x.detail : ''));
  const fails = r.filter((x) => !x.ok).length;
  console.log('\n' + (r.length - fails) + ' PASS / ' + fails + ' FAIL');
  process.exit(fails ? 1 : 0);
}
