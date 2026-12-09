/* كتابي: الراوتر (client-side، history mode) + الحرّاس. */
import { createRouter, createWebHistory } from 'vue-router';
import { routes } from './routes.js';
import { installGuards } from './guards.js';
import { i18n } from '../i18n/index.js';

export function createAppRouter({ getCtx }) {
  const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes,
    scrollBehavior(to, from, saved) {
      if (saved) return saved;
      if (to.hash) return { el: to.hash };
      if (to.name === 'admin' && from.name === 'admin') return false; // زي القديم: التنقل بين أقسام اللوحة ما بيرجّعش لفوق
      return { top: 0 };
    }
  });
  installGuards(router, getCtx);
  router.afterEach(() => { document.title = i18n.t('meta.title'); });
  return router;
}
