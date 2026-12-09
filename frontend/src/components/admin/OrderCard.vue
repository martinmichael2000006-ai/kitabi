<script setup>
/* كارت طلب واحد (orderCard في ../admin.js) + أفعاله: حفظ الملاحظة، تحديد السعر (طلبات "اطلب كتاب")، تغيير الحالة (بتأكيد).
   بعد أي تعديل بيطلع حدث changed عشان القايمة تتحمّل تاني. */
import { computed, ref } from 'vue';
import AdminConfirm from './AdminConfirm.vue';
import { digits, nextStatuses, telLink, waLink } from './adminQuery.js';
import { toast } from './adminState.js';
import { useAdminEnv } from './adminEnv.js';

const props = defineProps({ o: { type: Object, required: true } });
const emit = defineEmits(['changed']);
const env = useAdminEnv();
const { t, d, money, data } = env;

const items = computed(() => props.o.items || []);
const req = computed(() => props.o.kind === 'request');
const fin = computed(() => props.o.status === 'delivered' || props.o.status === 'cancelled');
const nx = computed(() => nextStatuses(props.o.status));
const wa = computed(() => waLink(props.o.whatsapp, t('adm.waOrder', { name: props.o.name, id: props.o.id })));
/* النص اللي زرار "نسخ" بينسخه */
const summary = computed(() => {
  const o = props.o;
  return '#' + o.id + ' ' + o.name + ' ' + o.phone + '\n' + o.gov + ' - ' + o.address + '\n' + items.value.map((i) => '- ' + i.title).join('\n') + '\n' + t('cart.total') + ': ' + money(o.total);
});

const note = ref(null), price = ref(null), status = ref(null);
const confirm = ref(null); // { st, id } لو نافذة التأكيد مفتوحة
const fail = (x) => toast(env.friendly(x), { kind: 'err' });

function saveNote() {
  data.orderNote(props.o.id, note.value.value).then(() => toast(t('profile.saved'))).catch(fail);
}
function setPrice() {
  const v = parseInt(digits(price.value.value), 10);
  if (!(v >= 0)) { toast(t('err.price'), { kind: 'err' }); return; }
  data.orderUpdate(props.o.id, null, v).then(() => { toast(t('adm.priceSaved')); emit('changed'); }).catch(fail);
}
function apply() { confirm.value = status.value.value; }
function answer(yes) {
  const st = confirm.value; confirm.value = null;
  if (yes) data.orderUpdate(props.o.id, st).then(() => { toast(t('profile.saved')); emit('changed', true); }).catch(fail);
}
</script>

<template>
  <article class="ocard" :data-oid="o.id">
    <header><h3 style="margin:0">#{{ o.id }} <span :class="'statpill ' + o.status">{{ t('st.' + o.status) }}</span> <span class="tag">{{ t(req ? 'orders.kindReq' : 'orders.kindMarket') }}</span></h3><span class="muted">{{ d(o.created_at) }}</span></header>
    <div class="kv"><div><b>{{ t('adm.customer') }}</b><br>{{ o.name }}</div><div><b>{{ t('form.phone') }}</b><br><a :href="telLink(o.phone)">{{ o.phone }}</a></div><div><b>WhatsApp</b><br><a target="_blank" rel="noopener noreferrer" :href="wa">{{ o.whatsapp }}</a></div><div><b>{{ t('form.gov') }}</b><br>{{ o.gov }}</div></div>
    <p style="margin:0"><b class="muted" style="font-weight:500">{{ t('form.address') }}:</b> {{ o.address }}<template v-if="o.notes"><br><b class="muted" style="font-weight:500">{{ t('form.notes') }}:</b> {{ o.notes }}</template></p>
    <template v-if="!req"><div v-for="(i, k) in items" :key="k" class="pick"><b dir="auto">{{ i.title }}</b> — {{ money(i.price) }}<br><span class="muted">{{ t('adm.pickFrom') }} {{ i.seller_name || '' }} · <a :href="telLink(i.seller_phone || '')">{{ i.seller_phone || '' }}</a> · {{ i.seller_gov || '' }} · {{ i.seller_address || '' }}</span></div></template>
    <ul v-else class="plain"><li v-for="(i, k) in items" :key="k" dir="auto"><b>{{ i.title }}</b><template v-if="i.author"> · {{ i.author }}</template><template v-if="i.price != null"> — {{ money(i.price) }}</template></li></ul>
    <p style="margin:0"><template v-if="req && !o.subtotal"><b>{{ t('adm.noPrice') }}</b> · {{ t('cart.ship') }} {{ money(o.ship_fee) }}</template><template v-else>{{ t('orders.sum', { sub: money(o.subtotal), ship: money(o.ship_fee) }) }} = <b>{{ money(o.total) }}</b></template></p>
    <label class="form" style="max-width:none"><span class="muted" style="font-weight:500">{{ t('adm.note') }}</span><span class="row"><input ref="note" data-note :value="o.admin_note || ''" maxlength="500" style="flex:1;min-width:180px" :placeholder="t('adm.notePh')"><button type="button" class="btn g sm" data-savenote @click="saveNote">{{ t('common.save') }}</button></span></label>
    <div class="row"><template v-if="req && !fin"><input ref="price" data-price type="number" min="0" max="100000" inputmode="numeric" :placeholder="t('adm.setPrice')" style="width:130px;min-height:40px;padding:.2rem .7rem;border:1px solid var(--line);border-radius:10px;background:var(--bg)" :value="o.subtotal || ''"><button type="button" class="btn g sm" data-setprice @click="setPrice">{{ t('adm.savePrice') }}</button></template><template v-if="nx.length"><select ref="status" data-status :aria-label="t('adm.apply') + ' #' + o.id" style="min-height:40px;padding:.1rem .7rem;border:1px solid var(--line);border-radius:10px;background:var(--bg)"><option v-for="s in nx" :key="s" :value="s">{{ t('st.' + s) }}</option></select><button type="button" class="btn sm" data-apply @click="apply">{{ t('adm.apply') }}</button></template><a class="btn g sm" target="_blank" rel="noopener noreferrer" :href="wa">WhatsApp</a><button type="button" class="btn g sm" :data-copy="summary">{{ t('adm.copy') }}</button></div>
    <AdminConfirm v-if="confirm" :msg="t('adm.confirmStatus', { s: t('st.' + confirm), id: o.id })" :danger="confirm === 'cancelled'" :ok="t('adm.apply')" @answer="answer" />
  </article>
</template>
