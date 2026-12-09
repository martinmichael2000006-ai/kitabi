/* كتابي: أدوات لوحة الأدمن النقية (من غير Vue ولا DOM) — نقل حرفي لدوال ../admin.js: الفلاتر → query الـ API، أرقام الصفحات، وأدوات صغيرة. */

/* حدود الـ API: 100 للطلبات و50 للعروض */
export const PAGE_SIZES = { orders: [10, 20, 50, 100], listings: [10, 20, 50] };
export const ST_KEYS = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];
/* الفلاتر "المتقدّمة" (اللي بتتعدّ على زرار "المزيد") */
export const ORDER_ADV = ['kind', 'gov', 'from', 'to', 'min', 'max'];
export const LIST_ADV = ['category', 'cond', 'from', 'to', 'min', 'max'];

/* الحالة الأولية للفلاتر. status فاضي = الكل. العروض بتبدأ بـ pending (المعلّق) */
export const newOrderFilters = () => ({ q: '', status: '', kind: '', gov: '', from: '', to: '', min: '', max: '', sort: 'newest', page: 1, limit: 20 });
export const newListingFilters = () => ({ q: '', status: 'pending', category: '', cond: '', from: '', to: '', min: '', max: '', sort: 'newest', page: 1, limit: 20 });

/* الحالات اللي ينفع الطلب ينتقل ليها */
export function nextStatuses(s) {
  return ({ new: ['confirmed', 'cancelled'], confirmed: ['shipped', 'delivered', 'cancelled'], shipped: ['delivered', 'cancelled'] })[s] || [];
}

/* أرقام هندية/فارسية → إنجليزي (زي U.digits) */
export function digits(s) {
  return String(s || '')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .trim();
}
export function digitsInt(v) {
  const d = digits(String(v == null ? '' : v));
  return /^[0-9]{1,9}$/.test(d) ? +d : null;
}

/* 'YYYY-MM-DD' (يوم محلي) → لحظة ISO. plus=1 بيدّي بداية اليوم اللي بعده (نهاية مش شاملة) */
export function dayIso(s, plus) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3] + (plus || 0)).toISOString() : null;
}

/* فلاتر S → query الـ API. kmin/kmax = أسماء حدّي المبلغ (min_total/max_total للطلبات، min_price/max_price للعروض) */
export function buildQuery(S, extra, kmin, kmax) {
  const q = { sort: S.sort };
  const lo = digitsInt(S.min), hi = digitsInt(S.max), f = dayIso(S.from), b = dayIso(S.to, 1);
  if (S.status) q.status = S.status;
  if (S.q) q.q = S.q;
  extra.forEach((k) => { if (S[k]) q[k] = S[k]; });
  if (lo != null) q[kmin] = lo;
  if (hi != null) q[kmax] = hi;
  if (f) q.created_from = f;
  if (b) q.created_before = b;
  return q;
}

/* مفتاح رسالة الخطأ لو الفلاتر متعارضة (وساعتها مفيش طلب بيتبعت) */
export function rangeError(S) {
  const lo = digitsInt(S.min), hi = digitsInt(S.max);
  if (S.from && S.to && S.from > S.to) return 'adm.f.dateErr';
  return lo != null && hi != null && lo > hi ? 'adm.f.rangeErr' : '';
}

/* عدد الفلاتر المتقدّمة المفعّلة (+1 لو الترتيب مش الافتراضي) */
export function activeAdv(S, keys) {
  return keys.filter((k) => S[k] !== '' && S[k] != null).length + (S.sort !== 'newest' ? 1 : 0);
}

/* أرقام الصفحات اللي بتظهر: الأولى والأخيرة والحالية وجيرانها، و'…' بين الفجوات */
export function pageNumbers(p, n) {
  const nums = [];
  let last = 0;
  for (let i = 1; i <= n; i++) {
    if (i === 1 || i === n || Math.abs(i - p) <= 1) {
      if (last && i - last > 1) nums.push('…');
      nums.push(i);
      last = i;
    }
  }
  return nums;
}

/* روابط واتساب والتليفون (زي U.waLink / U.telLink) */
export function waLink(phone, text) {
  let p = digits(phone).replace(/[^0-9]/g, '');
  if (p.charAt(0) === '0') p = '20' + p.slice(1);
  return 'https://wa.me/' + p + (text ? '?text=' + encodeURIComponent(text) : '');
}
export function telLink(phone) { return 'tel:' + digits(phone).replace(/[^0-9+]/g, ''); }

/* بيرجّع الرابط بس لو صورة آمنة (data: أو Cloudinary)، وإلا فاضي (زي U.img) */
export function safeImg(u) {
  return /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+|https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_/.,:%-]{1,400})$/.test(u || '') ? u : '';
}

/* CSV (للتصدير) */
export function toCsv(rows) {
  return rows.map((r) => r.map((c) => {
    c = String(c == null ? '' : c);
    return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
  }).join(',')).join('\n');
}

/* رابط لوحة الأدمن الأصلية (admin.js) لقسم معيّن: بيتستخدم في وضع التجربة وللأقسام اللي لسه مانتقلتش.
   base = مكان الواجهة القديمة (الافتراضي '/')، origin = موقع الصفحة الحالية */
export function legacyAdminUrl(sec, origin, base) {
  return new URL(base || '/', origin).href.split('#')[0] + '#admin/' + sec;
}
