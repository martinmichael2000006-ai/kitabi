/* كتابي: الروابط القديمة بـ hash (#library, #book/12, #admin/orders) → مسارات الراوتر الجديد (/library, /book/12, /admin/orders).
   بيتنادى مرة واحدة قبل تشغيل الراوتر. بيرجّع null لو مفيش حاجة تتحوّل. (توكنات جوجل في الـ hash بيشيلها auth.init قبل كده.) */
const LEGACY = { books: 'library', catalog: 'store', shop: 'market', mine: 'orders' };

export function legacyHashToPath(hash, base = '/') {
  if (typeof hash !== 'string' || hash.length < 2) return null; // '' أو '#'
  if (/(^|[#&])(access_token|error|error_description)=/.test(hash)) return null;
  const h = hash.replace(/^#\/?/, '');
  if (!h) return null;
  const i = h.indexOf('/');
  let name = i < 0 ? h : h.slice(0, i);
  const rest = i < 0 ? '' : h.slice(i); // بيبدأ بـ /
  if (!/^[a-z][a-z0-9-]*$/i.test(name)) return null; // مش اسم صفحة (مثلًا مرساة داخل الصفحة)
  name = (LEGACY[name] || name).toLowerCase();
  return base.replace(/\/+$/, '') + '/' + name + rest;
}
