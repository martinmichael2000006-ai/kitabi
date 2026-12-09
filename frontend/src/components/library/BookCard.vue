<script setup>
/* كارت كتاب مجاني: نفس HTML freeCard في ../app.js. الروابط بقت router-link (/book/12 و /read/12) بدل #book/12. */
import { computed } from 'vue';
import { useI18n } from '../../i18n/index.js';
import { KBK } from './books.js';
import { freeLink } from './libraryFilter.js';
import BookCover from './BookCover.vue';

const props = defineProps({ id: { type: Number, required: true } });
const { t, lang } = useI18n();

/* lang.value هنا عشان الكارت يتحدّث لما اللغة تتغيّر (العنوان والمؤلف بيتجابوا باللغة الحالية) */
const book = computed(() => { void lang.value; return KBK.byKey('f' + props.id); });
const link = computed(() => freeLink(KBK, props.id));
</script>

<template>
  <article class="card">
    <RouterLink class="cl" :to="'/book/' + id"><BookCover :book="book" /><h3 dir="auto">{{ book.title }}</h3></RouterLink>
    <span class="muted" dir="auto">{{ book.author }}</span>
    <span class="tag ok">{{ t('bot.free') }}</span>
    <a v-if="link.external" class="btn sm" :href="link.to" target="_blank" rel="noopener noreferrer">{{ t('lib.open') }}</a>
    <RouterLink v-else class="btn sm" :to="link.to">{{ t('lib.read') }}</RouterLink>
  </article>
</template>
