/* كتابي: جدول المسارات. نفس أسماء صفحات ../app.js (HOME_NAV / KR.routes) لكن بمسارات نظيفة (/book/12 بدل #book/12).
   الصفحات الحقيقية بتتضاف في المراحل الجاية: كل مسار دلوقتي بيشاور على Placeholder، وتبديله سطر واحد (component: () => import('../views/...')).

   meta:
     nav            تبويب الهيدر اللي يتعلّم عليه (HOME_NAV القديم)
     requiresUser   لازم حساب فعلي (الزائر مش كفاية): الطلبات / البيع / الملف الشخصي
     requiresAdmin  لازم أدمن، وقسم اللوحة (/admin/:arg) بيتفحص بصلاحيته
     guestOnly      شاشة الدخول: لو فيه جلسة أو زائر بيرجّعك
     public         من غير أي شرط
   القاعدة العامة (زي القديم): أي مسار من غير public لازم يكون فيه حساب أو زائر، وإلا تحويل لـ /login. */
const Placeholder = () => import('../views/Placeholder.vue');

/* مسار بـ arg اختياري: arg بياخد الباقي كله بعد الاسم (زي parseHash القديم، مثلًا library/cat:fiction) */
const withArg = (name, extra = {}, opts = {}) => ({
  path: '/' + name + (opts.required ? '/:arg(.+)' : '/:arg(.*)?'),
  name, component: Placeholder, props: (r) => ({ arg: r.params.arg || '' }), meta: { ...extra }
});

export const routes = [
  { path: '/', name: 'home', component: Placeholder, meta: { nav: '' } },
  withArg('library', { nav: 'library' }),
  withArg('book', { nav: 'library' }),
  withArg('read', { nav: 'library' }),
  withArg('store', { nav: 'store' }),
  withArg('request', { nav: 'store' }),
  withArg('market', { nav: 'market' }),
  withArg('item', { nav: 'market' }),
  { path: '/cart', name: 'cart', component: Placeholder, meta: { nav: 'market' } },
  withArg('done', { nav: 'market' }),
  withArg('community', { nav: 'community' }),
  withArg('u', { nav: 'community' }, { required: true }),
  { path: '/profile', name: 'profile', component: Placeholder, meta: { requiresUser: true } },
  { path: '/orders', name: 'orders', component: Placeholder, meta: { requiresUser: true } },
  { path: '/sell', name: 'sell', component: Placeholder, meta: { requiresUser: true, nav: 'sell' } },
  withArg('admin', { requiresAdmin: true }),
  { path: '/login', name: 'login', component: Placeholder, meta: { guestOnly: true } },
  { path: '/forbidden', name: 'forbidden', component: Placeholder, meta: { public: true } },

  /* روابط قديمة (LEGACY في ../app.js) */
  { path: '/books/:arg(.*)?', redirect: (to) => '/library' + (to.params.arg ? '/' + to.params.arg : '') },
  { path: '/catalog/:arg(.*)?', redirect: (to) => '/store' + (to.params.arg ? '/' + to.params.arg : '') },
  { path: '/shop/:arg(.*)?', redirect: (to) => '/market' + (to.params.arg ? '/' + to.params.arg : '') },
  { path: '/mine/:arg(.*)?', redirect: '/orders' },

  /* أي اسم مش معروف = الرئيسية (زي القديم: f = pageHome) */
  { path: '/:pathMatch(.*)*', name: 'not-found', redirect: '/' }
];
