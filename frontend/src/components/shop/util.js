/* كتابي (المتجر): أدوات صغيرة منقولة حرفيًا من ../core.js (تخزين / أرقام / صور / أيقونات) + حركة الصفحة + التوست. */

/* localStorage بأمان (نفس lsGet / lsSet الأصلية). getStorage بيتبدّل في الاختبارات */
export function makeLs(getStorage = () => globalThis.localStorage) {
  return {
    get(k, d) { try { const v = getStorage().getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { getStorage().setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
}

/* أرقام عربي/فارسي → إنجليزي (نفس digits الأصلية) */
export function digits(s) {
  return String(s || '')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .trim();
}

/* روابط الصور المسموحة بس (نفس img الأصلية) */
export function img(u) {
  return /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+|https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_/.,:%-]{1,400})$/.test(u || '') ? u : '';
}

/* السعر: رقم + العملة (نفس money الأصلية). num و t بييجوا من الـ i18n */
export const makeMoney = (num, t) => (n) => num(Number(n || 0)) + ' ' + t('cur');

/* مسارات الأيقونات المستخدمة في الصفحات دي (نفس P في ../core.js) */
export const ICONS = {
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};

/* حركة دخول الصفحة (نفس view() الأصلية: شيل الكلاس، reflow، ورجّعه) */
export function fadeView() {
  const v = document.getElementById('view');
  if (!v) return;
  v.classList.remove('pagefade'); void v.offsetWidth; v.classList.add('pagefade');
}

/* توست بنفس markup الأصلي. لو #toast مش موجود (الهيدر لسه مش متنقل) بنعمله */
let tt;
export function toast(m) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast'; el.id = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.hidden = true;
    document.body.appendChild(el);
  }
  el.innerHTML = '<span></span>';
  el.firstChild.textContent = m; el.hidden = false; el.className = 'toast';
  clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, 3600);
}
