<script setup>
/* ترقيم الصفحات (زي pager() في ../admin.js). الصفحات من meta اللي راجعة من الـ API: { page, limit, total, pages }.
   second = النسخة اللي فوق القايمة (نفس الـ nav بس الـ aria-label بيضيف رقم 2). */
import { computed } from 'vue';
import { pageNumbers } from './adminQuery.js';
import { useAdminEnv } from './adminEnv.js';

const props = defineProps({ meta: { type: Object, default: null }, sizes: { type: Array, required: true }, second: Boolean });
const emit = defineEmits(['page', 'limit']);
const { t, n } = useAdminEnv();

const nums = computed(() => (props.meta ? pageNumbers(props.meta.page, props.meta.pages) : []));
const label = computed(() => t('pg.nav') + (props.second ? ' · ' + n(2) : ''));
</script>

<template>
  <nav v-if="meta && meta.total" class="pager" :aria-label="label"><span class="muted">{{ t('pg.showing', { from: n((meta.page - 1) * meta.limit + 1), to: n(Math.min(meta.total, meta.page * meta.limit)), total: n(meta.total) }) }}</span><div class="pgn">
    <button type="button" class="pill" :data-pg="meta.page - 1" :disabled="meta.page <= 1" @click="emit('page', meta.page - 1)">{{ t('pg.prev') }}</button>
    <template v-for="(x, i) in nums" :key="i"><span v-if="x === '…'" class="muted" aria-hidden="true">…</span><button v-else type="button" class="pill" :data-pg="x" :aria-pressed="x === meta.page" :aria-current="x === meta.page ? 'page' : null" :aria-label="t('pg.goto', { p: x })" @click="emit('page', x)">{{ n(x) }}</button></template>
    <button type="button" class="pill" :data-pg="meta.page + 1" :disabled="meta.page >= meta.pages" @click="emit('page', meta.page + 1)">{{ t('pg.next') }}</button></div>
    <label class="pgl">{{ t('pg.perPage') }} <select data-limit @change="emit('limit', +$event.target.value)"><option v-for="s in sizes" :key="s" :value="s" :selected="s === meta.limit">{{ s }}</option></select></label></nav>
</template>
