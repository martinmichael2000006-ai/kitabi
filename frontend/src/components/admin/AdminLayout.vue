<script setup>
/* إطار اللوحة (زي page() في ../admin.js): الـ nav على الشمال/اليمين + #admmain اللي القسم بيتحط فيه، والتوست.
   - الـ nav: الأقسام المسموحة بس (can(perm))، والزرار الحالي aria-current="page"، والبادچ بتتحدّث من الـ API.
   - كل 45 ثانية بيعدّي tick++ (الأقسام بتسمعه وتحدّث نفسها)، ومش بيحدّث لو التاب مخفي أو في مودال أو الأدمن بيكتب. */
import { computed, onBeforeUnmount, onMounted } from 'vue';
import AdminIcon from './AdminIcon.vue';
import AdminToast from './AdminToast.vue';
import { NAV } from './adminNav.js';
import { badges, copyText, toast } from './adminState.js';
import { useAdminEnv } from './adminEnv.js';

const props = defineProps({ sec: { type: String, required: true } });
const env = useAdminEnv();
const { t, can, user } = env;

const items = computed(() => NAV.filter((s) => !s.perm || can(s.perm)));
const role = computed(() => (user.value && user.value.role) || 'admin');
const who = computed(() => (user.value && (user.value.name || user.value.email)) || '');

/* ضغطة على قسم → الراوتر (أو الأصل لو القسم لسه مانتقلش) */
function open(id) { env.goSection(id); }
/* زرار "نسخ" في كروت الطلبات (data-copy) */
function onClick(e) {
  const c = e.target.closest('[data-copy]');
  if (c) copyText(c.dataset.copy).then(() => toast(t('common.copied')));
}

let timer = 0;
onMounted(() => {
  env.refreshBadges();
  timer = setInterval(() => {
    if (document.hidden || !document.getElementById('admmain') || document.querySelector('.modal')) return;
    const ae = document.activeElement, m = document.getElementById('admmain');
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && m.contains(ae)) return; // الأدمن بيكتب في فلتر أو ملاحظة
    env.tick.value++;
  }, 45000);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div class="wrap" @click="onClick">
    <div class="adm"><nav class="admnav" :aria-label="t('adm.title')"><div class="admwho"><b>{{ who }}</b>{{ t('role.' + role) }}</div>
      <button v-for="s in items" :key="s.id" type="button" :data-sec="s.id" :aria-current="s.id === props.sec ? 'page' : null" @click="open(s.id)"><AdminIcon :name="s.icon" /><span>{{ t(s.label) }}</span><span class="bdg" :id="'bd-' + s.id" :hidden="!badges[s.id]">{{ badges[s.id] || '' }}</span></button></nav>
      <div class="admmain" id="admmain"><slot /></div></div>
    <AdminToast />
  </div>
</template>
