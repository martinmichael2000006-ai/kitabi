/* كتابي: منطق المكتبة المجانية (من غير Vue، عشان يتختبر لوحده). منقول من pageLibrary / drawLib في ../app.js. */

/* رابط المكتبة ممكن يجيب arg: "cat:nov" = فلتر تصنيف، أي حاجة تانية = كلمة بحث. من غير arg الحالة بتفضل زي ما هي. */
export function applyArg(cur, arg) {
  if (/^cat:/.test(arg || '')) return { cat: arg.slice(4), q: '' };
  if (arg) return { cat: '', q: arg };
  return cur;
}

/* الفلترة client-side: التصنيف + البحث في العنوان والمؤلف (باللغة الحالية) وفي العنوان والمؤلف العربي الأصلي.
   b = صف من KBK.FREE: [id, عنوان عربي, مؤلف عربي, تصنيف, ...] */
export function filterFree(KBK, cat, q) {
  q = String(q || '').toLowerCase();
  return KBK.FREE.filter(function (b) {
    const bk = KBK.byKey('f' + b[0]);
    return (!cat || b[3] === cat) && (!q || (bk.title + ' ' + bk.author + ' ' + b[1] + ' ' + b[2]).toLowerCase().indexOf(q) > -1);
  });
}

/* الأغلفة في data.js مسارات نسبية (covers/f11.jpg). مع الراوتر النظيف (/library/cat:nov) النسبي بيتكسر، فبنثبّته على جذر الموقع. الروابط الكاملة بتفضل زي ما هي. */
export function coverSrc(url, base = '/') {
  return !url || /^(https?:|data:|blob:|\/)/.test(url) ? url : base.replace(/\/*$/, '/') + url;
}

/* رابط الزرار: كتاب بيتقرا عندنا = صفحة القراءة (داخلي)، غيره = مصدره الخارجي (b[6]) */
export function freeLink(KBK, id) {
  const b = KBK.free(id);
  if (!b) return { to: '/library', external: false };
  return KBK.readable(id) ? { to: '/read/' + id, external: false } : { to: b[6], external: true };
}
