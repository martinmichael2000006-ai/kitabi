/* بيانات تجريبية لوضع التجربة (localStorage 'kdb'): 25 طلب و25 عرض بحالات وفئات ومحافظات مختلفة،
   عشان الرسومات والترقيم والفلاتر في لوحة الأدمن يبقى عليها حاجة تتعرض. بتتحقن قبل تحميل الصفحة بـ addInitScript. */
export function seedDb() {
  const day = 864e5, now = Date.now(), iso = (ms) => new Date(ms).toISOString();
  const ST = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'], LST = ['pending', 'approved', 'reserved', 'sold', 'rejected'];
  const CATS = ['self', 'nov', 'study'], GOV = ['القاهرة', 'الجيزة'];
  const orders = [], listings = [];
  for (let i = 1; i <= 25; i++) {
    const req = i % 2 === 0, sub = 100 + i * 5;
    orders.push({ id: i, user_id: 'u' + i, kind: req ? 'request' : 'market', status: ST[i % 5], created_at: iso(now - (i % 13) * day - i * 6e5), updated_at: iso(now - (i % 13) * day),
      name: 'عميل ' + i, phone: '010000000' + (10 + i), whatsapp: '010000000' + (10 + i), gov: GOV[i % 2], address: 'شارع ' + i, notes: i % 3 ? '' : 'ملاحظة ' + i,
      subtotal: sub, ship_fee: 30, total: sub + 30, items: [{ title: 'كتاب ' + i, author: 'مؤلف', price: sub, seller_name: 'بائع ' + i, seller_phone: '01000000000', seller_gov: 'القاهرة', seller_address: 'عنوان' }] });
  }
  for (let i = 1; i <= 25; i++) {
    listings.push({ id: i, status: LST[i % 5], created_at: iso(now - i * 3e6), title: 'عرض تجريبي ' + i, author: 'كاتب ' + i, category: CATS[i % 3], cond: i % 2 ? 'used' : 'new', price: 50 + i * 4,
      descr: 'وصف ' + i, seller_name: 'بائع ' + i, seller_phone: '01000000000', seller_gov: GOV[i % 2], seller_address: 'عنوان ' + i, picked_up: false });
  }
  localStorage.setItem('kdb', JSON.stringify({ seq: { l: 26, o: 26 }, orders, listings }));
}
