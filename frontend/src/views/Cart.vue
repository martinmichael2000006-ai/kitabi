<script setup>
/* صفحة /cart: السلة + بيانات التوصيل + تأكيد الطلب. نفس منطق pageCart / submitOrder في ../shop.js. */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import '../components/shop/shopStyles.js';
import DemoBar from '../components/shop/DemoBar.vue';
import ShopLink from '../components/shop/ShopLink.vue';
import DeliveryFields from '../components/shop/DeliveryFields.vue';
import { cart, friendly, ls, money, needLogin, shop, toast } from '../components/shop/wire.js';
import { keepExisting, subtotal } from '../components/shop/cart.js';
import { checkDelivery, readDelivery, saveInfo } from '../components/shop/delivery.js';
import { fadeView, img } from '../components/shop/util.js';
import { authState } from '../services/index.js';
import { useI18n } from '../i18n/index.js';

const router = useRouter();
const { t } = useI18n();

const state = ref('loading'); // loading | error | empty | ready
const loadErr = ref('');
const items = ref([]); // كتب السلة (بعد استبعاد اللي اتباع)
const fees = ref([]);
const sub = ref(0);
const form = ref(null);
const err = ref('');
const sending = ref(false);
let timer;

/* الرسوم والإجمالي بيتحدّثوا مع المحافظة (upd الأصلية) */
const feeText = () => (form.value && form.value.gov ? money(shop.feeOf(form.value.gov)) : t('form.pickGov'));
const totalText = () => money(sub.value + (form.value && form.value.gov ? shop.feeOf(form.value.gov) : 0));

function load() {
  state.value = 'loading';
  Promise.all([shop.loadListings(true), shop.loadFees()]).then(([, f]) => {
    const c = keepExisting(cart.get(), shop.findL);
    if (c.length !== cart.get().length) { cart.set(c); toast(t('cart.someGone')); }
    if (!c.length) { state.value = 'empty'; return; }
    const info = ls.get('kinfo', {});
    items.value = c.map((x) => ({ id: x.id, l: shop.findL(x.id) }));
    sub.value = subtotal(c, shop.findL);
    fees.value = f;
    form.value = {
      name: info.name || (authState.user && authState.user.name) || '', phone: info.phone || '', whatsapp: info.whatsapp || '',
      same: !!(info.whatsapp && info.whatsapp === info.phone), gov: info.gov || '', address: info.address || '', notes: '', website: ''
    };
    state.value = 'ready';
  }).catch((e) => { loadErr.value = friendly(e); state.value = 'error'; });
}

function remove(id) { cart.remove(id); load(); }

function showErr(m) {
  err.value = m || '';
  if (m) nextTick(() => { const e = document.getElementById('cerr'); if (e) e.scrollIntoView({ block: 'center' }); });
}

async function submit() {
  showErr(''); if (form.value.website) return; // الحقل المخفي: بوت
  const d = readDelivery(form.value); d.p_ids = items.value.map((x) => x.id);
  const bad = checkDelivery(d, t); if (bad) return showErr(bad);
  if (!(await needLogin(router))) return;
  sending.value = true;
  shop.order(d).then((res) => {
    saveInfo(ls, d);
    const snap = items.value.map((x) => ({ title: x.l ? x.l.title : '', price: x.l ? x.l.price : 0 }));
    ls.set('kdone', { id: res.order_id, kind: 'market', total: res.total, subtotal: res.subtotal, fee: res.ship_fee, name: d.p_name, phone: d.p_phone, gov: d.p_gov, address: d.p_address, items: snap });
    cart.clear(); shop.invalidate(); router.push('/done');
  }).catch((e) => {
    sending.value = false; showErr(friendly(e));
    if (e.message === 'unavailable') { shop.invalidate(); timer = setTimeout(load, 1800); } // كتاب اتباع: حدّث السلة
  });
}

watch(state, () => fadeView());
onMounted(() => { fadeView(); load(); });
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <section v-if="state === 'loading'" class="sec first"><div class="wrap"><div class="grid"><div v-for="n in 7" :key="n" class="skel card-s"></div></div></div></section>
  <section v-else-if="state === 'error'" class="sec first"><div class="wrap"><p class="empty">{{ loadErr }}</p><p><ShopLink class="btn" to="/market">{{ $t('item.backMarket') }}</ShopLink></p></div></section>
  <section v-else-if="state === 'empty'" class="sec first"><div class="wrap"><DemoBar /><h2>{{ $t('nav.cart') }}</h2><p class="empty">{{ $t('cart.empty') }}</p><ShopLink class="btn" to="/market">{{ $t('cart.browse') }}</ShopLink></div></section>
  <section v-else class="sec first"><div class="wrap">
    <DemoBar />
    <h2>{{ $t('cart.title') }}</h2>
    <div class="cartgrid"><div><h3>{{ $t('cart.books') }}</h3><div id="citems"><div v-for="x in items" :key="x.id" class="ci"><img v-if="img(x.l.thumb)" class="cv" :src="img(x.l.thumb)" alt="" @error="$event.target.style.visibility = 'hidden'"><span v-else class="cv"></span><div class="gr"><b>{{ x.l.title }}</b><br><span class="muted">{{ money(x.l.price) }}</span></div><button type="button" class="btn g sm" :data-rm="x.id" @click="remove(x.id)">{{ $t('common.remove') }}</button></div></div><div class="sum"><div><span>{{ $t('cart.books') }}</span><span>{{ money(sub) }}</span></div><div><span>{{ $t('cart.ship') }}</span><span id="sfee">{{ feeText() }}</span></div><div class="tot"><span>{{ $t('cart.total') }}</span><span id="stot">{{ totalText() }}</span></div></div><p class="muted">{{ $t('cart.cod') }}</p></div>
    <form id="cform" class="form" novalidate @submit.prevent="submit"><DeliveryFields v-model="form" :fees="fees" /><p id="cerr" class="fe" role="alert" :hidden="!err">{{ err }}</p><button id="cgo" class="btn" type="submit" :disabled="sending">{{ sending ? $t('cart.sending') : $t('cart.order') }}</button></form></div>
  </div></section>
</template>
