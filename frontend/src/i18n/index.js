/* كتابي: نسخة الـ i18n المشتركة في التطبيق + Vue plugin.
   في القوالب: {{ $t('key', {name}) }} أو const { t, tn, lang, dir, setLang } = useI18n(). */
import { ref, computed, inject } from 'vue';
import dicts from 'virtual:kitabi-lang';
import { createI18n, LANGS } from './core.js';

const version = ref(0);
export const i18n = createI18n({ dicts, track: () => version.value });
i18n.onChange(() => { version.value++; });

const KEY = Symbol('kitabi-i18n');

export const i18nPlugin = {
  install(app) {
    app.config.globalProperties.$t = i18n.t;
    app.config.globalProperties.$tn = i18n.tn;
    app.provide(KEY, i18n);
  }
};

export function useI18n() {
  const i = inject(KEY, i18n);
  return {
    t: i.t, tn: i.tn, n: i.num, d: i.date, ago: i.ago, LANGS,
    lang: computed(() => { version.value; return i.lang; }),
    dir: computed(() => { version.value; return i.dir; }),
    setLang: i.setLang
  };
}

export { LANGS };
