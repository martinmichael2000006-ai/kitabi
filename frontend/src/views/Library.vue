<script>
/* حالة الفلاتر برا الكومبوننت: بتفضل لما تسيب الصفحة وترجع (زي state.lib في ../app.js). */
import { reactive } from 'vue';

const lib = reactive({ cat: '', q: '' });
</script>

<script setup>
/* /library: المكتبة المجانية (بحث + فلاتر). منقولة من pageLibrary / drawLib في ../app.js.
   client-side بالكامل: الكتب من KBK.FREE (data.js)، ومفيش API call. */
import { computed, ref, watch } from 'vue';
import { useI18n } from '../i18n/index.js';
import { KBK } from '../components/library/books.js';
import { applyArg, filterFree } from '../components/library/libraryFilter.js';
import BookCard from '../components/library/BookCard.vue';

/* arg جاي من الراوتر: /library/cat:nov أو /library/<كلمة بحث> */
const props = defineProps({ arg: { type: String, default: '' } });
const { t, tn, lang } = useI18n();

const text = ref(lib.q); // اللي مكتوب في الخانة (زي ما هو)، و lib.q هو نفسه بعد trim
watch(() => props.arg, (arg) => { Object.assign(lib, applyArg({ cat: lib.cat, q: lib.q }, arg)); text.value = lib.q; }, { immediate: true });

function onSearch() { lib.q = text.value.trim(); }

/* النتايج: بتتحسب من جديد مع أي تغيير في البحث أو التصنيف أو اللغة */
const rows = computed(() => { void lang.value; return filterFree(KBK, lib.cat, lib.q); });
</script>

<template>
  <section class="sec first">
    <div class="wrap">
      <div class="head">
        <div>
          <span class="seclabel"><svg viewBox="0 0 24 24" aria-hidden="true" class="ic-svg"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>{{ t('lib.label') }}</span>
          <h2>{{ t('lib.title') }}</h2>
          <p class="muted">{{ t('lib.sub') }}</p>
        </div>
        <p id="lres" class="muted" aria-live="polite">{{ tn('count.books', rows.length) }}</p>
      </div>
      <div class="tools">
        <label class="search"><svg viewBox="0 0 24 24" aria-hidden="true" class="ic-svg"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input id="lq" v-model="text" type="search" :placeholder="t('common.searchBook')" :aria-label="t('common.searchBook')" @input="onSearch"></label>
      </div>
      <div id="lchips" class="chips" role="group">
        <button type="button" class="chip" data-c="" :aria-pressed="String(lib.cat === '')" @click="lib.cat = ''">{{ t('common.all') }}</button>
        <button v-for="k in KBK.CAT_KEYS" :key="k" type="button" class="chip" :data-c="k" :aria-pressed="String(lib.cat === k)" @click="lib.cat = k">{{ t('cat.' + k) }}</button>
      </div>
      <div id="lgrid" class="grid">
        <BookCard v-for="b in rows" :id="b[0]" :key="b[0]" />
        <p v-if="!rows.length" class="empty">{{ t('market.noMatch') }}</p>
      </div>
    </div>
  </section>
</template>
