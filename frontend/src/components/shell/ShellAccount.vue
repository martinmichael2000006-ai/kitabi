<script setup>
/* <div class="acct" id="acct"> بنفس محتوى renderAcct() + toggleMenu() في app.js:
   - من غير حساب (زائر): زرار "دخول" بيفتح /login (guestOnly بقت تسمح للزائر).
   - مسجّل: زرار الأفاتار + الاسم الأول، وقايمة .menu.am (الملف، الطلبات، البيع، الأدمن، الإعدادات، الخروج).
   الاسم والصورة من kitabi_profile_get زي loadMyProfile() القديمة (مع Supabase بس). */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from '../../i18n/index.js';
import { api } from '../../services/index.js';
import { useAuthStore } from '../../stores/auth.js';
import { avatarModel } from './shellLogic.js';
import { useShellNav } from './nav.js';
import ShellIcon from './ShellIcon.vue';

const { t } = useI18n();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const { go } = useShellNav();

const menuOpen = ref(false);
const menuEl = ref(null);
const btnEl = ref(null);
const prof = ref({ id: null, name: '', avatar: '' });

const u = computed(() => auth.user);
const mine = computed(() => !!u.value && prof.value.id === u.value.id);
const name = computed(() => (mine.value && prof.value.name) || (u.value && u.value.name) || '');
const first = computed(() => (name.value || '').split(' ')[0] || '');
const av = computed(() => avatarModel({ name: name.value, avatar: mine.value ? prof.value.avatar : '' }, 34));

watch(() => u.value && u.value.id, (id) => {
  menuOpen.value = false;
  if (!id || !api.live) return;
  api.rpc('kitabi_profile_get', { p_uid: id }).then((p) => {
    if (p && p.exists && u.value && u.value.id === id) prof.value = { id, name: p.name || '', avatar: p.avatar || '' };
  }).catch(() => { });
}, { immediate: true });

function openLogin() {
  router.push({ name: 'login', query: route.fullPath !== '/' ? { redirect: route.fullPath } : {} });
}

/* إغلاق القايمة: ضغطة برّه، أو Escape. الضغطة جوه القايمة على مساحة فاضية ما بتقفلهاش (زي القديم) */
function onDoc(ev) {
  if (btnEl.value && btnEl.value.contains(ev.target)) return; // الزرار بيعمل toggle بنفسه
  if (menuEl.value && menuEl.value.contains(ev.target) && !ev.target.closest('a,button')) return;
  menuOpen.value = false;
}
function onKey(e) { if (e.key === 'Escape') menuOpen.value = false; }
let timer = 0;
function unlisten() { clearTimeout(timer); document.removeEventListener('click', onDoc, true); document.removeEventListener('keydown', onKey); }
watch(menuOpen, (o) => {
  unlisten();
  if (o) timer = setTimeout(() => { document.addEventListener('click', onDoc, true); document.addEventListener('keydown', onKey); }, 0);
});
onBeforeUnmount(unlisten);

function link(e, hash) { menuOpen.value = false; go(e, hash); }
function openSettings() { menuOpen.value = false; if (window.KSet) window.KSet.open('general'); }
function logout() { menuOpen.value = false; auth.signOut(); } // الحارس بيحوّل لـ /login بعد الخروج (main.js: authStore.onChange → recheck)
</script>

<template>
  <div class="acct" id="acct">
    <button v-if="!u" type="button" class="btn sm" id="loginbtn" @click="openLogin">{{ t('login.go') }}</button>
    <template v-else>
      <button id="acctbtn" ref="btnEl" type="button" class="acct-btn" :aria-label="name || first" aria-haspopup="menu" :aria-expanded="String(menuOpen)" @click.stop="menuOpen = !menuOpen">
        <span v-if="av.img" class="av" :style="av.base"><img :src="av.img" alt="" loading="lazy"></span>
        <span v-else class="av" :style="av.style" aria-hidden="true">{{ av.initials }}<ShellIcon v-if="av.icon" name="user" /></span>
        <span class="nm">{{ first }}</span>
      </button>
      <div v-if="menuOpen" ref="menuEl" class="menu am" role="menu">
        <div class="who">{{ u.email || '' }}</div>
        <a role="menuitem" href="#profile" @click="link($event, '#profile')"><ShellIcon name="user" />{{ t('menu.profile') }}</a>
        <a role="menuitem" href="#orders" @click="link($event, '#orders')"><ShellIcon name="box" />{{ t('menu.orders') }}</a>
        <a role="menuitem" href="#sell" @click="link($event, '#sell')"><ShellIcon name="tag" />{{ t('nav.sell') }}</a>
        <a v-if="u.admin" role="menuitem" href="#admin" @click="link($event, '#admin')"><ShellIcon name="shield" />{{ t('menu.admin') }}</a>
        <hr>
        <button type="button" role="menuitem" data-settings @click="openSettings"><ShellIcon name="gear" />{{ t('settings.title') }}</button>
        <button type="button" role="menuitem" data-logout @click="logout"><ShellIcon name="lock" />{{ t('menu.logout') }}</button>
      </div>
    </template>
  </div>
</template>
