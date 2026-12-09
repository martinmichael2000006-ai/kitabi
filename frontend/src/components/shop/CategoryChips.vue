<script setup>
/* شرائح الفئات (chipsHtml الأصلية). بتبعت الفئة المختارة ('' = الكل) */
import { CAT_KEYS } from './storeCatalog.js';
import { catName } from './wire.js';

defineProps({ cur: { type: String, default: '' }, id: { type: String, required: true } });
defineEmits(['pick']);
</script>

<template>
  <div :id="id" class="chips" role="group" :aria-label="$t('common.category')"><button type="button" class="chip" data-c="" :aria-pressed="cur === ''" @click="$emit('pick', '')">{{ $t('common.all') }}</button><button v-for="k in CAT_KEYS" :key="k" type="button" class="chip" :data-c="k" :aria-pressed="cur === k" @click="$emit('pick', k)">{{ catName(k) }}</button></div>
</template>
