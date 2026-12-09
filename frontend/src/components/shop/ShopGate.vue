<script setup>
/* بوابة "سجّل دخولك" (gate الأصلية) */
import { useRouter } from 'vue-router';
import ShopIcon from './ShopIcon.vue';
import ShopLink from './ShopLink.vue';
import { needLogin } from './wire.js';

defineProps({ reason: { type: String, required: true }, icon: { type: String, default: 'lock' } });
const router = useRouter();
</script>

<template>
  <section class="sec first"><div class="wrap"><div class="gate"><span class="gic"><ShopIcon :name="icon" /></span><h2>{{ $t('gate.title') }}</h2><p class="muted">{{ $t(reason) }}</p><div class="row"><button type="button" class="btn" @click="needLogin(router)">{{ $t('login.go') }}</button><ShopLink class="btn g" to="/">{{ $t('gate.home') }}</ShopLink></div></div></div></section>
</template>
