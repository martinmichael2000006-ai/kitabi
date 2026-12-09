<script setup>
/* أيقونة SVG بنفس markup الأصل (U.icon). المسارات ثابتة من util.js */
import { ICONS } from './util.js';

defineProps({ name: { type: String, required: true } });
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" class="ic-svg" v-html="ICONS[name]"></svg>
</template>
