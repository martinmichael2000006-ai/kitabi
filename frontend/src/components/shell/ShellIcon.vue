<script setup>
/* أيقونة KU.icon() من core.js الأصلي (مصدر واحد للـ paths). بيطلّع نفس الـ <svg> من غير عنصر لفّ. */
import { computed } from 'vue';

const props = defineProps({ name: { type: String, required: true } });
const inner = computed(() => {
  const KU = window.KU;
  return KU && KU.icon ? KU.icon(props.name).replace(/^<svg[^>]*>|<\/svg>$/g, '') : '';
});
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" class="ic-svg" v-html="inner" />
</template>
