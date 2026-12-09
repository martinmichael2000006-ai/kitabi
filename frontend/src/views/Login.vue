<script setup>
/* /login: شاشة الدخول. الـ HTML من #login-view في ../index.html، والمنطق من الدخول والزائر في ../app.js.
   الفرق الوحيد في الـ validation: رسائل الحقول بتظهر في عنصر الخطأ الموجود (#err) من غير عنصر .fe جديد. */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n, LANGS } from '../i18n/index.js';
import { useAuthStore } from '../stores/auth.js';
import { useSettingsStore } from '../stores/settings.js';
import { safePath } from '../router/guards.js';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const settings = useSettingsStore();
const { t, lang } = useI18n();

const mode = ref('in'); // 'in' دخول | 'up' حساب جديد
const vals = reactive({ ln: '', li: '', lp: '' });
const remember = ref(true);
const showPw = ref(false);
const busy = ref(false);
const li = ref(null); // خانة الإيميل (للتركيز)

/* رسالة عامة (خطأ السيرفر / تم الإرسال / تأكيد الإيميل) + رسائل الحقول: الاتنين بيتعرضوا في #err */
const note = ref(null); // { text, ok }
const fe = reactive({ ln: '', li: '', lp: '' }); // رسالة كل حقل ('' = سليم)
const fieldMsg = computed(() => fe.ln || fe.li || fe.lp);
const shown = computed(() => (fieldMsg.value ? { text: fieldMsg.value, ok: false } : note.value));

function setNote(text, ok) { note.value = text ? { text, ok: !!ok } : null; }

/* قواعد الحقول: نفس LOGIN_RULES */
const RULES = {
  ln: (v) => (mode.value === 'up' && !v.trim() ? t('login.needName') : ''),
  li: (v) => { v = v.trim(); return !v ? t('login.needEmail') : (/^[^\s@]+@[^\s@]+$/.test(v) ? '' : t('auth.err.email')); },
  lp: (v) => (!v ? t('login.fill') : (mode.value === 'up' && v.length < 8 ? t('auth.err.weak') : ''))
};
function checkField(id) {
  fe[id] = RULES[id](vals[id]);
  if (fe[id]) note.value = null; // رسالة الحقل أهم من أي رسالة قديمة
  return !fe[id];
}

/* validation لحظي: عند الخروج من الحقل (لو اتكتب فيه حاجة)، وبعدين مع كل كتابة لحد ما يتصلّح */
const touched = { ln: false, li: false, lp: false };
function onInput(id) { touched[id] = true; if (fe[id] || (id === 'lp' && mode.value === 'up')) checkField(id); }
function onBlur(id) { if (touched[id] || vals[id]) { touched[id] = true; checkField(id); } }

function setMode(m) {
  mode.value = m; note.value = null;
  fe.ln = fe.li = fe.lp = '';
}
watch(lang, () => setMode(mode.value)); // زي القديم: تغيير اللغة بيصفّر الرسائل

/* بعد النجاح: رجوع للصفحة اللي كان رايحلها (redirect في الرابط، مسار داخلي بس) */
const target = () => safePath(route.query.redirect);

async function submit() {
  note.value = null;
  const bad = ['ln', 'li', 'lp'].filter((id) => !checkField(id));
  if (bad.length) { document.getElementById(bad[0]).focus(); return; }
  /* (القديم كان بيعيد فحص الفاضي والـ 8 حروف هنا، بس checkField فوق بيغطيهم) */
  busy.value = true;
  try {
    const em = vals.li.trim();
    const r = mode.value === 'in' ? await auth.signIn(em, vals.lp, remember.value) : await auth.signUp(vals.ln.trim(), em, vals.lp, remember.value);
    if (r && r.needConfirm) { setNote(t('login.confirm'), true); return; }
    router.replace(target());
  } catch (x) { setNote(auth.nice(x)); } finally { busy.value = false; }
}

function guest() { auth.continueAsGuest(); router.replace(target()); }
function google() { note.value = null; auth.google(target()).catch((e) => setNote(auth.nice(e))); }
async function forgot() {
  const em = vals.li.trim();
  if (!em) { setNote(t('login.needEmail')); li.value.focus(); return; }
  try { await auth.forgot(em); setNote(t('login.resetSent'), true); } catch (e) { setNote(auth.nice(e)); }
}

/* زر الثيم (js-theme) بيبدّل فاتح/غامق. زر اللغة (js-lang) في الأصل بيفتح مودال الإعدادات (settings.js)، وده شغل الهيدر/الإعدادات في شات تاني: هنا شكله بس من غير handler. */

/* الشريط الجانبي: نفس الأعمدة اللي كان بيرسمها app.js */
const MINI = [['k0', 90], ['k1', 120], ['k2', 100], ['k3', 130], ['k4', 85], ['k5', 110], ['k0', 140]];

