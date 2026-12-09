<script setup>
/* نافذة تعديل عرض (listingEdit في ../admin.js): نفس الحقول والـ markup. الحفظ عن طريق data.listingEdit (RPC). */
import { ref } from 'vue';
import AdminModal from './AdminModal.vue';
import { digits } from './adminQuery.js';
import { useAdminEnv } from './adminEnv.js';

const props = defineProps({ l: { type: Object, required: true } });
const emit = defineEmits(['saved', 'close']);
const env = useAdminEnv();
const { t, data, lookups } = env;

const modal = ref(null), msg = ref('');
const f = ref({ title: props.l.title, author: props.l.author || '', category: props.l.category, cond: props.l.cond, price: props.l.price, descr: props.l.descr || '' });

function submit() {
  const x = f.value, pr = +digits(String(x.price));
  data.listingEdit(props.l.id, { title: x.title, author: x.author, price: pr, category: x.category, cond: x.cond, descr: x.descr })
    .then(() => { emit('saved'); modal.value.close(); })
    .catch((e) => { msg.value = env.friendly(e); });
}
</script>

<template>
  <AdminModal ref="modal" :title="t('adm.editListing')" @close="emit('close')">
    <form class="form" style="max-width:none" novalidate @submit.prevent="submit"><label>{{ t('sell.bookName') }}<input v-model="f.title" name="title" maxlength="200"></label><label>{{ t('sell.author') }}<input v-model="f.author" name="author" maxlength="200"></label>
      <div class="two"><label>{{ t('common.category') }}<select v-model="f.category" name="category"><option v-for="k in lookups.catKeys" :key="k" :value="k">{{ lookups.catName(k) }}</option></select></label><label>{{ t('sell.cond') }}<select v-model="f.cond" name="cond"><option value="used">{{ lookups.condName('used') }}</option><option value="new">{{ lookups.condName('new') }}</option></select></label></div>
      <label>{{ t('sell.price') }}<input v-model="f.price" name="price" inputmode="numeric"></label><label>{{ t('sell.descr') }}<textarea v-model="f.descr" name="descr" maxlength="1000"></textarea></label><p class="fe" :hidden="!msg">{{ msg }}</p><div class="row end"><button type="button" class="btn g" data-n @click="modal.close()">{{ t('common.cancel') }}</button><button type="submit" class="btn">{{ t('common.save') }}</button></div></form>
  </AdminModal>
</template>
