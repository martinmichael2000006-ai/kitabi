<script setup>
/* صفحة /admin/:arg (route component). بتقرر 3 حاجات:
   1) مفيش Supabase (وضع التجربة) أو القسم لسه ما اتنقلش (store/community/...)  → location.replace لـ admin.js الأصلية على #admin/<القسم>.
   2) مش أدمن → شاشة "مفيش صلاحية" (نفس markup الأصل).
   3) غير كده → اللوحة بـ Vue: AdminLayout + القسم (overview / orders / listings).
   وبتوفّر "البيئة" (adminEnv) للمكوّنات: الترجمة والصلاحيات وطبقة البيانات. */
import { computed, onMounted, provide, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { api, friendly } from '../../services/index.js';
import { i18n } from '../../i18n/index.js';
import { useAuthStore } from '../../stores/auth.js';
import AdminIcon from '../../components/admin/AdminIcon.vue';
import AdminLayout from '../../components/admin/AdminLayout.vue';
import AdminOverview from '../../components/admin/AdminOverview.vue';
import AdminOrders from '../../components/admin/AdminOrders.vue';
import AdminListings from '../../components/admin/AdminListings.vue';
import { ADMIN_ENV } from '../../components/admin/adminEnv.js';
import { NATIVE_SECTIONS } from '../../components/admin/adminNav.js';
import { createAdminData } from '../../components/admin/adminData.js';
import { badges } from '../../components/admin/adminState.js';
import { lookups } from '../../components/admin/adminLookups.js';
import { canOpenSection } from '../../router/adminSections.js';
import { legacyAdminUrl } from '../../components/admin/adminQuery.js';

const props = defineProps({ arg: { type: String, default: '' } });
const router = useRouter();
const auth = useAuthStore();
const data = createAdminData(api);

/* القسم من أول جزء في الرابط؛ لو مش متاح للأدمن ده → overview (زي page() في الأصل) */
const sec = computed(() => {
  const s = (props.arg || '').split('/')[0];
  return canOpenSection(s, auth.can) ? s : 'overview';
});
const native = computed(() => api.live && NATIVE_SECTIONS.includes(sec.value));
const SECTIONS = { overview: AdminOverview, orders: AdminOrders, listings: AdminListings };

/* فتح اللوحة الأصلية (admin.js). VITE_LEGACY_URL = مكان الواجهة القديمة (الافتراضي '/'). بيمنع حلقة لو هو نفس الصفحة الحالية */
function goLegacy(s) {
  const url = legacyAdminUrl(s, window.location.origin, import.meta.env.VITE_LEGACY_URL);
  if (new URL(url).pathname === window.location.pathname) { console.error('[admin] VITE_LEGACY_URL بيشاور على نفس صفحة Vue'); return; }
  window.location.replace(url);
}
function goSection(s) {
  if (api.live && NATIVE_SECTIONS.includes(s)) router.push('/admin/' + s); else goLegacy(s);
}
function checkHandoff() { if (auth.isAdmin && !native.value) goLegacy(sec.value); }
onMounted(checkHandoff);
watch(sec, checkHandoff);

/* بادچ الـ nav: طلبات جديدة / شكاوى مفتوحة / عروض معلّقة */
function refreshBadges() {
  const { can } = auth;
  if (can('orders') || can('community')) data.stats().then((s) => { if (can('orders')) badges.orders = (s.orders_by_status || {}).new || 0; if (can('community')) badges.community = +s.reports_open || 0; }).catch(() => { });
  if (can('listings')) data.listingsStats(false).then((s) => { badges.listings = (s.by_status || {}).pending || 0; }).catch(() => { });
}

const t = i18n.t;
const n = i18n.num;
provide(ADMIN_ENV, {
  t, n, d: i18n.date, ago: i18n.ago, can: auth.can, user: computed(() => auth.user), data, friendly, lookups,
  money: (v) => n(Number(v || 0)) + ' ' + t('cur'),
  tick: ref(0), goSection, refreshBadges
});
</script>

<template>
  <AdminLayout v-if="auth.isAdmin && native" :sec="sec"><component :is="SECTIONS[sec]" /></AdminLayout>
  <section v-else-if="!auth.isAdmin" class="sec first"><div class="wrap"><div class="gate"><span class="gic"><AdminIcon name="shield" /></span><h2>{{ t('adm.noAccess') }}</h2><p class="muted">{{ t('adm.noAccessD') }}</p><a class="btn" href="#">{{ t('gate.home') }}</a></div></div></section>
</template>
