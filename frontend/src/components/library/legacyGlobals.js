/* كتابي: catalog.js القديم بيدوّر على I18N و t و tn كمتغيّرات global (زي الواجهة القديمة).
   بنوفّرها هنا من i18n الجديد، وبنحمّل الملف الأصلي زي ما هو من غير نسخ (شوف books.js).
   لازم يتحمّل قبل data.js و catalog.js، عشان كده هو ملف لوحده. */
import { i18n } from '../../i18n/index.js';

window.I18N = { get lang() { return i18n.lang; } };
window.t = i18n.t;
window.tn = i18n.tn;
