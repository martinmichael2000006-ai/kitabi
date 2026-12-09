<script setup>
/* التوست (زي U.toast): نفس الأصناف toast / err، والرسالة جوه <span> */
import { toastState } from './adminState.js';
</script>

<template>
  <div :class="'toast' + (toastState.kind ? ' ' + toastState.kind : '')" :hidden="!toastState.msg"><span>{{ toastState.msg }}</span></div>
</template>
