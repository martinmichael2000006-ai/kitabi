/* كتابي (المتجر): بيانات التوصيل. نقل حرفي لـ readDelivery / checkDelivery / saveInfo من ../shop.js. */
import { digits } from './util.js';

const PHONE = /^[0-9+ ]{8,15}$/;

/* f = قيم الفورم { name, phone, whatsapp, gov, address, notes } → حقول الـ API */
export function readDelivery(f) {
  return { p_name: f.name.trim(), p_phone: digits(f.phone), p_whatsapp: digits(f.whatsapp), p_gov: f.gov, p_address: f.address.trim(), p_notes: f.notes.trim() || null };
}

/* بترجّع رسالة الخطأ (أو '' لو تمام). نفس الترتيب والرسائل الأصلية */
export function checkDelivery(d, t) {
  if (d.p_name.length < 2) return t('form.e.name');
  if (!PHONE.test(d.p_phone)) return t('form.e.phone');
  if (!PHONE.test(d.p_whatsapp)) return t('form.e.wa');
  if (!d.p_gov) return t('form.e.gov');
  if (d.p_address.length < 8) return t('form.e.address');
  return '';
}

/* بيانات العميل بتتحفظ للمرة الجاية (نفس المفتاح 'kinfo') */
export function saveInfo(ls, d) {
  ls.set('kinfo', { name: d.p_name, phone: d.p_phone, whatsapp: d.p_whatsapp, gov: d.p_gov, address: d.p_address });
}
