<script setup>
/* الـ shell بتاع الواجهة القديمة (index.html) حوالين الصفحات: skip link + إعلان + هيدر + <main id="view"> + فوتر + توست.
   /login (meta.guestOnly) بتتعرض لوحدها من غير هيدر ولا فوتر، زي القديم لما #app كان مخفي وشاشة الدخول (#login-view) ملاية الصفحة.
   الأجزاء الـ legacy (i18n.js, core.js, settings.js, lang/*.js) متحمّلة من index.html. الجسر بيربطها بـ Vue قبل أول رسمة. */
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { installLegacyBridge } from './components/shell/legacyBridge.js';
import ShellSkipLink from './components/shell/ShellSkipLink.vue';
import ShellAnnounce from './components/shell/ShellAnnounce.vue';
import ShellHeader from './components/shell/ShellHeader.vue';
import ShellMain from './components/shell/ShellMain.vue';
import ShellFooter from './components/shell/ShellFooter.vue';
import ShellToast from './components/shell/ShellToast.vue';

installLegacyBridge();
const route = useRoute();
const bare = computed(() => !!(route.meta && route.meta.guestOnly));
</script>

<template>
  <ShellSkipLink />
  <ShellAnnounce />
  <RouterView v-if="bare" />
  <template v-else>
    <ShellHeader />
    <ShellMain><RouterView /></ShellMain>
    <ShellFooter />
  </template>
  <ShellToast />
</template>
