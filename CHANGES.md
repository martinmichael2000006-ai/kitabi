# المرحلة 1: تشغيل وإصلاح (تقرير)

البيئة: Node 22.23 · npm 10.9 · PostgreSQL 16.15 (متركّب بـ apt في الـ sandbox).

## 1) الاختبارات: قبل وبعد

| المجموعة | قبل | بعد |
|---|---|---|
| `server` node:test (`npm test`) | 107/107 | 107/107 |
| `server` Vitest + supertest (`npm run test:vitest`) | 10/10 | 10/10 |
| `tests/unit` Vitest + jsdom | 6/6 | 6/6 |
| `frontend` node:test | 33/33 | 33/33 |
| `tests/e2e` Playwright (Chromium) | لم يُشغَّل | 4/4 |
| **المجموع** | **156/156** | **160/160** |

- `frontend`: `vite build` نجح قبل وبعد.
- **`server/test/admin-filters.test.js` (8 اختبارات) نجح من أول تشغيل ومحتاجش إصلاح.** جرّبته 6 مرات متتالية، وبتوازي عالي (`--test-concurrency=8`)، وبمنطقتين زمنيتين (`Africa/Cairo` و`Pacific/Kiritimati`): كله أخضر، يعني مفيش فشل متقطع. لو ظهرلك فشل عندك، ابعتلي نص الخطأ وإصدار Node اللي بتشغّل بيه (أنا جرّبت 22 بس).
- Playwright E2E شغّلته مرة واحدة بس، بعد التعديلات (4/4 نجحوا)، فمفيش رقم "قبل" ليه. التعديلات ماتلمسش الواجهة القديمة اللي بيختبرها.

## 2) قاعدة البيانات (Postgres حقيقي)

اتطبّق `0001` → `0005` ثم `seed.sql` بالترتيب على قاعدة فاضية: **كلهم نجحوا من غير أي تعديل في ملفات الـ SQL**. وإعادة تطبيق الكل تاني (idempotency) نجحت برضه.

