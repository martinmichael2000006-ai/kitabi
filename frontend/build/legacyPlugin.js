/* كتابي: بلجن Vite بيربط الواجهة الجديدة بملفات الواجهة القديمة من غير نسخ (مصدر واحد للحقيقة أثناء الانتقال):
   1) virtual:kitabi-lang  ← بيحوّل lang/ar.js و en.js و fr.js الأصلية (اللي بتنادي I18N.add) لـ ES module وقت الـ build، من غير eval وقت التشغيل (CSP).
   2) /config.js و /theme-init.js ← بيتقدّموا من الفولدر القديم في dev وبيتنسخوا في dist كما هم. */
import fs from 'node:fs';
import path from 'node:path';

const VIRTUAL = 'virtual:kitabi-lang';
const RESOLVED = '\0' + VIRTUAL;
const LANGS = ['ar', 'en', 'fr'];
const STATIC = ['config.js', 'theme-init.js'];
/* نفس سياسة ../index.html بالظبط. بتتحط في الـ build بس: في dev الـ Vite بيحقن <style> و HMR وده كان هيتمنع بيها */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self' https://*.supabase.co https://kitabi-api.onrender.com wss://kitabi-api.onrender.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'";

/* الملف الأصلي بيعتمد على global اسمه I18N بس. بنلفّه بنسخة مصغّرة منه بتجمع القواميس. */
export function transformLang(src) {
  return 'const __d = {};\n' +
    'const I18N = { add(l, o) { const d = __d[l] || (__d[l] = {}); for (const k in o) d[k] = o[k]; } };\n' +
    src + '\nexport default __d;\n';
}

export function kitabiLegacy({ legacyDir } = {}) {
  const root = path.resolve(legacyDir || process.env.KITABI_LEGACY_DIR || '..');
  const file = (...p) => path.join(root, ...p);
  return {
    name: 'kitabi-legacy',
    buildStart() {
      for (const f of ['config.js', 'theme-init.js', ...LANGS.map((l) => 'lang/' + l + '.js')]) {
        if (!fs.existsSync(file(f))) this.error('kitabi-legacy: مش لاقي ' + file(f) + '. اظبط KITABI_LEGACY_DIR لو فولدر الواجهة القديمة مش في ../');
      }
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        return html.replace('<!--CSP-->', ctx && ctx.server ? '' : '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">');
      }
    },
    resolveId(id) { return id === VIRTUAL ? RESOLVED : null; },
    load(id) {
      if (id !== RESOLVED) return null;
      const parts = LANGS.map((l) => {
        const f = file('lang', l + '.js');
        this.addWatchFile(f);
        // كل لغة في دالة لوحدها عشان متتصادمش أسماء المتغيرات الداخلية
        const body = transformLang(fs.readFileSync(f, 'utf8')).replace(/export default __d;\s*$/, 'return __d;');
        return 'const ' + l + ' = (() => {\n' + body + '})().' + l + ' || {};';
      });
      return parts.join('\n') + '\nexport default { ' + LANGS.join(', ') + ' };\n';
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = STATIC.find((f) => (req.url || '').split('?')[0] === '/' + f);
        if (!name) return next();
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(fs.readFileSync(file(name)));
      });
    },
    generateBundle() {
      for (const name of STATIC) this.emitFile({ type: 'asset', fileName: name, source: fs.readFileSync(file(name)) });
    }
  };
}
