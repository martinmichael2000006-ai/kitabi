/* كتابي: الإعدادات. المصدر الأساسي هو ../config.js (بيتحمّل كـ /config.js قبل التطبيق وبيعمل window.KITABI_CONFIG)،
   وأي خانة فاضية فيه بتتملي من متغيّرات VITE_* لو موجودة. */
const w = (typeof window !== 'undefined' && window.KITABI_CONFIG) || {};
const env = (import.meta && import.meta.env) || {};
const pick = (a, b) => (a != null && a !== '' ? a : (b != null ? b : ''));

export const CFG = {
  SUPABASE_URL: pick(w.SUPABASE_URL, env.VITE_SUPABASE_URL),
  SUPABASE_KEY: pick(w.SUPABASE_KEY, env.VITE_SUPABASE_KEY),
  ADMIN_WHATSAPP: pick(w.ADMIN_WHATSAPP, env.VITE_ADMIN_WHATSAPP),
  API_URL: pick(w.API_URL || w.API_BASE, env.VITE_API_URL),
  CHAT_ENDPOINT: pick(w.CHAT_ENDPOINT, env.VITE_CHAT_ENDPOINT)
};
