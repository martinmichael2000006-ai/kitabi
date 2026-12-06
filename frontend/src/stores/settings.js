/* كتابي: الإعدادات والثيم. نقل لسلوك ../settings.js (الجزء الخاص بالمظهر): نفس مفتاح kset ونفس الافتراضيات،
   data-theme / data-motion / --fs على <html> ولون theme-color، ومتابعة وضع النظام لما theme=auto.
   مزامنة الإعدادات مع الحساب (pull/push) هتتضاف مع صفحة الإعدادات في مرحلة لاحقة. */
import { defineStore } from 'pinia';
import { computed, reactive, ref } from 'vue';

export const SETTINGS_DEFAULTS = { theme: 'auto', motion: 'auto', fontScale: 1, fx3d: true, flipSound: true, flipVol: 0.6, ttsRate: 1, ttsPitch: 1, ttsVoiceAr: '', ttsVoiceEn: '', ttsAutoFlip: true, lamp: false };

function load() {
  let o = {};
  try { o = JSON.parse(localStorage.getItem('kset') || '{}') || {}; } catch (e) { }
  const S = {};
  for (const k in SETTINGS_DEFAULTS) S[k] = o[k] != null ? o[k] : SETTINGS_DEFAULTS[k];
  return S;
}

export const useSettingsStore = defineStore('settings', () => {
  const S = reactive(load());
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme:dark)') : null;

  const sysDark = ref(!!(mq && mq.matches));
  const realTheme = computed(() => (S.theme === 'auto' ? (sysDark.value ? 'dark' : 'light') : S.theme));

  function applyAll() {
    const h = document.documentElement;
    const th = realTheme.value;
    h.dataset.theme = th;
    if (S.motion === 'reduced') h.dataset.motion = 'reduced'; else h.removeAttribute('data-motion');
    h.style.setProperty('--fs', String(S.fontScale || 1));
    const mc = document.querySelector('meta[name=theme-color]');
    if (mc) mc.setAttribute('content', th === 'dark' ? '#0e1415' : '#1f4a4d');
  }
  function persist() { try { localStorage.setItem('kset', JSON.stringify(S)); } catch (e) { } }

  function get(k) { return S[k]; }
  function set(k, v, silent) { S[k] = v; if (!silent) persist(); applyAll(); }
  function toggleTheme() { set('theme', realTheme.value === 'dark' ? 'light' : 'dark'); }
  function reduced() { return S.motion === 'reduced' || (S.motion === 'auto' && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches); }

  /* بيتنادى مرة واحدة في main.js */
  function init() {
    applyAll();
    if (mq && mq.addEventListener) mq.addEventListener('change', () => { sysDark.value = mq.matches; if (S.theme === 'auto') applyAll(); });
  }

  return { settings: S, realTheme, get, set, toggleTheme, reduced, init, applyAll };
});
