/* كتابي: بلجن Vite بيحط الواجهة القديمة (legacy) في dist بايت بايت من غير أي تعديل، عشان تفضل شغّالة بنفس الشكل بالظبط.

   اللي بيتنسخ (من الفولدر القديم = جذر المشروع، أو KITABI_LEGACY_DIR):
     - index.html القديم ← dist/legacy.html (الاسم الوحيد اللي بيتغيّر، والمحتوى نفسه بالبايت). dist/index.html يفضل بتاع Vue.
       الروابط النسبية جواه (app.css, app.js, lib/...) بتتحل من جذر dist زي ما هي، لأن legacy.html قاعد في الجذر جنبهم.
     - كل ملف CSS/JS بيشاور عليه index.html القديم (<script src> و<link href> النسبية)، فلو اتضاف ملف جديد هناك بيتنسخ لوحده.
     - فولدرات lang/ lib/ covers/ books/ كاملة.
     - privacy.html terms.html legal.css check.html check.js.
   config.js و theme-init.js: بلجن legacyPlugin.js بيطلّعهم في dist، وهنا بنتأكد إنهم نفس البايتات بالظبط (من غير ما نكتب فوقهم).

   على Cloudflare Pages: /legacy بيفتح legacy.html (Pages بيشيل .html من الرابط)، والـ hash (#community, #sell, #profile, #read/12) بيروح للراوتر القديم زي ما هو. */
import fs from 'node:fs';
import path from 'node:path';

export const LEGACY_ENTRY = 'legacy.html';
export const LEGACY_DIRS = ['lang', 'lib', 'covers', 'books'];
export const LEGACY_EXTRA = ['privacy.html', 'terms.html', 'legal.css', 'check.html', 'check.js'];

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.gif': 'image/gif', '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg'
};

/* الروابط المحلية (نسبية، من غير بروتوكول ولا / في الأول) في <script src> و<link href> داخل HTML */
export function legacyRefs(html) {
  const out = new Set();
  const take = (re) => {
    for (const m of html.matchAll(re)) {
      const raw = m[1].trim().split(/[?#]/)[0];
      if (!raw || /^([a-z][a-z0-9+.-]*:|\/)/i.test(raw)) continue; // https: data: // /abs
      out.add(raw.replace(/^\.\//, ''));
    }
  };
  take(/<script\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi);
  take(/<link\b[^>]*?\shref\s*=\s*["']([^"']+)["']/gi);
  return [...out];
}

function walk(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, base), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(dir, rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

/* بيرجّع { files: [{from, to}] (مسارات نسبية بـ /)، missing: [...] }. from نسبة للفولدر القديم، to نسبة لـ dist */
export function legacyManifest(root, { entry = LEGACY_ENTRY } = {}) {
  const exists = (p) => fs.existsSync(path.join(root, p)) && fs.statSync(path.join(root, p)).isFile();
  const map = new Map(); // to -> from
  const missing = [];
  const add = (from, to = from) => { if (exists(from)) map.set(to, from); else missing.push(from); };

  add('index.html', entry);
  const htmls = ['index.html', ...LEGACY_EXTRA.filter((f) => f.endsWith('.html'))];
  const refs = new Set(LEGACY_EXTRA);
  for (const h of htmls) {
    if (!exists(h)) continue;
    for (const r of legacyRefs(fs.readFileSync(path.join(root, h), 'utf8'))) refs.add(r);
  }
  for (const r of [...refs].sort()) {
    if (LEGACY_DIRS.some((d) => r.startsWith(d + '/'))) continue; // الفولدرات بتتنسخ كاملة تحت
    add(r);
  }
  for (const d of LEGACY_DIRS) {
    if (!fs.existsSync(path.join(root, d))) { missing.push(d + '/'); continue; }
    for (const f of walk(root, d)) add(f);
  }
  return { files: [...map].map(([to, from]) => ({ from, to })), missing };
}

export function kitabiLegacyStatic({ legacyDir, entry = LEGACY_ENTRY } = {}) {
  const root = path.resolve(legacyDir || process.env.KITABI_LEGACY_DIR || '..');
  let cfg;
  return {
    name: 'kitabi-legacy-static',
    configResolved(c) { cfg = c; },
    buildStart() {
      const { missing } = legacyManifest(root, { entry });
      if (missing.length) this.error('kitabi-legacy-static: ملفات الواجهة القديمة ناقصة في ' + root + ': ' + missing.join(', ') + '. اظبط KITABI_LEGACY_DIR لو الفولدر القديم مش في ../');
    },
    writeBundle(opts) {
      const outDir = path.resolve(opts.dir || cfg.build.outDir);
      const { files } = legacyManifest(root, { entry });
      let copied = 0, same = 0, bytes = 0;
      for (const { from, to } of files) {
        const src = path.join(root, from), dest = path.join(outDir, to);
        if (fs.existsSync(dest)) {
          // config.js و theme-init.js بيطلعوا من legacyPlugin.js. لازم يطابقوا الأصل بالبايت، وإلا نوقف الـ build بدل ما نكتب فوقهم بصمت
          if (Buffer.compare(fs.readFileSync(src), fs.readFileSync(dest)) !== 0) this.error('kitabi-legacy-static: ' + to + ' موجود في dist وبيختلف عن ' + src);
          same++; continue;
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
        copied++; bytes += fs.statSync(dest).size;
      }
      cfg.logger.info('kitabi-legacy-static: ' + copied + ' ملف اتنسخ (' + (bytes / 1048576).toFixed(1) + ' MB)، ' + same + ' موجودين أصلًا بنفس البايتات، المدخل القديم = ' + entry);
    },
    configureServer(server) {
      // في dev: نفس الخريطة (legacy.html والملفات القديمة) من غير ما نكتب أي حاجة على الديسك
      const { files } = legacyManifest(root, { entry });
      const byUrl = new Map(files.map((f) => ['/' + f.to, f.from]));
      byUrl.set('/legacy', 'index.html');
      server.middlewares.use((req, res, next) => {
        let p = (req.url || '').split('?')[0];
        try { p = decodeURIComponent(p); } catch { return next(); }
        const from = byUrl.get(p);
        if (!from) return next();
        const file = path.join(root, from);
        if (!file.startsWith(root + path.sep)) return next();
        res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        fs.createReadStream(file).pipe(res);
      });
    }
  };
}
