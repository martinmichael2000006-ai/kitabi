<script setup>
/* غلاف الكتاب (U.coverBox الأصلية). alt = بدائل مفصولة بـ | تتجرّب بالترتيب لو الصورة وقعت، وبعدها بيظهر العنوان بس. */
import { ref } from 'vue';

const props = defineProps({
  title: { type: String, default: '' }, author: { type: String, default: '' },
  img: { type: String, default: '' }, alt: { type: String, default: '' }, eager: Boolean
});
const src = ref(props.img);
const alts = ref(props.alt ? props.alt.split('|') : []);

function onError() {
  if (alts.value.length) src.value = alts.value.shift(); // جرّب البديل اللي بعده
  else src.value = ''; // خلصت البدائل: اعرض العنوان
}
</script>

<template>
  <div class="cover" :class="{ nocover: !src }"><img v-if="src" :src="src" :data-alt="alts.length ? alts.join('|') : null" alt="" :loading="eager ? 'eager' : 'lazy'" decoding="async" referrerpolicy="no-referrer" @error="onError"><span class="ct">{{ title }}<small>{{ author }}</small></span></div>
</template>
