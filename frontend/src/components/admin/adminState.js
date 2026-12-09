/* كتابي: حالة مشتركة للوحة الأدمن (بتفضل محفوظة طول ما الصفحة مفتوحة، زي OS / LS / badges في ../admin.js). */
import { reactive } from 'vue';
import { newOrderFilters, newListingFilters } from './adminQuery.js';

export const OS = reactive(newOrderFilters());   // فلاتر الطلبات
export const LS = reactive(newListingFilters()); // فلاتر العروض
export const badges = reactive({ orders: 0, listings: 0, community: 0 });
export const toastState = reactive({ msg: '', kind: '' });

/* توست بسيط (زي U.toast) */
let tt;
export function toast(msg, o) {
  o = o || {};
  toastState.msg = msg; toastState.kind = o.kind || '';
  clearTimeout(tt);
  tt = setTimeout(() => { toastState.msg = ''; }, o.ms || 3600);
}

/* نسخ نص للحافظة (زي U.copy) */
export function copyText(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(txt).then(() => true, () => fallbackCopy(txt));
  }
  return Promise.resolve(fallbackCopy(txt));
}
function fallbackCopy(txt) {
  const a = document.createElement('textarea');
  a.value = txt; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;top:0';
  document.body.appendChild(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* مفيش حافظة */ }
  a.remove();
  return ok;
}
