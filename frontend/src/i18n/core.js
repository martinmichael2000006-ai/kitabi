/* كتابي: نظام اللغات (عربي / English / Français): نفس منطق ../i18n.js بالظبط (الـ fallback، الجمع، التنسيق، الاتجاه، مفتاح klang)،
   متحوّل لـ factory من غير window. القواميس هي ملفات ../lang/*.js الأصلية (بيحوّلها legacyPlugin وقت الـ build).
   track: دالة اختيارية بتتنادى مع كل ترجمة عشان Vue يعرف يعيد الرسم لما اللغة تتغيّر. */
export const LANGS = {
  ar: { name: 'العربية', short: 'ع', dir: 'rtl', locale: 'ar-EG-u-nu-latn' },
  en: { name: 'English', short: 'EN', dir: 'ltr', locale: 'en-US' },
  fr: { name: 'Français', short: 'FR', dir: 'ltr', locale: 'fr-FR' }
};

export function createI18n({ dicts: initial = {}, track = null, win = globalThis } = {}) {
  const dicts = { ar: {}, en: {}, fr: {} };
  const subs = [];
  const warned = {};
  let cur = 'ar';

  const store = () => { try { return win.localStorage; } catch (e) { return null; } };
  const doc = () => win.document || null;

  function add(lang, obj) { const d = dicts[lang] || (dicts[lang] = {}); for (const k in obj) d[k] = obj[k]; }
  for (const l in initial) add(l, initial[l]);

  function raw(k) {
    if (track) track();
    let s = dicts[cur][k];
    if (s == null && cur !== 'en') s = dicts.en[k];
    if (s == null) s = dicts.ar[k];
    if (s == null) { if (!warned[k]) { warned[k] = 1; try { console.warn('[i18n] missing key:', k); } catch (e) { } } return k; }
    return s;
  }
  function fmt(s, v) {
    if (!v) return s;
    return s.replace(/\{(\w+)\}/g, (m, n) => (v[n] == null ? m : v[n]));
  }
  function t(k, v) { return fmt(raw(k), v); }
  /* جمع: بيدوّر على k.one / k.two / k.few / k.many / k.other حسب اللغة */
  function tn(k, n, v) {
    if (track) track();
    let cat;
    try { cat = new Intl.PluralRules(LANGS[cur].locale).select(Math.abs(n)); } catch (e) { cat = n === 1 ? 'one' : 'other'; }
    const d = dicts[cur];
    let key = k + '.' + cat;
    if (d[key] == null) key = k + '.other';
    const vars = { n: num(n) };
    if (v) for (const x in v) vars[x] = v[x];
    return fmt(raw(key), vars);
  }
  function num(n, opt) { try { return new Intl.NumberFormat(LANGS[cur].locale, opt).format(n); } catch (e) { return String(n); } }
  function date(iso, opt) { try { return new Date(iso).toLocaleString(LANGS[cur].locale, opt || { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(iso || ''); } }
  function ago(iso) {
    const d = new Date(iso).getTime(); if (!d) return '';
    const s = Math.round((d - Date.now()) / 1000), a = Math.abs(s);
    try {
      const rtf = new Intl.RelativeTimeFormat(LANGS[cur].locale, { numeric: 'auto' });
      if (a < 45) return t('time.now');
      if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
      if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
      if (a < 2592000) return rtf.format(Math.round(s / 86400), 'day');
      return date(iso, { dateStyle: 'medium' });
    } catch (e) { return date(iso); }
  }

  /* بيظبط: اللغة الحالية، klang في localStorage، <html lang dir>، عنوان الصفحة ووصفها، وبينادي المشتركين (إلا لو silent) */
  function setLang(l, silent) {
    if (!LANGS[l]) l = 'ar';
    cur = l;
    try { const s = store(); if (s) s.setItem('klang', l); } catch (e) { }
    const d = doc();
    if (d) {
      const h = d.documentElement; h.lang = l; h.dir = LANGS[l].dir;
      d.title = t('meta.title');
      const md = d.querySelector && d.querySelector('meta[name=description]'); if (md) md.setAttribute('content', t('meta.desc'));
    }
    if (!silent) subs.slice().forEach((f) => { try { f(l); } catch (e) { console.error(e); } });
  }
  function detect() {
    let s = null; try { const st = store(); s = st && st.getItem('klang'); } catch (e) { }
    if (s && LANGS[s]) return s;
    const n = String((win.navigator && win.navigator.language) || 'ar').slice(0, 2).toLowerCase();
    return LANGS[n] ? n : 'ar';
  }

  return {
    LANGS, add, t, tn, num, date, ago, setLang, detect,
    get lang() { if (track) track(); return cur; },
    get dir() { if (track) track(); return LANGS[cur].dir; },
    get locale() { return LANGS[cur].locale; },
    onChange(f) { subs.push(f); return () => { const i = subs.indexOf(f); if (i > -1) subs.splice(i, 1); }; },
    has: (k) => dicts[cur][k] != null || dicts.ar[k] != null
  };
}
