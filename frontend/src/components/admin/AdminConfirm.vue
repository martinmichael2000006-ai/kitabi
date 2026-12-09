<script setup>
/* نافذة تأكيد (زي U.confirm): نفس markup (.modal.small + .cmsg + أزرار data-n / data-y). answer(true) لو وافق، answer(false) لو لأ أو قفل. */
import { onMounted, ref } from 'vue';
import AdminModal from './AdminModal.vue';
import { useAdminEnv } from './adminEnv.js';

defineProps({ msg: { type: String, required: true }, danger: Boolean, ok: { type: String, default: '' } });
const emit = defineEmits(['answer']);
const { t } = useAdminEnv();
const modal = ref(null);
const yes = ref(null);
let answered = false;

function answer(v) { if (answered) return; answered = true; emit('answer', v); modal.value && modal.value.close(); }
onMounted(() => { if (yes.value) yes.value.focus(); });
</script>

<template>
  <AdminModal ref="modal" cls="small" @close="answer(false)">
    <p class="cmsg">{{ msg }}</p>
    <div class="row end"><button type="button" class="btn g" data-n @click="answer(false)">{{ t('common.cancel') }}</button><button ref="yes" type="button" :class="'btn' + (danger ? ' danger' : '')" data-y @click="answer(true)">{{ ok || t('common.ok') }}</button></div>
  </AdminModal>
</template>