الـ migrations معتمدة على حاجات بتوفّرها Supabase بس (أدوار `anon` / `authenticated` / `service_role`، وسكيما `auth` بـ `auth.uid()` و`auth.jwt()` و`auth.users`، و`pgcrypto` في سكيما `extensions`). فعملت **shim** صغير بيحاكيها: `supabase/test/00_supabase_shim.sql`. السكربت `supabase/test/run.sh` بيطبّق كل حاجة بترتيبها:

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_test supabase/test/run.sh
```

الـ shim في `supabase/test/` عشان `supabase db reset` ميطبّقوش بالغلط (هو بيقرا `migrations/` و`seed.sql` بس).

فحوصات بعد التطبيق (smoke):
- أعداد الـ seed مطابقة للمذكور في ترويسته: 8 مستخدمين · 14 عرض · 10 طلبات · 15 بوست · 30 تعليق (+ 5 إشعارات و4 كتب متجر).
- 16 foreign key على `auth.users` (من `0005`).
- RLS والصلاحيات بأدوار حقيقية: `anon` بيشوف الإعلانات المعتمدة بس (6 من 14) ومحجوب عن `kitabi_orders`؛ مستخدم عادي `kitabi_me()` و`kitabi_my_orders()` شغّالين معاه و`kitabi_admin_data()` بترفضه (`forbidden`)؛ الـ owner بيدخل.

**حدود الفحص ده (مهم):** ده على Postgres 16 مع shim، مش Supabase الحقيقي. ما اتفحصتش: سلوك GoTrue الفعلي، وgrants اللي Supabase بيضيفها تلقائيًا على `public`، واختلاف إصدار Postgres على مشروعك. وكمان اختبارات الـ server كلها على `fakePostgrest` (مش على الـ SQL)، فمفيش حاجة بتجرّب الـ controllers ضد قاعدة حقيقية. ده يستاهل مرحلة لاحقة لو عايز.

## 3) ESLint + Prettier

- `server/` و`frontend/`: `eslint.config.js` (flat config: `recommended`، وللـ frontend كمان `eslint-plugin-vue` essential) + `eslint-config-prettier` + `.prettierrc.json` (عرض 120، علامات تنصيص مزدوجة) + `.prettierignore`.
- سكربتات في الاتنين: `lint` · `lint:fix` · `format` · `format:check`.
- أضفت خطوة `npm run lint` لـ job الـ backend وjob الـ frontend-vue في `ci.yml`.
- النتيجة الأولى: server = 8 تحذيرات، frontend = 14 خطأ. **بعد الإصلاح: 0 أخطاء و0 تحذيرات في الاتنين.**

اللي اتصلّح:
- `server/src/middleware/errorHandler.js`: شلت `eslint-disable` زيادة.
- `server/src/routes/v1/jobs.js`: شلت باراميتر `logger` مش مستخدم.
- `server/src/ws/hub.js`: سمّيت `logger` → `_logger` (من غير تغيير سلوك. شيله كان هيدخله جوّه `...overrides`).
- `server/test/{client,frontend-api,uploads}.test.js`: شلت imports مش مستخدمة.
- `frontend/src/i18n/core.js`: `let cat = 'other'` → `let cat;` (التعيين الأول كان بيتكتب فوقه دايمًا).
- قاعدة `no-empty` بقت `allowEmptyCatch: true` في الـ frontend (13 `catch {}` كلها حوالين `localStorage` ومقصودة).

**Prettier: ماعملتش `--write` شامل** (طلبت المشاكل الواضحة بس). `format:check` دلوقتي بيلاقي **62 ملف في server و27 في frontend** مش مطابقين. لو عايز توحّد التنسيق: `npm run format` في الاتنين، في commit لوحده عشان ميبوّظش الـ blame.

## ملاحظات للمتابعة (ماتغيّرتش)
- `createHub` بيستقبل `logger` من `app.js` بس مش بيستخدمه، يعني الـ hub مش بيسجّل حاجة. يمكن مقصود، يمكن نقص.
- `frontend/package-lock.json` ملف جديد (الأرشيف ماكانش فيه lock للـ frontend). الـ CI بيستخدم `npm install` هناك، فلو عايز builds ثابتة غيّرها لـ `npm ci` وارفع الـ lock.
- الـ lint مضبوط على `server/` و`frontend/` بس. ملفات الواجهة القديمة في الجذر (`admin.js`, `api.js`…) و`functions/` و`tests/` مش متغطية.

---

# كتابي v14: تحسينات لوحة الأدمن

الفولدر ده فيه كل حاجة:
- `kitabi-site/`: المشروع كامل بعد التعديل (انسخه مكان القديم، أو ارفعه زي ما هو).
- `admin-v14.patch`: كل التغييرات كـ diff (`patch -p0` أو `git apply` بعد ما تظبط المسارات).
- الفولدر ده نفسه برّه `kitabi-site/` عشان ملفات التوثيق متتنشرش على Cloudflare Pages.

## اللي اتغيّر (16 ملف)

| الملف | التغيير |
|---|---|
| `admin.js` | رسمتين SVG، pagination، فلاتر الطلبات والإعلانات، badges من العدّادات |
| `api.js` | `AD.ordersPage` `AD.listingsPage` `AD.listingsStats` `AD.ordersAll` `AD.refresh` (API أو fallback محلي بنفس الرد) |
| `ui.css` | ستايل الرسومات والـ pager والفلاتر المتقدمة |
| `lang/ar.js` `en.js` `fr.js` | نصوص جديدة (بلوك `I18N.add` في آخر كل ملف) |
| `server/src/schemas/{common,orders,listings}.js` | فلاتر وترتيب جديدة (كلها اختيارية) + `listingStatsQuery` |
| `server/src/utils/query.js` | `applySort` `applyInstantRange` `applyNumRange` |
| `server/src/controllers/{orders,listings}.js` | تطبيق الفلاتر + `listings.stats` |
| `server/src/routes/v1/listings.js` | `GET /listings/stats` |
| `server/testing/fakePostgrest.js` | `gt/lt/lte` وترتيب بأكتر من عمود |
| `server/test/admin-filters.test.js` | 8 اختبارات جديدة |
| `CONTRACT.md` | المرحلة 10 |

## الـ API (إضافات غير كاسرة)
- `GET /orders?scope=all`: `kind` `gov` `min_total` `max_total` `created_from` `created_before` `sort=newest|oldest|total_desc|total_asc`
- `GET /listings`: `category` `cond` `min_price` `max_price` `created_from` `created_before` `sort=newest|oldest|price_desc|price_asc`
- `GET /listings/stats` (صلاحية `listings`): `by_status`، ومع `?include=sales` كمان `sales_by_category`

## قبل ما تنشر
1. `cd server && npm test`: الاختبارات الجديدة (و99 القديمة) **متشغّلتش** عندي لأن مفيش `node_modules` في بيئتي. أي فشل ابعتهولي.
2. الواجهة اتجرّب منطقها (الفلاتر، الصفحات، حساب الرسومات في RTL/LTR) في Node، **بس مفتحتهاش في متصفح فعلي**. اتفرّج على اللوحة بعينك الأول (الرسمتين والـ pager على الموبايل بالذات).
