/* كتابي: التنقّل من الـ shell. الـ href في الـ HTML بيفضل #library / #community.. زي القديم بالظبط (فلو اتفتح في تبويب جديد
   main.js بيحوّله لمسار)، لكن الضغطة العادية بتروح للراوتر، أو للواجهة القديمة لو الصفحة لسه legacy. */
import { useRouter } from 'vue-router';
import { hashTarget, isLegacyPage, legacyBaseOf, legacyHref } from './shellLogic.js';

const ENV = (import.meta && import.meta.env) || {};

export function currentLegacyHref(name, arg) {
  const appBase = ENV.BASE_URL || '/';
  return legacyHref(name, arg, { legacyBase: legacyBaseOf(ENV.VITE_LEGACY_URL, appBase), appBase, origin: window.location.origin });
}

export function useShellNav() {
  const router = useRouter();
  /* بيرجّع true لو اتعامل مع الضغطة. ضغطة بـ Ctrl/Cmd/Shift أو زرار وسط بتسيبها للمتصفح */
  function go(e, hash) {
    if (e && (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return false;
    const t = hashTarget(hash);
    if (!t) return false;
    if (e) e.preventDefault();
    const legacy = isLegacyPage(t.name) ? currentLegacyHref(t.name, t.arg) : null;
    if (legacy) { window.location.assign(legacy); return true; }
    router.push(t.path);
    return true;
  }
  return { go };
}
