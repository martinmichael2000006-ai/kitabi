/* كتابي: نظام اللغات (عربي / English / Français).
   الاستخدام: t('key', {name:'x'}) و tn('key', 3) للجمع. العناصر الثابتة في الـ HTML بتتترجم بـ data-i18n.
   القواميس في lang/ar.js و lang/en.js و lang/fr.js. */
(function () {
'use strict';
var LANGS = {
  ar: { name: 'العربية', short: 'ع', dir: 'rtl', locale: 'ar-EG-u-nu-latn' },
  en: { name: 'English', short: 'EN', dir: 'ltr', locale: 'en-US' },
  fr: { name: 'Français', short: 'FR', dir: 'ltr', locale: 'fr-FR' }
};
var dicts = { ar: {}, en: {}, fr: {} }, subs = [], cur = 'ar', warned = {};

function add(lang, obj) { var d = dicts[lang] || (dicts[lang] = {}); for (var k in obj) d[k] = obj[k]; }
function raw(k) {
  var s = dicts[cur][k];
  if (s == null && cur !== 'en') s = dicts.en[k];
  if (s == null) s = dicts.ar[k];
  if (s == null) { if (!warned[k]) { warned[k] = 1; try { console.warn('[i18n] missing key:', k); } catch (e) { } } return k; }
  return s;
}
function fmt(s, v) {
  if (!v) return s;
  return s.replace(/\{(\w+)\}/g, function (m, n) { return v[n] == null ? m : v[n]; });
}
function t(k, v) { return fmt(raw(k), v); }
/* جمع: بيدوّر على k.one / k.two / k.few / k.many / k.other حسب اللغة */
function tn(k, n, v) {
  var cat = 'other';
  try { cat = new Intl.PluralRules(LANGS[cur].locale).select(Math.abs(n)); } catch (e) { cat = n === 1 ? 'one' : 'other'; }
  var d = dicts[cur], key = k + '.' + cat;
  if (d[key] == null) key = k + '.other';
  var vars = { n: num(n) }; if (v) for (var x in v) vars[x] = v[x];
  return fmt(raw(key), vars);
}
function num(n, opt) { try { return new Intl.NumberFormat(LANGS[cur].locale, opt).format(n); } catch (e) { return String(n); } }
function date(iso, opt) { try { return new Date(iso).toLocaleString(LANGS[cur].locale, opt || { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(iso || ''); } }
function ago(iso) {
  var d = new Date(iso).getTime(); if (!d) return '';
  var s = Math.round((d - Date.now()) / 1000), a = Math.abs(s);
  try {
    var rtf = new Intl.RelativeTimeFormat(LANGS[cur].locale, { numeric: 'auto' });
    if (a < 45) return t('time.now');
    if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
    if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
    if (a < 2592000) return rtf.format(Math.round(s / 86400), 'day');
    return date(iso, { dateStyle: 'medium' });
  } catch (e) { return date(iso); }
}

function apply(root) {
  root = root || document;
  var q = function (sel, fn) { [].forEach.call(root.querySelectorAll(sel), fn); };
  q('[data-i18n]', function (e) { e.textContent = t(e.getAttribute('data-i18n')); });
  q('[data-i18n-html]', function (e) { e.innerHTML = t(e.getAttribute('data-i18n-html')); });
  q('[data-i18n-ph]', function (e) { e.setAttribute('placeholder', t(e.getAttribute('data-i18n-ph'))); });
  q('[data-i18n-aria]', function (e) { e.setAttribute('aria-label', t(e.getAttribute('data-i18n-aria'))); });
  q('[data-i18n-title]', function (e) { e.setAttribute('title', t(e.getAttribute('data-i18n-title'))); });
}
function setLang(l, silent) {
  if (!LANGS[l]) l = 'ar';
  cur = l;
  try { localStorage.setItem('klang', l); } catch (e) { }
  var h = document.documentElement; h.lang = l; h.dir = LANGS[l].dir;
  document.title = t('meta.title');
  var md = document.querySelector('meta[name=description]'); if (md) md.setAttribute('content', t('meta.desc'));
  apply(document);
  if (!silent) subs.slice().forEach(function (f) { try { f(l); } catch (e) { console.error(e); } });
}
function detect() {
  var s = null; try { s = localStorage.getItem('klang'); } catch (e) { }
  if (s && LANGS[s]) return s;
  var n = String(navigator.language || 'ar').slice(0, 2).toLowerCase();
  return LANGS[n] ? n : 'ar';
}
window.I18N = {
  LANGS: LANGS, add: add, t: t, tn: tn, num: num, date: date, ago: ago, apply: apply, setLang: setLang,
  get lang() { return cur; }, get dir() { return LANGS[cur].dir; }, get locale() { return LANGS[cur].locale; },
  onChange: function (f) { subs.push(f); }, detect: detect,
  has: function (k) { return dicts[cur][k] != null || dicts.ar[k] != null; }
};
window.t = t; window.tn = tn;
})();
