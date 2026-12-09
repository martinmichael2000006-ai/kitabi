/* كتابي: نسخ الخدمات المشتركة (auth + api) متوصّلة بالـ config والـ i18n والحالة الـ reactive. */
import { reactive } from 'vue';
import { CFG } from '../config.js';
import { i18n } from '../i18n/index.js';
import { createAuth } from './auth.js';
import { createApi } from './api.js';
import { createFriendly } from './errors.js';

export const authState = reactive({ user: null });

export const auth = createAuth({
  cfg: CFG,
  t: i18n.t,
  state: authState,
  redirectBase: () => window.location.origin + (import.meta.env.BASE_URL || '/')
});
export const api = createApi({ cfg: CFG, auth });
export const friendly = createFriendly(i18n.t);
