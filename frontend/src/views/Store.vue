<script>
import { reactive } from 'vue';
/* حالة الفلاتر على مستوى الملف: بتفضل لما تخرج من الصفحة وترجع (زي stt في ../shop.js) */
const stt = reactive({ cat: '', q: '', sort: 'def', limit: 24 });
</script>

<script setup>
/* صفحة /store: كتالوج المتجر. client-side بالكامل زي الأصل (الكتب من data.js، والأسعار من تعديلات الأدمن). */
import { computed, onMounted, ref } from 'vue';
import '../components/shop/shopStyles.js';
import DemoBar from '../components/shop/DemoBar.vue';
import ShopIcon from '../components/shop/ShopIcon.vue';
import ShopLink from '../components/shop/ShopLink.vue';
import ShopCover from '../components/shop/ShopCover.vue';
import CategoryChips from '../components/shop/CategoryChips.vue';
import { catalog, catName, loadStoreOnce, money } from '../components/shop/wire.js';
import { fadeView } from '../components/shop/util.js';

defineProps({ arg: { type: String, default: '' } }); // الراوتر بيبعتها، الصفحة مش محتاجاها

const ready = ref(false);
const rows = computed(() => (ready.value ? catalog.filterSort(catalog.storeList(), stt) : []));
const shown = computed(() => rows.value.slice(0, stt.limit));

onMounted(() => {
  fadeView();
  loadStoreOnce().finally(() => { ready.value = true; });
});

function onQ(e) { stt.q = e.target.value.trim(); stt.limit = 24; }
function onPick(c) { stt.cat = c; stt.limit = 24; }
</script>

<template>
  <section class="sec first"><div class="wrap">
    <DemoBar />
    <div class="head"><div><span class="seclabel gold"><ShopIcon name="tag" />{{ $t('store.label') }}</span><h2>{{ $t('store.title') }}</h2><p class="muted">{{ $t('store.sub') }}</p></div><p id="stres" class="muted" aria-live="polite">{{ ready ? $tn('count.books', rows.length) : '' }}</p></div>
    <div class="tools"><label class="search"><ShopIcon name="search" /><input id="stq" type="search" :placeholder="$t('common.searchBook')" :value="stt.q" :aria-label="$t('common.searchBook')" @input="onQ"></label><select id="stsort" v-model="stt.sort" :aria-label="$t('common.sort')" @change="stt.limit = 24"><option value="def">{{ $t('sort.def') }}</option><option value="low">{{ $t('sort.low') }}</option><option value="high">{{ $t('sort.high') }}</option></select></div>
    <CategoryChips id="stchips" :cur="stt.cat" @pick="onPick" />
    <div id="stgrid" class="grid">
      <template v-if="ready">
        <p v-if="!rows.length" class="empty">{{ $t('market.noMatch') }}</p>
        <article v-for="s in shown" :key="s.idx" class="card"><ShopLink class="cl" :to="'/request/' + s.idx"><span v-if="!s.inStock" class="pbadge out">{{ $t('store.out') }}</span><ShopCover :title="s.title" :author="s.author" :img="s.cover" :alt="s.fallback" /><h3 dir="auto">{{ s.title }}</h3></ShopLink><span class="muted" dir="auto">{{ s.author }} · {{ catName(s.cat) }}</span><b v-if="s.price != null" class="price">{{ money(s.price) }}</b><span v-else class="price none">{{ $t('store.priceOnConfirm') }}</span><ShopLink class="btn sm" :to="'/request/' + s.idx">{{ $t(s.inStock ? 'store.order' : 'store.details') }}</ShopLink></article>
      </template>
    </div>
    <p style="text-align:center;margin-block-start:1.6rem"><button id="stmore" type="button" class="btn g" :hidden="!ready || rows.length <= stt.limit" @click="stt.limit += 24">{{ $t('common.showMore') }}</button></p>
  </div></section>
</template>
