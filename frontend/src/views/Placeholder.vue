<script setup>
/* مكان مؤقت للمسارات لحد ما صفحاتها تتبني (المراحل الجاية). بيثبت إن الراوتر والحرّاس شغالين. */
defineProps({ arg: { type: String, default: '' } });
</script>

<template>
  <section class="ph">
    <h1>{{ $route.name }}</h1>
    <p v-if="arg" dir="ltr">arg: {{ arg }}</p>
    <p dir="ltr">{{ $route.fullPath }}</p>
  </section>
</template>

<style scoped>
.ph { max-width: 40rem; margin: 4rem auto; padding: 0 1rem; text-align: center; color: var(--muted); }
.ph h1 { color: var(--text); margin-bottom: .5rem; }
</style>
