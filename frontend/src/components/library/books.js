/* كتابي: سجل الكتب. بنحمّل data.js و catalog.js الأصليين من فولدر الواجهة القديمة (مصدر واحد، مفيش نسخ).
   الترتيب مهم: الـ globals → data.js (بيعمل window.KFREE) → catalog.js (بيعمل window.KBK). */
import './legacyGlobals.js';
import '../../../../data.js';
import '../../../../catalog.js';

export const KBK = window.KBK;
