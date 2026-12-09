/* كتابي: جدول المسارات. نفس أسماء صفحات ../app.js (HOME_NAV / KR.routes) لكن بمسارات نظيفة (/book/12 بدل #book/12).
   الصفحات اللي اتبنت في Vue: login · library · store · cart · orders · admin (نظرة عامة/الطلبات/العروض). الباقي بيفتح من الواجهة القديمة (LegacyPage).

   meta:
     nav            تبويب الهيدر اللي يتعلّم عليه (HOME_NAV القديم)
     requiresUser   لازم حساب فعلي (الزائر مش كفاية): الطلبات / البيع / الملف الشخصي
     requiresAdmin  لازم أدمن، وقسم اللوحة (/admin/:arg) بيتفحص بصلاحيته
     guestOnly      شاشة الدخول: لو فيه جلسة حقيقية بيرجّعك. الزائر (kguest) يقدر يفتحها
     public         من غير أي شرط
   القاعدة العامة (زي القديم): أي مسار من غير public لازم يكون فيه حساب أو زائر، وإلا تحويل لـ /login. */
const Placeholder = () => import('../views/Placeholder.vue');
const LegacyPage = () => import('../components/shell/LegacyPage.vue');
const Login = () => import('../views/Login.vue');
const Library = () => import('../views/Library.vue');
const Store = () => import('../views/Store.vue');
const Cart = () => import('../views/Cart.vue');
const Orders = () => import('../views/Orders.vue');
const AdminView = () => import('../views/admin/AdminView.vue');

/* مسار بـ arg اختياري: arg بياخد الباقي كله بعد الاسم (زي parseHash القديم، مثلًا library/cat:fiction) */
const withArg = (name, extra = {}, opts = {}) => ({
  path: '/' + name + (opts.required ? '/:arg(.+)' : '/:arg(.*)?'),
  name, component: opts.component || Placeholder, props: (r) => ({ arg: r.params.arg || '' }), meta: { ...extra }
});

export const routes = [
  { path: '/', name: 'home', component: LegacyPage, meta: { nav: '' } },
  { path: '/library/:arg(.*)?', name: 'library', component: Library, props: (r) => ({ arg: r.params.arg || '' }), meta: { nav: 'library' } },
  withArg('book', { nav: 'library' }, { component: LegacyPage }),
  withArg('read', { nav: 'library' }, { component: LegacyPage }),
  { path: '/store/:arg(.*)?', name: 'store', component: Store, props: (r) => ({ arg: r.params.arg || '' }), meta: { nav: 'store' } },
  withArg('request', { nav: 'store' }, { component: LegacyPage }),
  withArg('market', { nav: 'market' }, { component: LegacyPage }),
  withArg('item', { nav: 'market' }, { component: LegacyPage }),
  { path: '/cart', name: 'cart', component: Cart, meta: { nav: 'market' } },
  withArg('done', { nav: 'market' }, { component: LegacyPage }),
  withArg('community', { nav: 'community' }, { component: LegacyPage }),
  withArg('u', { nav: 'community' }, { required: true, component: LegacyPage }),
  { path: '/profile', name: 'profile', component: LegacyPage, meta: { requiresUser: true } },
  { path: '/orders', name: 'orders', component: Orders, meta: { requiresUser: true } },
  { path: '/sell', name: 'sell', component: LegacyPage, meta: { requiresUser: true, nav: 'sell' } },
  { path: '/admin/:arg(.*)?', name: 'admin', component: AdminView, props: (r) => ({ arg: r.params.arg || '' }), meta: { requiresAdmin: true } },
  { path: '/login', name: 'login', component: Login, meta: { guestOnly: true } },
  { path: '/forbidden', name: 'forbidden', component: Placeholder, meta: { public: true } },

  /* روابط قديمة (LEGACY في ../app.js) */
  { path: '/books/:arg(.*)?', redirect: (to) => '/library' + (to.params.arg ? '/' + to.params.arg : '') },
  { path: '/catalog/:arg(.*)?', redirect: (to) => '/store' + (to.params.arg ? '/' + to.params.arg : '') },
  { path: '/shop/:arg(.*)?', redirect: (to) => '/market' + (to.params.arg ? '/' + to.params.arg : '') },
  { path: '/mine/:arg(.*)?', redirect: '/orders' },

  /* أي اسم مش معروف = الرئيسية (زي القديم: f = pageHome) */
  { path: '/:pathMatch(.*)*', name: 'not-found', redirect: '/' }
];
