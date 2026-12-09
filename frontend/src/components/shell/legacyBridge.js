/* كتابي: الجسر بين scripts الواجهة القديمة (بتتحمّل من الجذر في index.html: i18n.js + lang/*.js + core.js + settings.js)
   وتطبيق Vue. بيتنادى مرة واحدة من App.vue قبل ما الـ shell يترسم. مفيش أي كود هنا بيتنفّذ كـ inline script.

   اللي بيعمله:
   1) window.KA / window.KAPI: settings.js بيقرا KA.user (بناء المودال) و KAPI.deleteMyData (زرار "امسح بياناتي"). بنوفّرهم من خدمات Vue.
   2) اللغة: I18N القديم و i18n بتاع Vue بيتزامنوا في الاتجاهين (اختيار اللغة من مودال settings.js بيغيّر الاتنين).
   3) الإعدادات: KSet القديم و stores/settings بيتزامنوا (نفس مفتاح kset، فمفيش حد يكتب فوق التاني).
   4) روابط privacy.html / terms.html جوه مودال settings.js نسبية، وبتتكسر في المسارات العميقة (/book/12): بنصلّحها بدون لمس settings.js. */
import { watch } from 'vue';
import { i18n } from '../../i18n/index.js';
import { api, auth, authState } from '../../services/index.js';
import { useSettingsStore } from '../../stores/settings.js';
import { settingsDiff } from './shellLogic.js';

let state = null; // null = لسه، true/false = اتجرّب

export function legacyReady() {
  const w = typeof window !== 'undefined' ? window : {};
  return !!(w.I18N && w.KU && w.KSet);
}

/* توست الواجهة القديمة (بيكتب في #toast اللي ShellToast بيرسمه). الصفحات الجديدة تنادي ده بدل ما تعمل توست خاص بيها */
export function toast(msg, opts) {
  if (typeof window !== 'undefined' && window.KU && window.KU.toast) window.KU.toast(msg, opts);
}

export function installLegacyBridge() {
  if (state != null) return state;
  if (!legacyReady()) {
    state = false;
    console.warn('[shell] i18n.js / core.js / settings.js مش متحمّلين: زرار اللغة والتوست مش هيشتغلوا. اتأكد إن frontend/index.html فيه الـ script tags.');
    return state;
  }
  const w = window, L = w.I18N, K = w.KSet;

  /* 1) KA / KAPI (مش موجودين لأن auth.js وapi.js القديمين مش متحمّلين) */
  if (!w.KA) {
    w.KA = {
      get user() { return authState.user; },
      isGuest: () => auth.isGuest(),
      can: (p) => auth.can(p),
      onChange: (f) => auth.onChange(f)
    };
  }
  if (!w.KAPI) {
    w.KAPI = {
      live: api.live,
      deleteMyData: () => (api.live ? api.rpc('kitabi_delete_my_data') : Promise.reject(new Error('demo')))
    };
  }

  /* 2) اللغة. i18n الجديد اتظبط في main.js قبل ما نوصل هنا، فالقديم هو اللي بيلحق بيه */
  if (L.lang !== i18n.lang) L.setLang(i18n.lang, true);
  L.onChange((l) => { if (i18n.lang !== l) i18n.setLang(l); });
  i18n.onChange((l) => { if (L.lang !== l) L.setLang(l); });

  /* 3) الإعدادات */
  const store = useSettingsStore();
  const pull = () => { const d = settingsDiff(K.all(), store.settings); for (const k in d) store.settings[k] = d[k]; };
  pull();
  K.onChange(pull);
  watch(() => ({ ...store.settings }), (now) => { for (const k in now) if (K.get(k) !== now[k]) K.set(k, now[k], true); }, { deep: true });

  /* 4) روابط الخصوصية والشروط جوه المودال */
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('.modal a[href="privacy.html"], .modal a[href="terms.html"]');
    if (!a || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    window.location.assign('/' + a.getAttribute('href'));
  });

  state = true;
  return state;
}
