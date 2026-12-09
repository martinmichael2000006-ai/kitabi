<script setup>
/* نظرة عامة (R.overview في ../admin.js): KPIs + خط الطلبات 14 يوم + أعمدة الحالات + مبيعات الفئات + "محتاج إجراء".
   الرسومات: الأرقام من adminCharts.js والـ <svg> هنا بنفس الأصناف (spark / chart / cbar / b-*). العمود بيفتح الطلبات بنفس الحالة. */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AdminIcon from './AdminIcon.vue';
import { sparkGeom, statusGeom, salesGeom } from './adminCharts.js';
import { OS } from './adminState.js';
import { useAdminEnv } from './adminEnv.js';

const env = useAdminEnv();
const { t, n, d, ago, money, data, lookups } = env;

const co = env.can('orders'), cl = env.can('listings');
const s = ref(null);       // نتيجة AD.stats()
const newO = ref([]);      // أحدث 5 طلبات جديدة
const pend = ref([]);      // أحدث 5 عروض معلّقة
const ls = ref(null);      // إحصائيات العروض (بالمبيعات)
const err = ref(null);
const updated = ref('');
let alive = true;
onBeforeUnmount(() => { alive = false; });

function load() {
  const none = () => null;
  Promise.all([
    data.stats(),
    co ? data.ordersPage({ status: 'new', limit: 5 }).catch(none) : null,
    cl ? data.listingsPage({ status: 'pending', limit: 5 }).catch(none) : null,
    cl ? data.listingsStats(true).catch(none) : null
  ]).then((r) => {
    if (!alive) return;
    s.value = r[0]; newO.value = r[1] ? r[1].data : []; pend.value = r[2] ? r[2].data : []; ls.value = r[3];
    updated.value = d(new Date().toISOString(), { timeStyle: 'short' });
    err.value = null;
  }).catch((e) => { if (alive) err.value = env.friendly(e); });
}
load();
watch(env.tick, load); // تحديث كل 45 ثانية

function refresh() { data.refresh(); load(); env.refreshBadges(); } // زي الأصل: المحتوى القديم يفضل لحد ما الجديد يوصل

const by = computed(() => (s.value && s.value.orders_by_status) || {});
const kpis = computed(() => {
  const v = s.value; if (!v) return [];
  const b = by.value;
  return [
    [b.new || 0, t('adm.k.newOrders'), 'var(--acc)'], [v.listings_pending, t('adm.k.pendingListings'), 'var(--dn)'],
    [money(v.revenue_30), t('adm.k.rev30'), 'var(--up)'], [money(v.revenue), t('adm.k.revTotal'), 'var(--pri)'],
    [v.users, t('adm.k.users') + ' (+' + v.users_7 + ' / 7d)', '#3f5670'], [v.posts, t('adm.k.posts'), '#6e3640'],
    [v.reports_open, t('adm.k.reports'), 'var(--dn)'], [v.listings_approved, t('adm.k.liveListings'), '#7c917f']
  ];
});
const spark = computed(() => (s.value ? sparkGeom(s.value.daily || []) : null));
const rtl = () => document.documentElement.dir === 'rtl';
const status = computed(() => statusGeom(by.value, { rtl: rtl(), label: (k) => t('st.' + k), num: n }));
const sales = computed(() => (ls.value ? salesGeom(ls.value.sales_by_category, { rtl: rtl(), catName: lookups.catName, money, num: n, tip: (v) => t('adm.chart.tip', v) }) : null));

/* عمود الحالة بيفتح الطلبات بنفس الفلتر (بالماوس أو Enter/Space) */
function go(k) { OS.status = k; OS.page = 1; env.goSection('orders'); }
function onKey(e, k) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(k); } }
</script>

