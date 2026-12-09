<script setup>
/* شريط "وضع تجربة" (demoBar الأصلية): بيظهر لو مفيش Supabase */
import { shop } from './wire.js';
</script>

<template>
  <p v-if="!shop.live" class="demo">⚠️ {{ $t('demo.note') }}</p>
</template>
