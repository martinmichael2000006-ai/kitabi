# شات C — QA / أمان الـ HTML / الأدمن / axe

## اللي اتغيّر
**كود الواجهة (Vanilla JS، من غير أي تغيير بصري):**
- `settings.js`: `ttsRate/ttsPitch/flipVol` (جاية من localStorage ومن `KSet.pull`) كانت بتدخل خام في `value="…"`. بقت `KU.esc(...)`. ثغرة حقيقية (self-XSS) أثبتها باختبار.
- `admin.js` / `community.js` / `social.js` / `shop.js`: `esc()` على ids وأرقام بتدخل attributes (`o.id`, `p.id`, `c.id`, `r.id`, `r.target_id`, `o.subtotal`, `s.price`, `f.fee`, `b.id`, `l.id`, `d.id`)، و`starPicker` بيحوّل `val` لرقم. دفاع إضافي (الـ ids في الـ schema bigint).
- `index.html`: `<h1 class="sr">كتابي</h1>` في الهيدر وفي شاشة الدخول، وشلت `data-i18n-aria` من `#cartbtn` (الـ label بقى من `KShop.badge()`).
- `app.js`: `aria-label` على `#acctbtn`، `role="main"` على `.auth` (من غير overlay)، validation لحظي في الدخول (`fieldErr/checkField/bindLiveValidation`)، `.catch` على التشغيل و`refreshMe`، و`KShop.badge()` عند تغيير اللغة.
- `shop.js`: `badge()` بيحدّث `aria-label` السلة، validation لحظي في البيع (`SELL_RULES` وأخواتها)، `.catch` على `pageSell`.
- `admin.js`: `aria-label` على `select[data-status]`، label مختلف للترقيم اللي فوق القوائم، `.catch` على عرض الصور.

**اختبارات (`tests/`):** `e2e/health.spec.js` و`xss.spec.js` و`admin.spec.js` و`validation.spec.js` و`a11y.spec.js`، `support/seed.js` و`pages.js` و`shots.mjs`، وإضافة `@axe-core/playwright` لـ `package.json` و`package-lock.json`.
**وثائق:** `docs/ACCESSIBILITY.md`، `docs/screenshots/*.png` (25 لقطة: 8 صفحات × 375/768/1440 + حالة validation).

## أرقام الاختبارات (جرّبتها فعلًا، وضع التجربة، Chromium headless)
- unit (vitest): **6/6**.
- e2e: **39/39** = site 4 + health 4 + admin 4 + xss 1 + validation 2 + a11y 24. (15 غير الـ a11y اتشغّلوا مع بعض ونجحوا؛ الـ a11y اتشغّل لوحده ونجح بعد آخر تعديل كود.)
- اختبارات بتفشل فعلًا لما المشكلة تحصل: health (حقنت `console.error` فسقط) و xss (سقط على `settings.js` الأصلي).
- axe: **44 → 6** (تفاصيل في `docs/ACCESSIBILITY.md`).
- مقارنة اللقطات قبل/بعد: الفروق في نفس مستوى الفرق بين تشغيلين لنفس الكود (حركة/أوقات)، واللوجين متطابق 100%. ده مش إثبات مطلق.

## ما اتجرّبش / لازم يتجرّب عندك
- الوضع الحي (Supabase/API) كله: الأدمن والطلبات والـ validation على سيرفر حقيقي.
- `server/` ما اتشغّلتش ولا لمستها (مش في شغلي).
- قارئ شاشة وكيبورد وزوم 200% والوضع الداكن واللغات الإنجليزي/الفرنسي.
- صفحات مجتمع/قارئ/بروفايل/إعدادات/بيع/كتاب ما اتفحصتش بـ axe (اتفحصت بس بـ health للأخطاء).
- `reader.js`: `pageText().then` (سطر 60 و128) من غير `.catch`، ما لمستهم.
- `ci.yml` ما قريتوش. الـ e2e دلوقتي بياخد حوالي 4–5 دقايق (الـ a11y لوحده 2.8 دقيقة بـ 3 workers).

## محتاجه من شات تاني
- **أي شات بيعدّل `app.js` / `shop.js` / `admin.js` / `index.html`**: ممكن يحصل conflict. أماكن تعديلاتي: `showLoginView`، `bindLogin`، `renderAcct`، `Promise.all([KAPI.loadStore()…` و`I18N.onChange` في `app.js`؛ `badge`، قبل `pageSell` وجواها، و`submitListing` في `shop.js`؛ `pager` consumers و`orderCard` و`data-photos` في `admin.js`.
- **مالك `lang/*.js`**: مفتاح جديد (3 لغات) زي `adm.changeStatus` = "تغيير الحالة" عشان اسم الـ select (الحل الحالي `تطبيق #<id>`).
- **مالك `.github/workflows/ci.yml`**: لو الـ CI مش بيشغّل e2e، السطور المقترحة (ما جرّبتهاش على Actions):
  ```yaml
  - run: cd tests && npm ci && npx playwright install --with-deps chromium && npx playwright test
  ```
- **مالك التخطيط/CSS**: قص العمود الأخير ونصوص التواريخ في رسوم الأدمن عند 375 (شوف `docs/ACCESSIBILITY.md`).
- ملحوظة: `fieldErr` في `app.js` و`sellFieldErr` في `shop.js` متكرّرين عن قصد (ما لمستش `core.js` عشان مش ملكي). ممكن يتجمّعوا في `KU` لو حد مسؤول عنه.

## سطور جاهزة لـ CHANGES.md
```
- أمان: `settings.js` بيهرّب `ttsRate/ttsPitch/flipVol` قبل ما تدخل attribute (كانت جاية من localStorage/السيرفر خام)، و`esc()` على ids وأرقام في الأدمن والمجتمع والمتجر.
- إمكانية الوصول: axe على 8 صفحات × 3 مقاسات من 44 مخالفة لـ 6 (h1 مخفي، main في الدخول، أسماء لـ select وزرار الحساب، السلة بالعدد، ترقيم بأسماء مختلفة). التفاصيل في docs/ACCESSIBILITY.md.
- UX: validation لحظي في الدخول والبيع بنفس رسائل وستايل الموقع (`.fe`, `.inp[data-bad]`)، و`.catch` لتشغيل التطبيق وصفحة البيع وصور الأدمن.
- اختبارات: health (أي console error/request فاشل يفشل)، admin (رسمتين، ترقيم، فلاتر ببيانات مزروعة)، xss، validation، a11y. `npm ci` في tests لازم يتشغّل تاني (أضفنا @axe-core/playwright).
```
