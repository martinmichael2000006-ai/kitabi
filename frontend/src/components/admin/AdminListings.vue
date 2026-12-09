<script setup>
/* إعلانات البيع (R.listings في ../admin.js): نفس فكرة الطلبات — فلاتر LS + ترقيم صفحات من الـ API (الحد الأقصى للصفحة 50).
   الافتراضي بيعرض المعلّق (pending). seq بيحمي من رد قديم. */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AdminIcon from './AdminIcon.vue';
import AdminPager from './AdminPager.vue';
import ListingCard from './ListingCard.vue';
import { LIST_ADV, PAGE_SIZES, activeAdv, buildQuery, rangeError } from './adminQuery.js';
import { LS } from './adminState.js';
import { useAdminEnv } from './adminEnv.js';

const S = LS;
const env = useAdminEnv();
const { t, data, lookups } = env;
const STATUSES = ['pending', 'approved', 'reserved', 'sold', 'rejected', ''];

const rows = ref(null);     // null = أول تحميل
const meta = ref(null);
const counts = ref(null);
const error = ref('');
const busy = ref(false);
const advOpen = ref(activeAdv(S, LIST_ADV) > 0);
const bar = ref(null);
let seq = 0, alive = true;
onBeforeUnmount(() => { alive = false; });

const advN = computed(() => activeAdv(S, LIST_ADV));
const err = computed(() => rangeError(S));
const hasFilter = computed(() => advN.value || S.q || S.status !== 'pending'); // الافتراضي = المعلّق
const cnt = (s) => (counts.value ? (s === '' ? counts.value.all : counts.value[s] || 0) : '·');

function toPageTop() { const el = bar.value; if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); }

function load(scroll) {
  if (err.value) return;
  const my = ++seq, q = buildQuery(S, ['category', 'cond'], 'min_price', 'max_price');
  q.page = S.page; q.limit = S.limit; busy.value = true;
  Promise.all([data.listingsPage(q), data.listingsStats(false)]).then(([res, st]) => {
    if (my !== seq || !alive) return;
    if (!res.data.length && res.meta.page > 1) { S.page = Math.max(1, res.meta.pages); return load(); }
    const by = st.by_status || {};
    let all = 0; Object.keys(by).forEach((k) => { all += by[k]; });
    counts.value = { ...by, all };
    rows.value = res.data; meta.value = res.meta; error.value = ''; busy.value = false;
    if (scroll === true) toPageTop();
  }).catch((e) => { if (my === seq && alive) { busy.value = false; error.value = env.friendly(e); } });
}
load();
watch(env.tick, () => load()); // تحديث كل 45 ثانية

let deb = 0;
function onText(key, e) { S[key] = e.target.value.trim(); clearTimeout(deb); deb = setTimeout(() => { S.page = 1; load(); }, 320); }
function onSel(key, e) { S[key] = e.target.value; S.page = 1; load(); }
function setStatus(s) { S.status = s; S.page = 1; load(); }
function goPage(p) { S.page = p; load(true); }
function setLimit(v) { S.limit = v; S.page = 1; load(); }
function reset() {
  S.q = S.category = S.cond = S.from = S.to = S.min = S.max = ''; S.status = 'pending'; S.sort = 'newest'; S.page = 1;
  advOpen.value = false; rows.value = null; load();
}
function refresh() { data.refresh(); rows.value = null; load(); env.refreshBadges(); }
/* بعد تعديل: نحمّل القايمة (والبادچ لو الحالة اتغيّرت). reload = تحميل كامل بعد تعديل البيانات */
function changed(badges, reload) { if (reload) rows.value = null; load(); if (badges) env.refreshBadges(); }
</script>

<template>
  <div class="head"><h2>{{ t('adm.listings') }}</h2><button type="button" class="btn g sm" data-r @click="refresh">{{ t('common.refresh') }}</button></div>
  <div ref="bar" class="filters" id="ffbar"><label class="search" style="max-width:340px"><AdminIcon name="search" /><input id="lq" data-f="q" type="search" :value="S.q" :placeholder="t('adm.searchListings')" :aria-label="t('adm.searchListings')" @input="onText('q', $event)"></label><button v-for="s in STATUSES" :key="s" type="button" class="pill" :data-lst="s" :aria-pressed="S.status === s" @click="setStatus(s)">{{ s ? t('lst.' + s) : t('common.all') }} <span class="n" :data-cnt="s || 'all'">{{ cnt(s) }}</span></button><button type="button" class="btn g sm" data-adv aria-controls="advf" :aria-expanded="advOpen" @click="advOpen = !advOpen">{{ t('adm.f.more') }} <span class="tag" id="advn" :hidden="!advN">{{ advN }}</span></button><button type="button" class="btn g sm" id="rst" data-reset :hidden="!hasFilter" @click="reset">{{ t('adm.f.reset') }}</button></div>
  <div class="advf" id="advf" :hidden="!advOpen">
    <label class="fctl"><span>{{ t('common.category') }}</span><select data-f="category" @change="onSel('category', $event)"><option value="">{{ t('common.all') }}</option><option v-for="k in lookups.catKeys" :key="k" :value="k" :selected="S.category === k">{{ lookups.catName(k) }}</option></select></label>
    <label class="fctl"><span>{{ t('sell.cond') }}</span><select data-f="cond" @change="onSel('cond', $event)"><option value="">{{ t('adm.f.allConds') }}</option><option value="new" :selected="S.cond === 'new'">{{ lookups.condName('new') }}</option><option value="used" :selected="S.cond === 'used'">{{ lookups.condName('used') }}</option></select></label>
    <label class="fctl"><span>{{ t('adm.f.from') }}</span><input type="date" data-f="from" :value="S.from" @change="onSel('from', $event)"></label><label class="fctl"><span>{{ t('adm.f.to') }}</span><input type="date" data-f="to" :value="S.to" @change="onSel('to', $event)"></label>
    <label class="fctl"><span>{{ t('adm.f.minPrice') }}</span><input type="number" min="0" inputmode="numeric" data-f="min" :value="S.min" @input="onText('min', $event)"></label><label class="fctl"><span>{{ t('adm.f.maxPrice') }}</span><input type="number" min="0" inputmode="numeric" data-f="max" :value="S.max" @input="onText('max', $event)"></label>
    <label class="fctl"><span>{{ t('adm.f.sort') }}</span><select data-f="sort" @change="onSel('sort', $event)"><option v-for="k in ['newest', 'oldest', 'price_desc', 'price_asc']" :key="k" :value="k" :selected="S.sort === k">{{ t('adm.sort.' + k) }}</option></select></label>
  </div>
  <p class="fe" id="ofe" role="alert" :hidden="!err">{{ err ? t(err) : '' }}</p>
  <div id="lpgt"><AdminPager :meta="meta" :sizes="PAGE_SIZES.listings" second @page="goPage" @limit="setLimit" /></div>
  <div id="llist" style="display:grid;gap:.9rem" :style="busy ? 'opacity:.55' : ''" :aria-busy="busy ? 'true' : null">
    <div v-if="rows === null && !error" class="skel" style="height:240px"></div>
    <p v-else-if="error" class="empty">{{ error }}</p>
    <p v-else-if="!rows.length" class="empty">{{ t(S.q || S.status || advN ? 'adm.noMatch' : 'adm.noListings') }}</p>
    <template v-else><ListingCard v-for="l in rows" :key="l.id" :l="l" @changed="changed" /></template>
  </div>
  <div id="lpg"><AdminPager :meta="meta" :sizes="PAGE_SIZES.listings" @page="goPage" @limit="setLimit" /></div>
</template>
