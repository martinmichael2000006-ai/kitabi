import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { loadScripts, read } from '../support/load.js';

beforeAll(() => { loadScripts(['i18n.js', 'lang/ar.js', 'lang/en.js', 'lang/fr.js']); });
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; I18N.setLang('ar', true); });

describe('i18n.js (I18N)', () => {
  it('5) t: ترجمة وinterpolation، fallback للإنجليزي ثم العربي، والمفتاح الناقص بيرجع كما هو ويحذّر مرة واحدة', () => {
    I18N.add('ar', { 'x.hello': 'أهلا {name}، عندك {n} كتب', 'x.only_ar': 'عربي بس' });
    I18N.add('en', { 'x.hello': 'Hi {name}, you have {n} books' });
    expect(t('x.hello', { name: 'سارة', n: 3 })).toBe('أهلا سارة، عندك 3 كتب');
    expect(t('x.hello', { name: 'Sara' })).toContain('{n}'); // متغيّر ناقص يفضل زي ما هو
    I18N.setLang('en', true);
    expect(t('x.hello', { name: 'Sara', n: 2 })).toBe('Hi Sara, you have 2 books');
    expect(t('x.only_ar')).toBe('عربي بس'); // مفيش en → ar
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('x.missing_everywhere')).toBe('x.missing_everywhere');
    t('x.missing_everywhere');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    expect(I18N.has('x.hello')).toBe(true);
    expect(I18N.has('x.nope')).toBe(false);
  });

  it('6) setLang: dir وlang وlocalStorage وعنوان الصفحة وعناصر data-i18n، واللغة المجهولة = عربي، وقواميس en/fr مفيهاش مفاتيح زيادة عن ar', () => {
    document.body.innerHTML = '<h1 data-i18n="a11y.skip"></h1><button data-i18n-aria="a11y.skip"></button>';
    const seen = [];
    I18N.onChange((l) => seen.push(l));
    I18N.setLang('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(localStorage.getItem('klang')).toBe('en');
    expect(document.title).toBe(t('meta.title'));
    expect(document.querySelector('h1').textContent).toBe(t('a11y.skip'));
    expect(t('a11y.skip')).not.toBe('a11y.skip'); // المفتاح موجود فعلًا
    expect(document.querySelector('button').getAttribute('aria-label')).toBe(t('a11y.skip'));
    I18N.setLang('fr', true);
    expect(document.documentElement.dir).toBe('ltr');
    expect(seen).toEqual(['en']); // silent مبيبلّغش
    I18N.setLang('xx');
    expect(I18N.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(I18N.detect()).toBe('ar');
    // تكافؤ المفاتيح: أي مفتاح في en/fr لازم يكون موجود في ar (الأصل)
    const keys = (f) => new Set([...read(f).matchAll(/'([A-Za-z0-9_.]+)'\s*:/g)].map((m) => m[1]));
    const ar = keys('lang/ar.js');
    for (const f of ['lang/en.js', 'lang/fr.js']) expect([...keys(f)].filter((k) => !ar.has(k)), f).toEqual([]);
  });
});
