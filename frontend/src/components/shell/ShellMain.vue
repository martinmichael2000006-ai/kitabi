<script setup>
/* <main id="view" tabindex="-1"> زي index.html. الصفحة بتتحط في الـ slot (RouterView).
   زي route() القديمة: بعد كل تنقّل لو مفيش عنصر عليه التركيز، التركيز يروح لـ #view (للقارئ الشاشة ولوحة المفاتيح). */
import { nextTick, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

const route = useRoute();
const el = ref(null);
function focusView() {
  nextTick(() => { if (document.activeElement === document.body && el.value) el.value.focus({ preventScroll: true }); });
}
onMounted(focusView);
watch(() => route.fullPath, focusView);
</script>

<template>
  <main id="view" ref="el" tabindex="-1"><slot /></main>
</template>
