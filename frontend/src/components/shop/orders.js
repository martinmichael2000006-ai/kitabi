/* كتابي (المتجر): منطق صفحة طلباتي (نفس STEPS / track من ../shop.js). */

export const STEPS = ['new', 'confirmed', 'shipped', 'delivered'];

/* كلاس كل خطوة في شريط التتبّع: اللي فاتت done، الحالية now، الباقي فاضي */
export function stepClass(status, i) {
  const cur = STEPS.indexOf(status);
  return i < cur ? 'done' : i === cur ? 'now' : '';
}

/* طلب كتاب من الكتالوج لسه من غير سعر → بنعرض "السعر بعد التأكيد" */
export const isPriced = (o) => !(o.kind === 'request' && !o.subtotal);
