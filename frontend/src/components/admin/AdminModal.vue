<script setup>
/* مودال بنفس markup وسلوك U.modal في ../core.js: Esc بيقفل، الضغط على الخلفية بيقفل، حبس Tab، وقفل سكرول الصفحة.
   الـ slot هو محتوى .mbody. بيطلع حدث close بعد 160ms (مدة أنيميشن out). */
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AdminIcon from './AdminIcon.vue';
import { useAdminEnv } from './adminEnv.js';

const props = defineProps({
  title: { type: String, default: '' },
  wide: Boolean,
  cls: { type: String, default: '' },
  sticky: Boolean,
  focus: { type: String, default: '' }
});
const emit = defineEmits(['close']);
const { t } = useAdminEnv();

const el = ref(null);
const out = ref(false);
const id = 'mt' + Date.now() + Math.floor(Math.random() * 99);
let closed = false;
let prev = null;

function close() {
  if (closed) return;
  closed = true; out.value = true;
  document.removeEventListener('keydown', onKey, true);
  setTimeout(() => { document.documentElement.classList.toggle('lock', document.querySelectorAll('.modal:not(.out)').length > 0); emit('close'); }, 160);
  try { if (prev && prev.focus) prev.focus(); } catch (e) { /* ignore */ }
}
function onKey(e) {
  const mods = document.querySelectorAll('.modal:not(.out)');
  if (mods[mods.length - 1] !== el.value) return; // فوق مودال تاني؟ هو اللي يتعامل
  if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
  if (e.key === 'Tab') { // محبس التركيز
    const f = [].filter.call(el.value.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'), (x) => x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
}
function onBackdrop() { if (!props.sticky) close(); }

onMounted(() => {
  prev = document.activeElement;
  document.documentElement.classList.add('lock');
  document.addEventListener('keydown', onKey, true);
  setTimeout(() => {
    if (!el.value) return;
    const f = el.value.querySelector(props.focus || 'input,textarea,select,button:not([data-mx])') || el.value.querySelector('[data-mx]');
    if (f) f.focus();
  }, 30);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey, true);
  if (!document.querySelectorAll('.modal:not(.out)').length) document.documentElement.classList.remove('lock');
});
defineExpose({ close });
</script>

<template>
  <Teleport to="body">
    <div ref="el" :class="'modal' + (cls ? ' ' + cls : '') + (out ? ' out' : '')" role="dialog" aria-modal="true" :aria-labelledby="title ? id : null" @mousedown.self="onBackdrop">
      <div :class="'mbox' + (wide ? ' wide' : '')">
        <header class="mhead"><h3 v-if="title" :id="id">{{ title }}</h3><span v-else></span><button type="button" class="btn g ic" data-mx :aria-label="t('common.close')" @click="close()"><AdminIcon name="close" /></button></header>
        <div class="mbody"><slot /></div>
      </div>
    </div>
  </Teleport>
</template>
