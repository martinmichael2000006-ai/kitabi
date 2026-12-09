/* كتابي: نقطة التشغيل. الترتيب نفس ../app.js: لغة وثيم → استرجاع الجلسة (auth.init) → الراوتر.
   الراوتر ما بيتركّبش إلا بعد ما الجلسة وصلاحيات الأدمن تتعرف، عشان الحرّاس تاخد القرار الصح من أول تنقّل. */
import './styles/tokens.css';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { i18n, i18nPlugin } from './i18n/index.js';
import { useAuthStore } from './stores/auth.js';
import { useSettingsStore } from './stores/settings.js';
import { createAppRouter } from './router/index.js';
import { recheck } from './router/guards.js';
import { legacyHashToPath } from './router/legacy.js';

async function boot() {
  const app = createApp(App);
  app.use(createPinia());
  app.use(i18nPlugin);

  i18n.setLang(i18n.detect(), true);
  const settings = useSettingsStore();
  settings.init();

  const authStore = useAuthStore();
  const { returnTo } = await authStore.init();

  const getCtx = () => ({ user: authStore.user, isGuest: authStore.guest, can: authStore.can, loggingOut: authStore.loggingOut });
  const router = createAppRouter({ getCtx });

  /* قبل أول تنقّل: رجوع جوجل لمسار محفوظ، أو رابط قديم بـ #hash */
  const base = import.meta.env.BASE_URL || '/';
  const target = returnTo || legacyHashToPath(window.location.hash, base);
  if (target) window.history.replaceState(null, '', target);

  authStore.onChange(() => { recheck(router, getCtx); });

  app.use(router);
  await router.isReady();
  app.mount('#app');
}

boot();
