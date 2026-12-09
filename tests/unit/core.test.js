import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadScripts } from '../support/load.js';

beforeAll(() => {
  document.body.innerHTML = '<div id="view"></div><div id="toasts"></div>';
  loadScripts(['i18n.js', 'lang/ar.js', 'lang/en.js', 'lang/fr.js', 'core.js']);
});
beforeEach(() => { localStorage.clear(); I18N.setLang('ar', true); });

describe('core.js (KU)', () => {
  it('1) esc بيهرّب HTML والاقتباسات و null', () => {
    expect(KU.esc('<img src=x onerror="a()">&\'`')).toBe('&#60;img src=x onerror=&#34;a()&#34;&#62;&#38;&#39;&#96;');
    expect(KU.esc(null)).toBe('');
    expect(KU.esc(undefined)).toBe('');
    expect(KU.esc(12)).toBe('12');
  });

  it('2) digits بيحوّل الأرقام العربية والفارسية، وmoney بيتبع اللغة', () => {
    expect(KU.digits(' ٠١' + '٠'.repeat(8) + '١ ')).toBe('01000000001');
    expect(KU.digits('۱۲۳٤')).toBe('1234');
    expect(KU.digits(null)).toBe('');
    expect(KU.money(1500)).toBe(I18N.num(1500) + ' ' + t('cur'));
    I18N.setLang('en', true);
    expect(KU.money(1500)).toBe('1,500 ' + t('cur'));
    expect(KU.money()).toBe('0 ' + t('cur'));
  });

  it('3) img (أمان): data:image الآمنة وCloudinary بس، وكل غيرهم فاضي', () => {
    const ok = ['data:image/png;base64,iVBORw0KGgo=', 'data:image/jpeg;base64,/9j/4AAQ', 'data:image/webp;base64,UklGRg==',
      'https://res.cloudinary.com/demo/image/upload/c_fill,w_300,h_400,q_auto,f_auto/v1700/kitabi/listings/u1/a.jpg'];
    for (const u of ok) expect(KU.img(u), u).toBe(u);
    const bad = ['data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGI+', 'javascript:alert(1)', 'http://res.cloudinary.com/x/a.jpg',
      'https://evil.com/a.jpg', 'https://res.cloudinary.com.evil.com/a.jpg', 'https://res.cloudinary.com/a"onerror="x', "https://res.cloudinary.com/a'b", '', null, undefined];
    for (const u of bad) expect(KU.img(u), String(u)).toBe('');
  });

  it('4) friendly بيترجم أكواد الأخطاء القصيرة والشبكة والجلسة، وغير المعروف generic', () => {
    expect(KU.friendly(new Error('unavailable'))).toBe(t('err.unavailable'));
    expect(KU.friendly(new Error('too_many'))).toBe(t('err.too_many'));
    expect(KU.friendly(new Error('Failed to fetch'))).toBe(t('err.network'));
    expect(KU.friendly(new Error('JWT expired'))).toBe(t('err.session'));
    expect(KU.friendly(new Error('relation "kitabi_x" does not exist'))).toBe(t('err.db'));
    expect(KU.friendly(new Error('something odd'))).toBe(t('err.generic', { m: 'something odd' }));
    expect(KU.friendly(null)).toBe(t('err.generic', { m: '' }));
  });
});
