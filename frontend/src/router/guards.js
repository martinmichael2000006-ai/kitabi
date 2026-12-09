/* كتابي: حرّاس المسارات (منطق صافي من غير Vue عشان يتختبر). نفس قواعد ../app.js و ../admin.js:
   - من غير حساب ولا زائر → شاشة الدخول (route() القديم: showLoginView).
   - orders / sell / profile → لازم حساب (القديم كان بيعرض بوابة "سجّل دخولك" داخل الصفحة).
   - admin → مش مسجّل: دخول، مسجّل وغير أدمن: /forbidden (صفحة adm.noAccess)، وقسم مش مسموح/مش معروف بيرجع لنظرة عامة.
   - /login (guestOnly) → بيمنع صاحب الجلسة الحقيقية بس. الزائر (kguest) يقدر يفتحها (زي القديم: زرار "دخول" في الهيدر بيفتح الشاشة فوق التطبيق). */
import { canOpenSection } from './adminSections.js';

/* redirect لازم يكون مسار داخلي بس (بيمنع open-redirect) وما يرجعش لـ /login نفسه */
export function safePath(p) {
  if (typeof p !== 'string' || p[0] !== '/' || p[1] === '/' || p[1] === '\\') return '/';
  if (/^\/login(\/|\?|#|$)/.test(p)) return '/';
  return p;
}

function toLogin(to, ctx) {
  const q = {};
  if (!ctx.loggingOut && to.fullPath && to.fullPath !== '/') q.redirect = to.fullPath;
  return { name: 'login', query: q };
}

/* ctx = { user, isGuest, can(perm), loggingOut }. بيرجّع true أو وجهة بديلة (للـ router.beforeEach / router.replace) */
export function resolveAccess(to, ctx) {
  const m = to.meta || {};
  const has = !!ctx.user, guest = !!ctx.isGuest;

  if (m.guestOnly) return has ? { path: safePath(to.query && to.query.redirect), replace: true } : true;
  if (m.public) return true;

  if (!has && !guest) return toLogin(to, ctx);
  if (m.requiresUser && !has) return toLogin(to, ctx);

  if (m.requiresAdmin) {
    if (!has) return toLogin(to, ctx);
    if (!ctx.user.admin) return { name: 'forbidden' };
    const sec = to.params && to.params.arg;
    if (sec && !canOpenSection(sec, ctx.can)) return { name: 'admin' };
  }
  return true;
}

export function installGuards(router, getCtx) {
  router.beforeEach((to) => resolveAccess(to, getCtx()));
}

/* بعد أي تغيّر في الجلسة (خروج، انتهاء توكن، تغيّر صلاحيات): لو الصفحة الحالية بقت ممنوعة نحوّل فورًا */
export function recheck(router, getCtx) {
  const r = resolveAccess(router.currentRoute.value, getCtx());
  if (r !== true) return router.replace(r);
}