<template>
  <p v-if="err" class="empty">{{ err }}</p>
  <div v-else-if="!s" class="skel" style="height:240px"></div>
  <template v-else>
    <div class="head"><div><h2>{{ t('adm.overview') }}</h2><p class="muted">{{ t('adm.updated', { t: updated }) }}</p></div><button type="button" class="btn g sm" data-r @click="refresh">{{ t('common.refresh') }}</button></div>
    <div class="kpis"><div v-for="(k, i) in kpis" :key="i" class="kpi" :style="'--c:' + k[2]"><b>{{ typeof k[0] === 'number' ? n(k[0]) : k[0] }}</b><span>{{ k[1] }}</span></div></div>
    <div class="panel"><h3><AdminIcon name="chart" />{{ t('adm.ordersLast14') }}</h3><svg v-if="spark" class="spark" :viewBox="'0 0 ' + spark.w + ' ' + spark.h" role="img" :aria-label="t('adm.ordersLast14')" preserveAspectRatio="none"><path class="ar" :d="spark.area" /><path class="ln" :d="spark.line" /><circle v-for="(c, i) in spark.dots" :key="i" :cx="c.cx" :cy="c.cy" r="3" fill="var(--pri)" /><text :x="spark.x1" :y="spark.ty">{{ spark.first }}</text><text :x="spark.x2" :y="spark.ty" text-anchor="end">{{ spark.last }}</text></svg></div>
    <div v-if="co || (cl && ls)" class="cols">
      <div v-if="co" class="panel"><h3><AdminIcon name="box" />{{ t('adm.chart.status') }}</h3>
        <p v-if="!status" class="muted">{{ t('adm.noOrders') }}</p>
        <div v-else class="chartwrap"><svg class="chart" :viewBox="'0 0 ' + status.w + ' ' + status.h" role="group" :aria-label="t('adm.chart.status') + ': ' + status.aria"><line class="grid" :x1="status.p" :y1="status.base" :x2="status.w - status.p" :y2="status.base" /><g v-for="b in status.bars" :key="b.k" class="cbar" :data-gost="b.k" role="link" tabindex="0" :aria-label="b.tip" @click="go(b.k)" @keydown="onKey($event, b.k)"><title>{{ b.tip }}</title><rect :class="'b b-' + b.k" :x="b.x" :y="b.y" :width="b.width" :height="b.height" rx="4" /><text class="v" :x="b.cx" :y="b.vy" text-anchor="middle">{{ b.value }}</text><text :x="b.cx" :y="b.ly" text-anchor="middle">{{ b.name }}</text></g></svg></div>
      </div>
      <div v-if="cl && ls" class="panel"><h3><AdminIcon name="tag" />{{ t('adm.chart.sales') }}</h3><p class="muted" style="margin:0 0 .6rem;font-size:.88rem">{{ t('adm.chart.salesHint') }}</p>
        <p v-if="!sales" class="muted">{{ t('adm.chart.noSales') }}</p>
        <div v-else class="chartwrap"><svg class="chart" :viewBox="'0 0 ' + sales.w + ' ' + sales.h" role="group" :aria-label="t('adm.chart.sales') + ': ' + sales.rowsText"><g v-for="(b, i) in sales.bars" :key="i" class="cbar" tabindex="0" role="img" :aria-label="b.tip"><title>{{ b.tip }}</title><text :x="b.lx" :y="b.ly" text-anchor="end">{{ b.short }}</text><rect class="b b-cat" :x="b.x" :y="b.y" :width="b.width" height="16" rx="4" /><text class="v" :x="b.tx" :y="b.ly" :text-anchor="b.anchor">{{ b.money }}</text></g></svg></div>
        <p v-if="ls.sales_truncated" class="muted" style="margin:.5rem 0 0;font-size:.85rem">{{ t('adm.chart.trunc') }}</p>
      </div>
    </div>
    <div class="cols"><div class="panel"><h3><AdminIcon name="box" />{{ t('adm.needAction') }}</h3><template v-if="newO.length"><p v-for="o in newO" :key="o.id" style="margin:.3rem 0"><a href="#admin/orders" @click.prevent="env.goSection('orders')"><b>#{{ o.id }}</b> {{ o.name }}</a> <span class="muted">· {{ money(o.total) }} · {{ ago(o.created_at) }}</span></p></template><p v-else class="muted">{{ t('adm.nothing') }}</p></div>
      <div class="panel"><h3><AdminIcon name="tag" />{{ t('adm.pendingSell') }}</h3><template v-if="pend.length"><p v-for="l in pend" :key="l.id" style="margin:.3rem 0"><a href="#admin/listings" @click.prevent="env.goSection('listings')"><b dir="auto">{{ l.title }}</b></a> <span class="muted">· {{ money(l.price) }} · {{ l.seller_name }}</span></p></template><p v-else class="muted">{{ t('adm.nothing') }}</p></div></div>
  </template>
</template>
