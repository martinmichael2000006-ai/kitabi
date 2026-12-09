<script setup>
/* الطلبات (R.orders في ../admin.js): بحث + أزرار حالة + فلاتر متقدّمة + ترتيب، وترقيم صفحات server-side.
   الفلاتر في OS (adminState) بتتحوّل لـ query الـ API (buildQuery) + page/limit، والرد { data, meta } بيرسم القايمة والـ pager.
   seq بيحمي من رد قديم يكتب فوق رد أحدث. */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AdminIcon from './AdminIcon.vue';
import AdminPager from './AdminPager.vue';
import OrderCard from './OrderCard.vue';
import { ORDER_ADV, PAGE_SIZES, activeAdv, buildQuery, rangeError, toCsv } from './adminQuery.js';
import { OS, toast } from './adminState.js';
import { useAdminEnv } from './adminEnv.js';

const S = OS;
const env = useAdminEnv();
const { t, data } = env;
const STATUSES = ['', 'new', 'confirmed', 'shipped', 'delivered', 'cancelled'];

const govs = ref(null);     // null = لسه بيتحمّل (بيظهر skeleton)
const rows = ref(null);     // null = أول تحميل
const meta = ref(null);
const counts = ref(null);   // { all, new, ... } أرقام أزرار الحالة
const error = ref('');
const busy = ref(false);
const advOpen = ref(activeAdv(S, ORDER_ADV) > 0);
const bar = ref(null);
let seq = 0, alive = true;
onBeforeUnmount(() => { alive = false; });

const advN = computed(() => activeAdv(S, ORDER_ADV));
const err = computed(() => rangeError(S));
const hasFilter = computed(() => advN.value || S.q || S.status);
const cnt = (s) => (counts.value ? (s === '' ? counts.value.all : counts.value[s] || 0) : '·');
const query = () => buildQuery(S, ['kind', 'gov'], 'min_total', 'max_total');

function toPageTop() { const el = bar.value; if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); }

function load(scroll) {
  if (err.value) return; // فلاتر متعارضة: مفيش طلب بيتبعت
  const my = ++seq, q = query();
  q.page = S.page; q.limit = S.limit; busy.value = true;
  Promise.all([data.ordersPage(q), data.stats()]).then(([res, st]) => {
    if (my !== seq || !alive) return;
    if (!res.data.length && res.meta.page > 1) { S.page = Math.max(1, res.meta.pages); return load(); } // آخر صفحة اتفضّت
    const by = st.orders_by_status || {};
    let all = 0; Object.keys(by).forEach((k) => { all += by[k]; });
    counts.value = { ...by, all };
    rows.value = res.data; meta.value = res.meta; error.value = ''; busy.value = false;
    if (scroll === true) toPageTop();
  }).catch((e) => { if (my === seq && alive) { busy.value = false; error.value = env.friendly(e); } });
}

/* أول فتح: المحافظات (لفلتر المحافظة) وبعدها الطلبات */
data.govs().then((g) => { if (alive) { govs.value = g; load(); } });
watch(env.tick, () => { if (govs.value) load(); }); // تحديث كل 45 ثانية

/* أحداث الفلاتر: النص والأرقام بـ debounce، والاختيارات والتواريخ فورًا */
let deb = 0;
function onText(key, e) { S[key] = e.target.value.trim(); clearTimeout(deb); deb = setTimeout(() => { S.page = 1; load(); }, 320); }
function onSel(key, e) { S[key] = e.target.value; S.page = 1; load(); }
function setStatus(s) { S.status = s; S.page = 1; load(); }
function goPage(p) { S.page = p; load(true); }
function setLimit(v) { S.limit = v; S.page = 1; load(); }
function reset() {
  S.q = S.status = S.kind = S.gov = S.from = S.to = S.min = S.max = ''; S.sort = 'newest'; S.page = 1;
  advOpen.value = false; rows.value = null; load();
}
function refresh() { data.refresh(); rows.value = null; load(); env.refreshBadges(); }
function changed(badges) { load(); if (badges) env.refreshBadges(); }

/* تصدير CSV: كل النتايج المفلترة (لحد 1000) */
function exportOrders() {
  if (err.value) return;
  data.ordersAll(query(), 1000).then((all) => {
    const head = ['id', 'created', 'status', 'kind', 'name', 'phone', 'whatsapp', 'gov', 'address', 'items', 'subtotal', 'ship', 'total'];
    const body = all.map((o) => [o.id, o.created_at, o.status, o.kind, o.name, o.phone, o.whatsapp, o.gov, o.address, (o.items || []).map((i) => i.title).join(' | '), o.subtotal, o.ship_fee, o.total]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + toCsv([head].concat(body))], { type: 'text/csv;charset=utf-8' }));
    a.download = 'kitabi-orders.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    if (all.length >= 1000) toast(t('adm.f.exportCap', { n: 1000 }));
  }).catch((x) => toast(env.friendly(x), { kind: 'err' }));
}
</script>

