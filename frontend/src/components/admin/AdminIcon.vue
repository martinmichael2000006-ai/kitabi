<script setup>
/* أيقونة SVG بنفس شكل U.icon في ../core.js (viewBox 24 + class ic-svg) */
import { computed } from 'vue';
import { ICONS } from './adminIcons.js';

const props = defineProps({ name: { type: String, required: true }, cls: { type: String, default: '' } });
const html = computed(() => ICONS[props.name] || '');
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" :class="'ic-svg' + (cls ? ' ' + cls : '')" v-html="html"></svg>
</template>
