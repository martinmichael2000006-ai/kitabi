/* كتابي: أقسام لوحة الأدمن وصلاحية كل قسم (من SECS في ../admin.js). perm = null يعني متاح لأي أدمن. */
export const ADMIN_SECTIONS = [
  { id: 'overview', perm: null },
  { id: 'orders', perm: 'orders' },
  { id: 'listings', perm: 'listings' },
  { id: 'store', perm: 'catalog' },
  { id: 'community', perm: 'community' },
  { id: 'reviews', perm: 'reviews' },
  { id: 'users', perm: 'users' },
  { id: 'team', perm: 'team' },
  { id: 'settings', perm: 'settings' },
  { id: 'audit', perm: 'audit' }
];

/* القسم ده يتفتح؟ (can = KA.can) */
export function canOpenSection(id, can) {
  const s = ADMIN_SECTIONS.find((x) => x.id === id);
  return !!s && (!s.perm || !!can(s.perm));
}
