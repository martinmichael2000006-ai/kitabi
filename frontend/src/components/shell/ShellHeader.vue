<script setup>
/* <header class="top"> بنفس HTML وclasses وids الـ index.html (navtoggle, logo, nav#nav, nav-slot, js-theme, gear, cartbtn, acct).
   - زرار الثيم (.js-theme) وزرار اللغة (.js-lang): من غير @click هنا. settings.js الأصلي بيمسكهم بالـ delegation على document،
     ولو ضفنا handler كمان الثيم هيتبدّل مرتين.
   - الترجمة: data-i18n-aria موجودة زي القديم، وVue بيرسم القيمة بنفسه.
   - nav: aria-current على التبويب النشط (meta.nav)، وقايمة الموبايل بتتفتح بـ .open وتتقفل بضغطة رابط أو Escape. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from '../../i18n/index.js';
import { NAV_ITEMS, cartCountOf, cartLabel, navOf } from './shellLogic.js';
import { useShellNav } from './nav.js';
import ShellAccount from './ShellAccount.vue';

const { t } = useI18n();
const route = useRoute();
const { go } = useShellNav();

const navOpen = ref(false);
const active = computed(() => navOf(route));

function readCart() { try { return cartCountOf(localStorage.getItem('kc')); } catch (e) { return 0; } }
const cartN = ref(readCart());
const cartName = computed(() => cartLabel(t('nav.cart'), cartN.value));
function refreshCart() { cartN.value = readCart(); }

/* أيقونة الترس: نفس اللي settings.js كان بيحقنه في #gear-ic */
const gearInner = computed(() => (window.KU && window.KU.icon ? window.KU.icon('gear').replace(/^<svg[^>]*>|<\/svg>$/g, '') : ''));
function openSettings() { if (window.KSet) window.KSet.open('general'); }

function link(e, hash) { navOpen.value = false; go(e, hash); }
function onKey(e) { if (e.key === 'Escape') navOpen.value = false; }

onMounted(() => {
  window.addEventListener('keydown', onKey);
  window.addEventListener('storage', refreshCart);
  window.addEventListener('kitabi:cart', refreshCart); // الصفحات اللي بتغيّر السلة تبعت: window.dispatchEvent(new Event('kitabi:cart'))
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('storage', refreshCart);
  window.removeEventListener('kitabi:cart', refreshCart);
});
watch(() => route.fullPath, refreshCart);
</script>

<template>
  <header class="top"><h1 class="sr">كتابي</h1><div class="wrap">
    <button type="button" class="btn g ic navtoggle" id="navtoggle" :aria-expanded="String(navOpen)" aria-controls="nav" data-i18n-aria="nav.menu" :aria-label="t('nav.menu')" @click="navOpen = !navOpen"><svg viewBox="0 0 24 24" class="ic-svg"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
    <a class="logo" href="#" aria-label="كتابي" @click="link($event, '#')"><span class="logo-mark" aria-hidden="true"></span>كتابي</a>
    <nav class="nav" :class="{ open: navOpen }" id="nav" aria-label="القائمة">
      <a v-for="n in NAV_ITEMS" :key="n.id" :href="'#' + n.id" :data-nav="n.id" :data-i18n="n.key" :aria-current="active === n.id ? 'page' : null" @click="link($event, '#' + n.id)">{{ t(n.key) }}</a>
      <span class="slot" id="nav-slot"></span>
    </nav>
    <div class="tools-r">
      <button type="button" class="btn g ic js-theme" data-i18n-aria="settings.theme" :aria-label="t('settings.theme')"><svg viewBox="0 0 24 24" class="sun ic-svg"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></svg><svg viewBox="0 0 24 24" class="moon ic-svg"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg></button>
      <button type="button" class="btn g ic" id="gear" data-i18n-aria="settings.title" :aria-label="t('settings.title')" aria-haspopup="dialog" @click="openSettings"><svg viewBox="0 0 24 24" class="ic-svg" id="gear-ic" v-html="gearInner"></svg></button>
      <a class="btn g ic" id="cartbtn" href="#cart" :aria-label="cartName" @click="link($event, '#cart')"><svg viewBox="0 0 24 24" class="ic-svg" aria-hidden="true"><path d="M3 4h2.5l2.2 10.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 8H6.2"/><circle cx="9.5" cy="19" r="1.2"/><circle cx="17" cy="19" r="1.2"/></svg><span class="cn" id="cartn" :hidden="!cartN">{{ cartN }}</span></a>
      <ShellAccount />
    </div>
  </div></header>
</template>
