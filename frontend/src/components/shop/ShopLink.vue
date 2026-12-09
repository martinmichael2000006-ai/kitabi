<script setup>
/* رابط داخلي بنفس شكل <a href> الأصلي (من غير كلاسات router-link-active). */
import { computed } from 'vue';
import { useRouter } from 'vue-router';

const props = defineProps({ to: { type: String, required: true } });
const router = useRouter();
const href = computed(() => router.resolve(props.to).href);

function go(e) {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  router.push(props.to);
}
</script>

<template>
  <a :href="href" @click="go"><slot /></a>
</template>
