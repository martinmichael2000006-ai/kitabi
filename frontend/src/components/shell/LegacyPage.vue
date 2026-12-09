<script setup>
/* مكان صفحة لسه legacy (الرئيسية / الكتاب / reader / طلب كتاب / السوق / المجتمع / الملف الشخصي / البيع): بيفتحها في الواجهة القديمة بنفس الاسم (#community..).
   بيتركّب في routes.js مكان Placeholder. لو مفيش مكان قديم معروف (أو هو نفس مكان Vue) ما بيعملش redirect
   عشان ما يلفّش في دايرة، وبيعرض ملاحظة للمطوّر. */
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { currentLegacyHref } from './nav.js';

const props = defineProps({ arg: { type: String, default: '' } });
const route = useRoute();
const href = computed(() => currentLegacyHref(route.name === 'home' ? '' : String(route.name || ''), props.arg));

onMounted(() => { if (href.value) window.location.replace(href.value); });
</script>

<template>
  <section v-if="!href" class="sec first">
    <div class="wrap">
      <p class="empty" dir="ltr">Legacy page "{{ String(route.name) }}": set VITE_LEGACY_URL (see frontend/.env.example).</p>
    </div>
  </section>
</template>
