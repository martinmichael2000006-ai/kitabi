/* كتابي (المتجر): السلة. نفس المفتاح 'kc' ونفس شكل العنصر { id, title, price } (السلة القديمة بتكمل زي ما هي). */

export function createCart(ls, onChange = () => {}) {
  const get = () => ls.get('kc', []);
  const set = (c) => { ls.set('kc', c); onChange(c); };
  const has = (id) => get().some((x) => x.id === id);
  return {
    get, set, has,
    add(l) { if (has(l.id)) return false; const c = get(); c.push({ id: l.id, title: l.title, price: l.price }); set(c); return true; },
    remove(id) { set(get().filter((x) => x.id !== +id)); },
    clear() { set([]); }
  };
}

/* بيشيل من السلة أي كتاب اتباع/اختفى من السوق */
export const keepExisting = (items, findL) => items.filter((x) => !!findL(x.id));

/* مجموع أسعار الكتب (السعر الحالي من السوق مش المخزّن في السلة) */
export const subtotal = (items, findL) => items.reduce((a, x) => a + findL(x.id).price, 0);
