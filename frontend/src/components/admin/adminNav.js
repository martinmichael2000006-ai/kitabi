/* كتابي: nav لوحة الأدمن — نفس ترتيب وأيقونات SECS في ../admin.js. الصلاحيات من router/adminSections.js (مصدر واحد). */
import { ADMIN_SECTIONS } from '../../router/adminSections.js';

const META = {
  overview: ['chart', 'adm.overview'], orders: ['box', 'adm.orders'], listings: ['tag', 'adm.listings'], store: ['book', 'adm.store'],
  community: ['comment', 'adm.community'], reviews: ['star', 'adm.reviews'], users: ['users', 'adm.users'], team: ['shield', 'adm.team'],
  settings: ['gear', 'adm.settings'], audit: ['info', 'adm.audit']
};
export const NAV = ADMIN_SECTIONS.map((s) => ({ id: s.id, perm: s.perm, icon: META[s.id][0], label: META[s.id][1] }));

/* الأقسام اللي اتنقلت لـ Vue. الباقي بيفتح من admin.js الأصلي */
export const NATIVE_SECTIONS = ['overview', 'orders', 'listings'];
