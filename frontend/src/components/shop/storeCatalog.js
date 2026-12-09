/* كتابي (المتجر): كتالوج المتجر (client-side زي الأصل). نقل حرفي لـ storeInfo / storeList في ../catalog.js
   + فلترة وترتيب الصفحة (storeRows في ../shop.js). KB = قايمة كتب المتجر من ../data.js. */

export const CAT_KEYS = ['nov', 'self', 'sci', 'study', 'kids', 'hist', 'faith', 'other'];

export function createStoreCatalog(KB) {
  let over = {}, custom = []; // تعديلات الأدمن + كتب مضافة (بتتحمّل من kitabi_store)

  const cover = (b) => b[5] || 'covers/' + b[4] + '.jpg';
  const fallback = (b) => 'https://covers.openlibrary.org/b/isbn/' + b[4] + '-M.jpg?default=false|https://m.media-amazon.com/images/I/' + b[3] + '.jpg';

  function storeInfo(idx) {
    idx = +idx;
    if (idx >= 1000) { // كتاب أضافه الأدمن
      const c = custom.filter((x) => 1000 + x.id === idx)[0]; if (!c) return null;
      return { idx, ref: 'c' + c.id, title: c.title, author: c.author || '', cat: c.category || 'other', price: c.price == null ? null : +c.price, inStock: c.in_stock !== false, hidden: !!c.hidden, cover: c.thumb || '', fallback: '', custom: true };
    }
    const b = KB[idx]; if (!b) return null;
    const o = over[b[4]] || {};
    return { idx, ref: b[4], title: b[0], author: b[1], cat: b[2], price: o.price == null ? null : +o.price, inStock: o.in_stock !== false, hidden: !!o.hidden, cover: cover(b), fallback: fallback(b) };
  }

  function storeList() {
    const out = [];
    KB.forEach((b, i) => { const s = storeInfo(i); if (!s.hidden) out.push(s); });
    custom.forEach((c) => { const s = storeInfo(1000 + c.id); if (s && !s.hidden) out.push(s); });
    return out;
  }

  /* فلتر الفئة + البحث (عنوان أو مؤلف) + الترتيب. الكتب من غير سعر بتيجي في الآخر */
  function filterSort(list, stt) {
    const q = stt.q.toLowerCase();
    const r = list.filter((s) => (!stt.cat || s.cat === stt.cat) && (!q || (s.title + ' ' + s.author).toLowerCase().indexOf(q) > -1));
    if (stt.sort === 'low') r.sort((a, b) => (a.price == null) - (b.price == null) || a.price - b.price);
    else if (stt.sort === 'high') r.sort((a, b) => (a.price == null) - (b.price == null) || b.price - a.price);
    return r;
  }

  return { storeInfo, storeList, filterSort, setOverrides(o, c) { over = o || {}; custom = c || []; } };
}
