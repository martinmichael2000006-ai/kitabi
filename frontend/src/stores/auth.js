/* كتابي: store الحساب. غلاف رفيع على services/auth (المنطق كله هناك، بنفس سلوك ../auth.js). */
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { auth, authState } from '../services/index.js';

export const useAuthStore = defineStore('auth', () => {
  const ready = ref(false);
  const guest = ref(auth.isGuest());
  const loggingOut = ref(false);
  const authError = ref(null); // خطأ رجوع جوجل (auth.authError القديم): صفحة الدخول بتعرضه وتصفّره بـ takeAuthError()

  const user = computed(() => authState.user);
  const loggedIn = computed(() => !!authState.user);
  const isAdmin = computed(() => !!(authState.user && authState.user.admin));
  const role = computed(() => (authState.user && authState.user.role) || null);

  auth.onChange(() => { guest.value = auth.isGuest(); });

  /* بيشتغل مرة واحدة قبل الراوتر: رجوع جوجل + استرجاع الجلسة + صلاحيات الأدمن */
  async function init() {
    try { await auth.init(); } catch (e) { /* زي القديم: فشل الاسترجاع ما يمنعش التشغيل */ }
    guest.value = auth.isGuest();
    authError.value = auth.authError || null;
    ready.value = true;
    return { returnTo: auth.returnTo, authError: authError.value };
  }
  function takeAuthError() { const e = authError.value; authError.value = null; return e; }
  const signIn = (email, pw, remember) => auth.signIn(email, pw, remember);
  const signUp = (name, email, pw, remember) => auth.signUp(name, email, pw, remember);
  const forgot = (email) => auth.forgot(email);
  const google = (returnTo) => auth.google(returnTo);
  function continueAsGuest() { auth.setGuest(true); guest.value = true; }
  async function signOut() {
    loggingOut.value = true; // الراوتر ما يحطّش redirect=الصفحة الحالية بعد تسجيل الخروج الصريح
    try { await auth.signOut(); } finally { loggingOut.value = false; }
  }
  const refreshMe = () => auth.refreshMe();
  const can = (perm) => auth.can(perm);
  const onChange = (fn) => auth.onChange(fn);
  const nice = (e) => auth.nice(e);

  return { ready, guest, loggingOut, authError, takeAuthError, user, loggedIn, isAdmin, role, init, signIn, signUp, forgot, google, continueAsGuest, signOut, refreshMe, can, onChange, nice };
});
