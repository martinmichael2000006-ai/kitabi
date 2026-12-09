/* كتابي: "البيئة" اللي AdminView بيوفّرها لكل مكوّنات اللوحة (provide/inject) — بدل ما كل مكوّن يستورد الخدمات.
   env = { t, n, d, ago, money, isRtl, can, user, data, friendly, lookups, tick, goSection, goLegacy, refreshBadges }
   فكده المكوّنات بتتجرّب بسهولة ببيئة تجريبية من غير تشغيل التطبيق كله. */
import { inject } from 'vue';

export const ADMIN_ENV = Symbol('kitabi-admin-env');
export const useAdminEnv = () => inject(ADMIN_ENV);
