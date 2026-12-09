<script setup>
/* حقول التوصيل (deliveryFields + bindSame الأصلية). form = { name, phone, whatsapp, same, gov, address, notes, website } */
import { watch } from 'vue';
import { money } from './wire.js';

const form = defineModel({ type: Object, required: true });
defineProps({ fees: { type: Array, default: () => [] } });

/* "نفس رقم الموبايل": الواتساب بيتنسخ وبيتقفل */
watch(() => [form.value.same, form.value.phone], () => { if (form.value.same) form.value.whatsapp = form.value.phone; }, { immediate: true });
</script>

<template>
  <fieldset><legend>{{ $t('form.deliveryLegend') }}</legend><label>{{ $t('form.fullName') }}<input v-model="form.name" name="name" autocomplete="name" maxlength="80" required></label><div class="two"><label>{{ $t('form.phone') }}<input v-model="form.phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="15" required></label><label>{{ $t('form.whatsapp') }}<input v-model="form.whatsapp" name="whatsapp" type="tel" inputmode="tel" maxlength="15" required :readonly="form.same"></label></div><label class="chk"><input v-model="form.same" type="checkbox" name="same"> <span>{{ $t('form.sameWa') }}</span></label><label>{{ $t('form.gov') }}<select v-model="form.gov" name="gov" id="cgov" required><option value="">{{ $t('form.pickGov') }}</option><option v-for="f in fees" :key="f.gov" :value="f.gov">{{ f.gov }} — {{ money(f.fee) }}</option></select></label><label>{{ $t('form.address') }}<textarea v-model="form.address" name="address" maxlength="300" required></textarea></label><label>{{ $t('form.notes') }}<textarea v-model="form.notes" name="notes" maxlength="300" style="min-height:60px"></textarea></label></fieldset>
  <div class="hp" aria-hidden="true"><label>Website<input v-model="form.website" name="website" tabindex="-1" autocomplete="off"></label></div>
</template>
