/* كتابي: قوائم وأسماء الفئات والحالة (الجديد/المستعمل) لفلاتر العروض والرسومات.
   نفس الأصل: KBK.CAT_KEYS (catalog.js) و KShop.catName / KShop.condName (shop.js): الأسماء من القاموس الحالي. */
import { i18n } from '../../i18n/index.js';

export const lookups = {
  catKeys: ['nov', 'self', 'sci', 'study', 'kids', 'hist', 'faith', 'other'],
  catName: (k) => i18n.t('cat.' + (k || 'other')),
  condName: (k) => i18n.t('cond.' + k)
};
