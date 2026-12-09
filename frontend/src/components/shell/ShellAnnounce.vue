<script setup>
/* نفس <div id="announce"> + سلوك announce() في app.js: إعلان الأدمن (kitabi_settings.announcement) بلغة الواجهة،
   بيتقفل في الجلسة (sessionStorage kann). من غير Supabase (وضع التجربة) مفيش إعلان. */
import { computed, onMounted, ref } from 'vue';
import { api } from '../../services/index.js';
import { useI18n } from '../../i18n/index.js';
import { announcementOf, settingsFromRows } from './shellLogic.js';

const { t, lang } = useI18n();
const site = ref({});
function readDismissed() { try { return sessionStorage.getItem('kann'); } catch (e) { return null; } }
const dismissed = ref(readDismissed());
const ann = computed(() => announcementOf(site.value, lang.value, dismissed.value));

function close() {
  const a = ann.value;
  if (!a) return;
  try { sessionStorage.setItem('kann', a.text); } catch (e) { }
  dismissed.value = a.text;
}
onMounted(() => {
  if (!api.live) return;
  api.rest('kitabi_settings?select=k,v').then((rows) => { site.value = settingsFromRows(rows); }).catch(() => { });
});
</script>

<template>
  <div id="announce" class="announce" :class="{ warn: ann && ann.kind === 'warn' }" role="status" :hidden="!ann">
    <template v-if="ann">
      <span>{{ ann.text }}</span>
      <button type="button" :aria-label="t('common.close')" @click="close">×</button>
    </template>
  </div>
</template>
