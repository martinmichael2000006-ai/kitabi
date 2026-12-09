<script setup>
/* صفحة /orders: طلباتي. بتجيب كل الصفحات بـ page / limit / meta.pages (myOrders في shopData.js). */
import { onMounted, ref } from 'vue';
import '../components/shop/shopStyles.js';
import DemoBar from '../components/shop/DemoBar.vue';
import ShopLink from '../components/shop/ShopLink.vue';
import ShopGate from '../components/shop/ShopGate.vue';
import { friendly, money, shop } from '../components/shop/wire.js';
import { STEPS, isPriced, stepClass } from '../components/shop/orders.js';
import { fadeView } from '../components/shop/util.js';
import { useAuthStore } from '../stores/auth.js';
import { useI18n } from '../i18n/index.js';

const auth = useAuthStore();
const { d } = useI18n();
const rows = ref(null); // null = بيحمّل
const err = ref('');

function load() {
  err.value = '';
  shop.myOrders().then((r) => { rows.value = r || []; }).catch((e) => { err.value = friendly(e); });
}
onMounted(() => { fadeView(); if (auth.user) load(); });
</script>

<template>
  <ShopGate v-if="!auth.user" reason="need.orders" icon="box" />
  <section v-else class="sec first"><div class="wrap">
    <DemoBar />
    <div class="head"><h2>{{ $t('orders.title') }}</h2><button id="oref" type="button" class="btn g sm" @click="load">{{ $t('common.refresh') }}</button></div>
    <div id="olist">
      <p v-if="err" class="empty">{{ err }}</p>
      <p v-else-if="rows === null" class="empty">{{ $t('common.loading') }}</p>
      <template v-else-if="!rows.length"><p class="empty">{{ $t('orders.none') }}</p><div class="row"><ShopLink class="btn" to="/store">{{ $t('nav.store') }}</ShopLink><ShopLink class="btn g" to="/market">{{ $t('nav.market') }}</ShopLink></div></template>
      <template v-else><article v-for="o in rows" :key="o.id" class="box">
        <div class="head"><h2>{{ $t('orders.no', { id: o.id }) }} <span class="tag">{{ $t(o.kind === 'request' ? 'orders.kindReq' : 'orders.kindMarket') }}</span></h2><span class="muted">{{ d(o.created_at) }}</span></div>
        <p v-if="o.status === 'cancelled'" class="tag bad">{{ $t('orders.cancelled') }}</p>
        <ol v-else class="track"><li v-for="(s, i) in STEPS" :key="s" :class="stepClass(o.status, i)"><i></i><span>{{ $t('orders.step.' + s) }}</span></li></ol>
        <ul class="plain"><li v-for="(i, n) in o.items" :key="n">{{ i.title }}<template v-if="i.price != null"> — {{ money(i.price) }}</template></li></ul>
        <p class="muted">{{ o.gov }} · {{ o.address }}</p>
        <p><template v-if="isPriced(o)">{{ $t('orders.sum', { sub: money(o.subtotal), ship: money(o.ship_fee) }) }} = <b>{{ money(o.total) }}</b> {{ $t('orders.cod') }}</template><template v-else>{{ $t('orders.priceLater', { ship: money(o.ship_fee) }) }}</template></p>
      </article></template>
    </div>
  </div></section>
</template>
