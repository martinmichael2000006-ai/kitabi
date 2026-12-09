<script setup>
/* نفس <a class="skip"> في index.html. الضغطة بتركّز على #view من غير ما تغيّر الـ URL (الـ #view كان هيعدّي على الراوتر). */
import { useI18n } from '../../i18n/index.js';

const { t } = useI18n();
function skip() {
  const v = document.getElementById('view');
  if (v) v.focus();
}
</script>

<template>
  <a class="skip" href="#view" data-i18n="a11y.skip" @click.prevent="skip">{{ t('a11y.skip') }}</a>
</template>