<template>
  <div v-if="!govs" class="skel" style="height:240px"></div>
  <template v-else>
    <div class="head"><h2>{{ t('adm.orders') }}</h2><div class="row"><button type="button" class="btn g sm" data-exp @click="exportOrders">{{ t('adm.exportCsv') }}</button><button type="button" class="btn g sm" data-r @click="refresh">{{ t('common.refresh') }}</button></div></div>
    <div ref="bar" class="filters" id="ffbar"><label class="search" style="max-width:340px"><AdminIcon name="search" /><input id="oq" data-f="q" type="search" :value="S.q" :placeholder="t('adm.searchOrders')" :aria-label="t('adm.searchOrders')" @input="onText('q', $event)"></label><button v-for="s in STATUSES" :key="s" type="button" class="pill" :data-ost="s" :aria-pressed="S.status === s" @click="setStatus(s)">{{ s ? t('st.' + s) : t('common.all') }} <span class="n" :data-cnt="s || 'all'">{{ cnt(s) }}</span></button><button type="button" class="btn g sm" data-adv aria-controls="advf" :aria-expanded="advOpen" @click="advOpen = !advOpen">{{ t('adm.f.more') }} <span class="tag" id="advn" :hidden="!advN">{{ advN }}</span></button><button type="button" class="btn g sm" id="rst" data-reset :hidden="!hasFilter" @click="reset">{{ t('adm.f.reset') }}</button></div>
    <div class="advf" id="advf" :hidden="!advOpen">
      <label class="fctl"><span>{{ t('adm.f.kind') }}</span><select data-f="kind" @change="onSel('kind', $event)"><option value="">{{ t('adm.allKinds') }}</option><option value="market" :selected="S.kind === 'market'">{{ t('orders.kindMarket') }}</option><option value="request" :selected="S.kind === 'request'">{{ t('orders.kindReq') }}</option></select></label>
      <label class="fctl"><span>{{ t('form.gov') }}</span><select data-f="gov" @change="onSel('gov', $event)"><option value="">{{ t('adm.f.allGov') }}</option><option v-for="g in govs" :key="g" :value="g" :selected="S.gov === g">{{ g }}</option></select></label>
      <label class="fctl"><span>{{ t('adm.f.from') }}</span><input type="date" data-f="from" :value="S.from" @change="onSel('from', $event)"></label><label class="fctl"><span>{{ t('adm.f.to') }}</span><input type="date" data-f="to" :value="S.to" @change="onSel('to', $event)"></label>
      <label class="fctl"><span>{{ t('adm.f.minTotal') }}</span><input type="number" min="0" inputmode="numeric" data-f="min" :value="S.min" @input="onText('min', $event)"></label><label class="fctl"><span>{{ t('adm.f.maxTotal') }}</span><input type="number" min="0" inputmode="numeric" data-f="max" :value="S.max" @input="onText('max', $event)"></label>
      <label class="fctl"><span>{{ t('adm.f.sort') }}</span><select data-f="sort" @change="onSel('sort', $event)"><option v-for="k in ['newest', 'oldest', 'total_desc', 'total_asc']" :key="k" :value="k" :selected="S.sort === k">{{ t('adm.sort.' + k) }}</option></select></label>
    </div>
    <p class="fe" id="ofe" role="alert" :hidden="!err">{{ err ? t(err) : '' }}</p>
    <div id="opgt"><AdminPager :meta="meta" :sizes="PAGE_SIZES.orders" second @page="goPage" @limit="setLimit" /></div>
    <div id="olist" style="display:grid;gap:.9rem" :style="busy ? 'opacity:.55' : ''" :aria-busy="busy ? 'true' : null">
      <div v-if="rows === null && !error" class="skel" style="height:240px"></div>
      <p v-else-if="error" class="empty">{{ error }}</p>
      <p v-else-if="!rows.length" class="empty">{{ t(S.q || S.status || advN ? 'adm.noMatch' : 'adm.noOrders') }}</p>
      <template v-else><OrderCard v-for="o in rows" :key="o.id" :o="o" @changed="changed" /></template>
    </div>
    <div id="opg"><AdminPager :meta="meta" :sizes="PAGE_SIZES.orders" @page="goPage" @limit="setLimit" /></div>
  </template>
</template>
