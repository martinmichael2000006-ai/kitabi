<script setup>
/* غلاف الكتاب: نفس HTML الـ U.coverBox في ../core.js (div.cover > img + span.ct > small).
   لو الصورة وقعت بنجرّب البدائل (data-alt) واحد ورا التاني، ولو خلصت بنعرض العنوان بس (nocover):
   ده نفس معالج error العام في core.js، بس بحالة Vue بدل ما نمسح العنصر بإيدينا. */
import { ref } from 'vue';
import { coverSrc } from './libraryFilter.js';

const props = defineProps({ book: { type: Object, required: true } });
const base = import.meta.env.BASE_URL || '/';

const queue = ref(props.book.alt ? props.book.alt.split('|') : []); // البدائل المتبقية
const src = ref(coverSrc(props.book.img, base));
const failed = ref(!props.book.img);

function onError() {
  if (queue.value.length) {
    src.value = coverSrc(queue.value[0], base);
    queue.value = queue.value.slice(1);
  } else failed.value = true;
}
</script>

<template>
  <div class="cover" :class="{ nocover: failed }">
    <img v-if="!failed" :src="src" :data-alt="queue.length ? queue.join('|') : null" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="onError">
    <span class="ct">{{ book.title }}<small>{{ book.author || '' }}</small></span>
  </div>
</template>