let timer;
onMounted(() => {
  const e = auth.takeAuthError(); // خطأ رجوع جوجل (لو فيه)
  if (e) setNote(e);
  timer = setTimeout(() => li.value && li.value.focus(), 60);
});
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div id="login-view">
    <div class="shell">
      <aside class="side" aria-hidden="true">
        <div><div class="logo">كتابي</div><p>{{ t('login.side') }}</p></div>
        <div id="login-mini" class="lmini"><i v-for="(x, i) in MINI" :key="i" :class="x[0]" :style="{ '--h': x[1] + 'px', '--n': i }"></i></div>
      </aside>
      <div class="auth">
        <h1 class="sr">كتابي</h1>
        <div class="bar-top">
          <button id="login-close" type="button" class="btn g sm" hidden>{{ t('login.back') }}</button><span></span>
          <div class="row"><button type="button" class="btn g ic js-lang" :aria-label="t('settings.language')"><span class="ic-svg" data-lang-short>{{ LANGS[lang].short }}</span></button>
            <button type="button" class="btn g ic js-theme" :aria-label="t('settings.theme')" @click="settings.toggleTheme()"><svg viewBox="0 0 24 24" class="sun ic-svg"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></svg><svg viewBox="0 0 24 24" class="moon ic-svg"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg></button></div>
        </div>
        <div id="login-reason" class="alert reason" hidden></div>
        <div id="err" class="alert" :class="{ okm: shown && shown.ok }" role="alert" :hidden="!shown">{{ shown ? shown.text : '' }}</div>
        <div class="tabs" role="tablist"><button id="t-in" type="button" role="tab" :aria-selected="String(mode === 'in')" @click="setMode('in')">{{ t('login.tabIn') }}</button><button id="t-up" type="button" role="tab" :aria-selected="String(mode === 'up')" @click="setMode('up')">{{ t('login.tabUp') }}</button></div>
        <button id="gbtn" type="button" class="btn g gbtn" @click="google"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.7-4-13.6-9.7l-7.8 6.1C6.5 42.6 14.6 48 24 48z"/></svg><span>{{ t('login.google') }}</span></button>
        <p class="or"><span>{{ t('login.orEmail') }}</span></p>
        <form id="f-in" novalidate @submit.prevent="submit">
          <label id="l-name" for="ln" :hidden="mode === 'in'"><span>{{ t('login.name') }}</span><span id="w-ln" class="inp" :data-bad="fe.ln ? '1' : null"><input id="ln" v-model="vals.ln" type="text" autocomplete="name" maxlength="40" :aria-invalid="fe.ln ? 'true' : null" :aria-describedby="fe.ln ? 'err' : null" @input="onInput('ln')" @blur="onBlur('ln')"></span></label>
          <label for="li"><span>{{ t('login.email') }}</span><span id="w-li" class="inp" :data-bad="fe.li ? '1' : null"><input id="li" ref="li" v-model="vals.li" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required :aria-invalid="fe.li ? 'true' : null" :aria-describedby="fe.li ? 'err' : null" @input="onInput('li')" @blur="onBlur('li')"></span></label>
          <label for="lp"><span>{{ t('login.password') }}</span><span id="w-lp" class="inp" :data-bad="fe.lp ? '1' : null"><input id="lp" v-model="vals.lp" :type="showPw ? 'text' : 'password'" :autocomplete="mode === 'in' ? 'current-password' : 'new-password'" required :aria-invalid="fe.lp ? 'true' : null" :aria-describedby="fe.lp ? 'err' : null" @input="onInput('lp')" @blur="onBlur('lp')"><button id="eye" type="button" :aria-pressed="String(showPw)" aria-controls="lp" @click="showPw = !showPw">{{ t(showPw ? 'login.hide' : 'login.show') }}</button></span></label>
          <label class="chk"><input id="rem" v-model="remember" type="checkbox"> <span>{{ t('login.remember') }}</span></label>
          <button id="lgo" class="btn" type="submit" :disabled="busy">{{ busy ? t('login.wait') : t(mode === 'in' ? 'login.go' : 'login.create') }}</button>
          <button id="forgot" type="button" class="note linkbtn" :hidden="mode === 'up'" @click="forgot">{{ t('login.forgot') }}</button>
        </form>
        <div class="guestbox"><p class="or"><span>{{ t('login.or') }}</span></p>
          <button id="guest-btn" type="button" class="btn g gbtn" @click="guest"><svg viewBox="0 0 24 24" class="ic-svg" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg><span>{{ t('login.guest') }}</span></button>
          <p class="hint">{{ t('login.guestNote') }}</p></div>
      </div>
    </div>
  </div>
</template>
