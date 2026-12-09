/* كتابي (المتجر): توصيل الوحدات الصافية بالخدمات الحقيقية (api / auth / i18n). الكومبوننتس بتستورد من هنا بس. */
import '../../../../data.js'; // بيحط window.KKB (كتب المتجر) من نفس ملف البيانات الأصلي، من غير نسخ
import { ref } from 'vue';
import { api, authState, friendly } from '../../services/index.js';
import { i18n } from '../../i18n/index.js';
import { useAuthStore } from '../../stores/auth.js';
import { makeLs, makeMoney, toast } from './util.js';
import { createCart } from './cart.js';
import { createShopData } from './shopData.js';
import { createStoreCatalog } from './storeCatalog.js';

export { friendly, toast };
export const ls = makeLs();
export const shop = createShopData({ api, user: () => authState.user, ls });
export const catalog = createStoreCatalog(window.KKB || []);

/* السلة + عدّادها (reactive) + شارة الهيدر القديمة لو موجودة */
export const cartCount = ref(0);
function badge(c) {
  const n = c.length; cartCount.value = n;
  const b = document.getElementById('cartn'); if (b) { b.hidden = !n; b.textContent = n; }
  const a = document.getElementById('cartbtn'); if (a) a.setAttribute('aria-label', i18n.t('nav.cart') + (n ? ' ' + n : ''));
}
export const cart = createCart(ls, badge);
cartCount.value = cart.get().length;

export const money = makeMoney(i18n.num, i18n.t);
export const catName = (c) => i18n.t('cat.' + (c || 'other'));

/* تعديلات المتجر بتتحمّل مرة واحدة في الجلسة (زي الأصل: بتتحمّل عند التشغيل) */
let storeLoaded = null;
export function loadStoreOnce() {
  return storeLoaded || (storeLoaded = shop.loadStore().then((r) => catalog.setOverrides(r.over, r.custom)));
}

/* زي U.need الأصلية: لو مفيش حساب (زائر) نطلّعه من وضع الزائر ونوديه لشاشة الدخول ويرجع للصفحة بعدها */
export async function needLogin(router) {
  if (authState.user) return true;
  const back = router.currentRoute.value.fullPath;
  await useAuthStore().signOut();
  router.push({ name: 'login', query: { redirect: back } });
  return false;
}
