# CONTRACT.md: عقد مشروع كتابي

> بيتحدّث بعد كل مرحلة. آخر تحديث: المرحلة 10 (لوحة الأدمن: رسمتين SVG (طلبات حسب الحالة، مبيعات حسب الفئة) + pagination حقيقي من الـ API + فلاتر متعددة للطلبات والإعلانات، و`GET /listings/stats` وفلاتر جديدة اختيارية في `GET /orders` و`GET /listings`). قبلها: المرحلة 9 (الـ SQL اتحوّل لـ migrations مرقّمة بـ Supabase CLI، + migration `0005`: Foreign Keys وتنضيف اليتامى وجدول وسيط `kitabi_order_items` وفهارس، + `supabase/seed.sql` ببيانات عربية). قبلها: المرحلة 8 (الاختبارات).

## 1) وصف المشروع
مكتبة مجانية أونلاين (قارئ PDF) + متجر كتب بأسعار ثابتة + سوق قرّاء (كتب مستعملة) + مجتمع (بوستات/تعليقات/إعجابات) + لوحة أدمن بصلاحيات.
- الواجهة: Vanilla JS من غير build، RTL، لغات ar/en/fr، راوتر على `location.hash`.
- النشر: Cloudflare Pages للواجهة (فرع `main` = إنتاج، `develop` = معاينة) + Render للـ API في `server/` (Node 20 + Express).
- الباك إند: Supabase (Auth + Postgres + RLS + دوال RPC). الدفع كاش عند الاستلام.
- وضع التجربة: لو `config.js` فاضي، `api.js` بيشتغل محليًا على جهاز الزائر.
- الأمان: CSP صارمة في `_headers` (مفيش كود مضمّن)، والكتابة كلها عبر RPC بتتحقق من الدخول والحظر والصلاحية.

## 2) هيكل الفولدرات
```
/
├─ index.html            صفحة التطبيق الوحيدة (الدخول + الهيدر + الفوتر + تحميل السكريبتات)
├─ privacy.html terms.html   قانونية (عربي فقط)
├─ check.html check.js   فحص ربط Supabase
├─ config.js             SUPABASE_URL / SUPABASE_KEY (publishable) / ADMIN_WHATSAPP / API_URL (دومين الـ API؛ فاضي = الإشعارات الفورية مقفولة) / CHAT_ENDPOINT
├─ _headers              CSP + HSTS + كاش
├─ theme-init.js         الوضع واللغة قبل أول رسمة
├─ core.js i18n.js       أدوات KU + نظام اللغات (KR = الراوتر)
├─ catalog.js data.js    سجل الكتب (f مجاني / k متجر / l سوق)
├─ auth.js api.js        الحسابات + طبقة البيانات KAPI (الطلبات/الإعلانات/الرفع عبر API_URL، الباقي Supabase)
├─ realtime.js           عميل الإشعارات الفورية (WebSocket) + مساعدات REST للإشعارات (KRT)
├─ app.js                الراوتر والدخول/الزائر والرئيسية والمكتبة وصفحة الكتاب
├─ shop.js               market shop item cart done store request orders sell
├─ community.js          community
├─ profile.js            profile u
├─ reader.js             read (قارئ PDF + استماع)
├─ admin.js              admin
├─ settings.js social.js fx.js shelf3d.js chat.js
├─ app.css shop.css ui.css legal.css
├─ lang/                 ar.js en.js fr.js
├─ lib/                  pdf.js, page-flip, orb + تراخيصهم
├─ covers/               أغلفة الكتب (121)
├─ books/                ملفات PDF (18)
├─ functions/api/        chat.js (LLM اختياري) · health.js (فحص الصحة)
├─ server/               API (Express, ES modules) ← Render (rootDir: server)
│  ├─ package.json .env.example
│  ├─ src/config.js            قراءة env + تحقق
│  ├─ src/app.js server.js     createApp(cfg) · تشغيل + إيقاف نظيف
│  ├─ src/utils/AppError.js
│  ├─ src/db/supabase.js            createDb(cfg): عميل supabase-js بـ service_role + unwrap (خطأ DB = 500 DB_ERROR)
│  ├─ src/services/adminAccess.js   قراءة kitabi_admins / kitabi_bans بـ service_role (+ كاش قصير) و hasPerm
│  ├─ src/services/audit.js         logAudit: بديل kitabi_log (بيكتب في kitabi_audit)
│  ├─ src/services/cloudinary.js    رفع موقّع على Cloudinary + isOwnUrl + thumbUrl (من غير SDK)
│  ├─ src/services/notifications.js createNotifier: حفظ الإشعار في kitabi_notifications ثم push فوري
│  ├─ src/services/mailer.js        إرسال إيميل عبر Resend (HTTPS من غير SDK): MailError.retryable، مفتاح idempotency
│  ├─ src/services/jobQueue.js      queue في الذاكرة: concurrency، retry 3 محاولات بـ backoff، حد للطابور، stop()
│  ├─ src/services/emailJobs.js     orderConfirmation + weeklyReport (collectWeeklyStats) فوق الـ queue
│  ├─ src/services/scheduler.js     مجدول أسبوعي (يوم/ساعة/timezone) من غير node-cron
│  ├─ src/emails/templates.js       قوالب الإيميل بالعربي RTL (HTML + نص) مع تهريب كل مدخلات المستخدم
│  ├─ src/ws/hub.js                 WebSocket (ws) على نفس سيرفر HTTP: مصادقة JWT، غرف user_id، heartbeat، حدود
│  ├─ src/schemas/                  zod: common.js orders.js listings.js notifications.js (قيود مطابقة للـ SQL)
│  ├─ src/controllers/              orders.js listings.js uploads.js notifications.js
│  ├─ src/utils/query.js            pagination + searchPattern آمن
│  ├─ src/utils/image.js            sniffImage: نوع الصورة من البايتات (jpeg/png/webp)
│  ├─ src/middleware/index.js       createMiddleware(cfg): بيبني كل اللي تحت
│  ├─ src/middleware/requireAuth.js requireNotBanned.js requireRole.js validate.js upload.js(multer)
│  ├─ src/middleware/rateLimit.js cors.js security.js(helmet) errorHandler.js
│  ├─ src/routes/v1/           index.js orders.js listings.js uploads.js notifications.js jobs.js
│  ├─ test/                    app.test.js middleware.test.js orders.test.js listings.test.js admin-filters.test.js uploads.test.js notifications.test.js ws.test.js client.test.js email.test.js frontend-api.test.js   (node --test)
│  ├─ vitest/                  api.spec.js (10 اختبارات Vitest + supertest) + helpers.js · vitest.config.js (بيلقط vitest/**/*.spec.js بس)
│  └─ testing/                 PostgREST وهمي + Cloudinary وهمي + helpers للاختبار (مش جوه test/ عشان node --test ما يشغّلهمش)
├─ tests/                اختبارات الواجهة (package.json لوحده عشان Cloudflare Pages ميثبّتش حاجة)
│  ├─ unit/                core.test.js + i18n.test.js (6 اختبارات Vitest + jsdom)
│  ├─ e2e/                 site.spec.js (4 اختبارات Playwright)
│  └─ support/             serve.mjs (سيرفر ثابت + config.js تجريبي) · load.js (تحميل سكريبتات الموقع في jsdom)
├─ .github/workflows/ci.yml   CI: backend + frontend-unit + e2e
├─ render.yaml           Blueprint لـ Render
├─ supabase/             قاعدة البيانات (Supabase CLI)
│  ├─ config.toml        حد أدنى (project_id + مسار الـ seed)
│  ├─ migrations/        مرقّمة، بتتطبّق بالترتيب (كلها آمنة تتكرر)
│  │  ├─ 0001_base_schema.sql              الأساس: شحن/عروض/طلبات/تقييمات/userdata + دوال السوق (supabase_setup.sql سابقًا، من غير إنشاء الأدمن)
│  │  ├─ 0002_community_admin_v3.sql       بروفايل + رفوف + مجتمع + متجر + فريق + سجل + إعدادات + دوال الأدمن (v3 سابقًا)
│  │  ├─ 0003_listing_image_urls.sql       أعمدة روابط الصور Cloudinary (v4 سابقًا)
│  │  ├─ 0004_notifications.sql            kitabi_notifications (v5 سابقًا)
│  │  └─ 0005_integrity_junction_indexes.sql   Foreign Keys + تنضيف يتامى + kitabi_order_items + فهارس
│  └─ seed.sql           بيانات تجريبية عربية (محليًا فقط): 8 مستخدمين · 15 بوست · 30 تعليق · 10 طلبات · 14 عرض
└─ CONTRACT.md
```

## 3) الراوتر (hash) والملف المسؤول
| Route | الملف |
|---|---|
| (فاضي) | app.js (pageHome) |
| library, book | app.js |
| market, shop, item, cart, done, store, request, orders, sell | shop.js |
| community | community.js |
| profile, u | profile.js |
| read | reader.js |
| admin | admin.js |

## 4) جداول Supabase
أي جدول عليه RLS. `book_key` شكله `^[fkl][0-9]{1,6}$`. التصنيفات: `nov self sci study kids hist faith other`.

**kitabi_shipping**: `gov` text PK · `fee` int ≥0 (قراءة عامة)

**kitabi_listings** (طلبات/كتب سوق القرّاء; القراءة العامة للـ approved فقط)
`id` bigint PK · `created_at` · `status` pending|approved|reserved|sold|rejected (default pending) · `title` · `author` · `category` · `cond` new|used · `price` int 1..100000 · `descr` · `thumb` · `photo` · `photo2` (base64 قديم، لحد 120KB/400KB) · **`thumb_url` · `photo_url` · `photo2_url`** (v4: روابط Cloudinary، `^https://res\.cloudinary\.com/<cloud>/image/upload/` وحتى 500 حرف) · `seller_name` · `seller_phone` · `seller_gov` · `seller_address` · `picked_up` bool · `order_id` bigint · `seller_uid` uuid · `seller_whatsapp`
قيد `kitabi_listings_has_photo_chk` (NOT VALID، للصفوف الجديدة بس): `photo` أو `photo_url` لازم واحد منهم موجود. الأعمدة الجديدة مفتوحة للزوار بـ `grant select` (الصف نفسه approved بس). العروض الجديدة من الـ API أعمدة base64 فيها NULL، والعروض القديمة وـ`kitabi_submit_listing` (base64) شغّالين زي ما هم. `kitabi_admin_photos` بترجّع `coalesce(photo, photo_url)`.

**kitabi_orders**
`id` bigint PK · `created_at` · `status` new|confirmed|shipped|delivered|cancelled · `name` · `phone` · `gov` · `address` · `notes` · `subtotal` · `ship_fee` · `total` · `items` jsonb · `user_id` uuid · `whatsapp` · `kind` (default market) · `updated_at` · `admin_note`

**kitabi_admins**: `user_id` uuid PK · `role` (default owner) · `perms` text[] · `created_at`

**kitabi_reviews**: `id` · `created_at` · `book_key` · `user_id` · `user_name` · `rating` 1..5 · `body` ≤1000 · unique(book_key,user_id) (قراءة عامة)

**kitabi_userdata**: `user_id` · `k` (1..80) · `v` jsonb (<300KB) · `updated_at` · PK(user_id,k) · صاحبه بس (trigger: `kitabi_ud_cap`)

**kitabi_profiles**: `user_id` PK · `display_name` 1..40 · `bio` ≤300 · `city` ≤60 · `quote` ≤160 · `avatar` · `goal` 0..1000 · `is_public` (default true) · `created_at` · `updated_at`

**kitabi_shelf**: `user_id` · `book_key` · `shelf` fav|read|want|reading · `added_at` · PK(user_id,book_key,shelf)

**kitabi_posts**: `id` · `created_at` · `edited_at` · `user_id` · `user_name` · `book_key` (nullable) · `book_title` 1..200 · `rating` 1..5 · `body` 10..2000 · `status` ok|hidden

**kitabi_comments**: `id` · `post_id` → posts (cascade) · `created_at` · `user_id` · `user_name` · `body` 1..500 · `status` ok|hidden

**kitabi_likes**: `post_id` → posts (cascade) · `user_id` · `created_at` · PK(post_id,user_id)

**kitabi_reports**: `id` · `created_at` · `reporter` · `kind` post|comment|review · `target_id` · `reason` ≤200 · `status` open|done · unique(reporter,kind,target_id)

**kitabi_store**: `id` · `ref` unique `^[A-Za-z0-9]{1,20}$` · `custom` bool · `title` · `author` · `category` · `price` 0..100000 (nullable) · `in_stock` bool · `hidden` bool · `thumb` · `updated_at`

**kitabi_settings**: `k` PK `^[a-z_]{1,40}$` · `v` jsonb · `updated_at` (قراءة عامة)

**kitabi_bans**: `user_id` PK · `reason` · `until` · `created_at` · `by_admin`

**kitabi_audit**: `id` · `at` · `actor` · `actor_email` · `action` · `target` · `meta` jsonb

**kitabi_notifications** (v5؛ الـ API بس بـ service_role، RLS مفعّل من غير سياسات وصلاحيات anon/authenticated ملغية): `id` bigint identity PK · `user_id` uuid not null · `kind` `^[a-z_]{1,40}$` (حاليًا `order_status`) · `title` 1..200 · `body` ≤500 · `data` jsonb (<4000 بايت، مثال `{order_id,status,previous_status}`) · `read_at` timestamptz (NULL = غير مقروء) · `created_at`. فهارس: `(user_id, id desc)` و`(user_id) where read_at is null`.

**kitabi_order_items** (0005؛ الجدول الوسيط لعلاقة many-to-many بين الطلبات وعروض سوق القرّاء، RLS مفعّل من غير سياسات وصلاحيات anon/authenticated ملغية، يعني من الـ API/الدوال بس)
`order_id` bigint → kitabi_orders(id) **ON DELETE CASCADE** · `listing_id` bigint → kitabi_listings(id) **ON DELETE RESTRICT** · `price` int ≥0 (سعر العرض وقت الطلب) · `created_at` · PK(order_id, listing_id) · فهرس على `listing_id`.
- الطلب فيه عروض كتير، والعرض ممكن يبقى في أكتر من طلب عبر الزمن (طلب اتلغى فالعرض رجع `approved` وحد تاني طلبه). `kitabi_orders.items` (jsonb) لسه لقطة للعرض والإيميلات، و`kitabi_listings.order_id` لسه "الطلب الحالي" بس.
- **بيتملا تلقائيًا**: trigger `kitabi_listings_order_items_t` (`after update of order_id` ... `when new.order_id is not null and distinct from old`) بيستدعي `kitabi_sync_order_items()` (security definer). يعني `kitabi_place_order` والـ API (`PATCH ... order_id`) بيملوه من غير أي تعديل في الكود. الـ migration كمان بتعمل backfill من `items` القديمة لطلبات `kind='market'` (بتتجاهل أي بند `id` بتاعه مش رقم أو عرض اتمسح).
- طلبات `kind='request'` (من الكتالوج) مش فيها عروض فمفيهاش صفوف هنا.
- الواجهة والـ API **لسه مبيقروش** منه (متسجّل في بنود "مفتوح" تحت).

**العلاقات (Foreign Keys) والـ ON DELETE** (0005؛ الاسم الافتراضي `<table>_<col>_fkey`)
| العمود | يشاور على | ON DELETE | السبب |
|---|---|---|---|
| `kitabi_admins.user_id` · `kitabi_bans.user_id` | `auth.users(id)` | CASCADE | الصلاحية/الحظر ملوش معنى من غير الحساب |
| `kitabi_profiles.user_id` · `kitabi_shelf.user_id` · `kitabi_userdata.user_id` | `auth.users(id)` | CASCADE | بيانات شخصية |
| `kitabi_reviews.user_id` · `kitabi_posts.user_id` · `kitabi_comments.user_id` · `kitabi_likes.user_id` | `auth.users(id)` | CASCADE | محتوى المستخدم (زي `kitabi_delete_my_data`)؛ مسح البوست بيمسح تعليقاته وإعجاباته |
| `kitabi_reports.reporter` · `kitabi_notifications.user_id` | `auth.users(id)` | CASCADE | |
| `kitabi_orders.user_id` | `auth.users(id)` | **SET NULL** | الطلب سجل مالي/توصيل فبيفضل بعد مسح الحساب |
| `kitabi_listings.seller_uid` | `auth.users(id)` | **SET NULL** | العرض ممكن يكون في طلب |
| `kitabi_audit.actor` · `kitabi_bans.by_admin` | `auth.users(id)` | SET NULL | السجل يفضل (`actor_email` محفوظ) |
| `kitabi_comments.post_id` · `kitabi_likes.post_id` | `kitabi_posts(id)` | CASCADE | موجودين من v3 |
| `kitabi_listings.order_id` | `kitabi_orders(id)` | SET NULL | |
| `kitabi_order_items.order_id` / `.listing_id` | orders / listings | CASCADE / **RESTRICT** | عرض عليه طلبات مينفعش يتمسح |
- **تنضيف اليتامى**: قبل كل قيد (لو لسه مش موجود) الـ migration بتمسح الصفوف اللي عمودها مش موجود في الجدول المرجعي (CASCADE)، أو بتصفّر العمود (SET NULL)، وبتطبع `NOTICE` بالعدد. وعروض `reserved` على طلب مش موجود بترجع `approved` قبل التصفير. تشغيلها تاني مفيهوش أي تأثير.
- **من غير FK عن قصد**: `kitabi_reports.target_id` (بيشاور على post أو comment أو review حسب `kind`، يعني polymorphic) و`book_key` في الرفوف/البوستات/التقييمات (كتالوج ثابت في `data.js` مش جدول) و`kitabi_store.ref`.
- أثر على الـ API: عرض أو إشعار بـ user_id مش موجود في `auth.users` بقى بيفشل (`DB_ERROR`) بدل ما يتخزّن يتيم. المستخدمين الحقيقيين دايمًا موجودين فمفيش تغيير عملي.

**الفهارس** (0005 بالإضافة للي كانت موجودة: `listings(status,id desc)` · `orders(user_id,id desc)` · `reviews(book_key,id desc)` · `shelf(user_id,added_at desc)` · `posts(status,id desc)` · `posts(user_id,id desc)` · `comments(post_id,id)` · `audit(id desc)` · `notifications` ×2)
| الفهرس | الاستعلام اللي بيخدمه |
|---|---|
| `kitabi_listings_seller_idx (seller_uid, id desc)` جزئي | عروضي (`GET /listings?scope=mine`) + حد 5 عروض/ساعة + FK |
| `kitabi_listings_order_idx (order_id)` جزئي | `where order_id = ?` عند تسليم/إلغاء الطلب + FK |
| `kitabi_orders_status_idx (status, id desc)` | فلتر `status` في `GET /orders` والأدمن |
| `kitabi_orders_created_idx (created_at desc)` | التقرير الأسبوعي |
| `kitabi_reviews_user_idx (user_id, created_at desc)` | عدّاد البروفايل + المسح + FK |
| `kitabi_posts_book_idx (book_key, id desc)` جزئي (`status='ok'`) | الفيد حسب كتاب |
| `kitabi_comments_user_idx` · `kitabi_likes_user_idx` `(user_id, created_at desc)` | حدود المعدّل (30 تعليق/120 إعجاب في الساعة) + المسح + FK |
| `kitabi_reports_open_idx (id desc)` جزئي (`status='open'`) · `kitabi_reports_target_idx (kind, target_id)` | لوحة الإشراف |
| `kitabi_audit_actor_idx` · `kitabi_bans_by_admin_idx` جزئيين | عشان `ON DELETE SET NULL` ميعملش scan كامل |
| `kitabi_order_items_listing_idx (listing_id)` | البحث العكسي "العرض ده كان في أنهي طلبات" + فحص RESTRICT |
- مفيش `CREATE INDEX CONCURRENTLY` لأن الـ migrations بتتنفّذ في transaction (الجداول لسه صغيرة). على جدول كبير شغّل الفهارس يدويًا بـ CONCURRENTLY قبل الـ migration.
- مش مضاف عن قصد: بحث نصي على `book_title`/`user_name` في الفيد (`like '%q%'` محتاج `pg_trgm`).

## 5) دوال RPC
تنفيذ للزوار (anon) متأكَّد منه: `kitabi_me`, `kitabi_profile_get`, `kitabi_avatars`, `kitabi_feed`, `kitabi_feed_side`, `kitabi_comments_list`. الباقي بيتحقق من الدخول/الصلاحية جوه الدالة. لو الدالة معرّفة في الملفين، نسخة v3 هي الفعّالة (me, request_book, admin_data, admin_listing_update, admin_order_update, admin_photos, delete_review).

**مستخدم**
- `kitabi_me()` · `kitabi_uname()` · `kitabi_delete_my_data()`
- `kitabi_profile_get(p_uid)` · `kitabi_profile_save(p_name,p_bio,p_city,p_quote,p_avatar,p_goal,p_public)` · `kitabi_avatars(p_ids[])`
- `kitabi_my_shelves()` · `kitabi_shelf_set(p_book,p_shelf,p_on)`
- `kitabi_add_review(p_book,p_rating,p_body)` · `kitabi_delete_review(p_id)`
- `kitabi_feed(p_sort,p_q,p_book,p_user,p_limit,p_offset)` · `kitabi_feed_side()`
- `kitabi_post_create(p_title,p_book,p_rating,p_body)` · `kitabi_post_edit(p_id,p_body,p_rating)` · `kitabi_post_delete(p_id)`
- `kitabi_comments_list(p_post)` · `kitabi_comment_add(p_post,p_body)` · `kitabi_comment_delete(p_id)`
- `kitabi_like_toggle(p_post)` · `kitabi_report(p_kind,p_id,p_reason)`
- `kitabi_place_order(p_name,p_phone,p_whatsapp,p_gov,p_address,p_notes,p_ids[])` · `kitabi_my_orders()`
- `kitabi_request_book(p_title,p_author,p_ref,p_name,p_phone,p_whatsapp,p_gov,p_address,p_notes,p_isbn)`
- `kitabi_submit_listing(p_title,p_author,p_category,p_cond,p_price,p_descr,p_thumb,p_photo,p_photo2,p_seller_name,p_seller_phone,p_seller_gov,p_seller_address)`

**أدمن/فريق**
- عام: `kitabi_admin_data()` · `kitabi_admin_stats()` · `kitabi_admin_audit(p_limit)` · `kitabi_admin_users(p_q,p_limit,p_offset)` · `kitabi_admin_reviews(p_limit)` · `kitabi_admin_moderation()`
- طلبات: `kitabi_admin_order_update(p_id,p_status,p_price)` · `kitabi_admin_order_note(p_id,p_note)`
- بيع: `kitabi_admin_listing_update(p_id,p_status,p_picked)` · `kitabi_admin_listing_edit(p_id,p_title,p_author,p_price,p_category,p_cond,p_descr)` · `kitabi_admin_photos(p_id)`
- متجر: `kitabi_admin_store_add(p_title,p_author,p_category,p_price,p_thumb)` · `_store_edit(p_id,p_title,p_author,p_category,p_price,p_thumb)` · `_store_set(p_ref,p_price,p_in_stock,p_hidden,p_clear_price)` · `_store_bulk(p_refs[],p_price)` · `_store_delete(p_ref)`
- مجتمع: `kitabi_admin_post_set(p_id,p_status)` · `kitabi_admin_comment_set(p_id,p_status)` · `kitabi_admin_report_done(p_id)`
- مستخدمون: `kitabi_admin_ban(p_user,p_reason,p_days)` · `kitabi_admin_unban(p_user)`
- فريق: `kitabi_admin_team()` · `kitabi_admin_team_set(p_email,p_role,p_perms[])` · `kitabi_admin_team_remove(p_user)`
- إعدادات: `kitabi_admin_setting_set(p_k,p_v)` · `kitabi_admin_shipping_set(p_gov,p_fee)`

**داخلية (helpers)**: `kitabi_is_admin()` · `kitabi_perm(p)` · `kitabi_assert_ok()` · `kitabi_log(p_action,p_target,p_meta)` · `kitabi_ud_cap()` (trigger)

## 6) نقاط HTTP
| المسار | الوصف |
|---|---|
| `GET /api/health` | `{status,timestamp,checks.supabase}`؛ 200 تمام / 503 لو Supabase مش متاح |
| `POST /api/chat` | بروكسي LLM اختياري (محتاج `LLM_URL` `LLM_KEY` `LLM_MODEL` و`CHAT_ENDPOINT` في config.js) |

**Render API (server/)**: دومين منفصل `https://kitabi-api.onrender.com` (مثال).
| المسار | الوصف |
|---|---|
| `GET /api/health` | `{status:"ok",timestamp,uptime}` (200)؛ مفيش فحص Supabase لسه |
| `/api/v1/*` | شوف "endpoints الـ API" تحت. أي مسار غير معروف → 404 `ROUTE_NOT_FOUND` |

**ترتيب الـ middleware في `server/src/app.js`**: helmet ← CORS ← `GET /api/health` (قبل الـ rate limit) ← rate limit عام ← rate limit كتابة ← `express.json` ← `/api/v1` ← 404 ← معالج الأخطاء.

**endpoints الـ API (`/api/v1`)** — كلها محتاجة `Authorization: Bearer <access_token>`. الاستعلامات بـ `supabase-js` بمفتاح service_role (بيتخطّى RLS)، فكل الصلاحيات والقيود متنفّذة في الـ API.

| Method + المسار | مين | الوصف |
|---|---|---|
| `GET /orders` | مستخدم | طلباتي (أعمدة `kitabi_my_orders` بالظبط، من غير بيانات البائعين). `scope=all`: كل الطلبات بكل الأعمدة لصلاحية `orders` |
| `POST /orders` | مستخدم غير محظور | `kind:"market"` (= `kitabi_place_order`) أو `kind:"request"` (= `kitabi_request_book`) |
| `GET /orders/:id` | صاحب الطلب أو `orders` | غير كده 404 (مبنكشفش وجود طلبات الناس) |
| `PATCH /orders/:id/status` | `orders` | `{status?, price?}` (واحد على الأقل) = `kitabi_admin_order_update` |
| `GET /listings` | مستخدم | `scope=public` (الافتراضي: `approved` بس، أعمدة عامة من غير بيانات البائع) · `mine` (عروضي بكل حالاتها) · `all` (لصلاحية `listings`: كل الأعمدة من غير `photo/photo2`) |
| `GET /listings/stats` | `listings` | `{data:{by_status:{pending,approved,reserved,sold,rejected}}}` (5 عدّادات رخيصة، بيستخدمها badge القايمة وأرقام أزرار الحالة). مع `?include=sales` بيزيد `sales_by_category:[{category,count,total}]` (عروض `sold` مجمّعة بالفئة، الأعلى `total` أول) و`sales_truncated` (true لو العروض المباعة عدّت 20 ألف). غير ده 400 |
| `POST /uploads/image` | مستخدم غير محظور | يرفع صورة واحدة على Cloudinary ويرجّع `{data:{url}}` (شوف "رفع الصور" تحت) |
| `POST /listings` | مستخدم غير محظور | زي `kitabi_submit_listing` بس الصور **روابط** (`photo_url`) مش base64. بيتعمل `pending` و`seller_uid` من التوكن |
| `PATCH /listings/:id/status` | `listings` | `{status: pending\|approved\|rejected, picked_up?}` = `kitabi_admin_listing_update` |
| `GET /notifications` | مستخدم | إشعاراتي (الأحدث أول). `page` · `limit` (1..50، افتراضي 20) · `unread=true\|false`. الرد `meta` فيه كمان `unread_count` |
| `PATCH /notifications/:id/read` | صاحب الإشعار | بيعلّم مقروء (idempotent: لو مقروء بيرجّع زي ما هو). إشعار حد تاني أو مش موجود = 404 |
| `PATCH /notifications/read-all` | مستخدم | بيعلّم كل غير المقروء. الرد `{data:{updated}, meta:{unread_count:0}}` |
| `WS /ws` | مستخدم | إشعارات فورية (شوف "WebSocket" تحت) |
| `POST /jobs/weekly-report` | سر cron | بيشغّل التقرير الأسبوعي دلوقتي (شوف "الإيميلات" تحت). هيدر `x-cron-secret: <CRON_SECRET>`. `?force=true` = ابعت تاني حتى لو اتبعت النهارده. الرد 202 `{data:{queued,recipients,orders}}`. 401 سر غلط · 404 لو `CRON_SECRET` مش متحدد · 409 `MAIL_DISABLED` / `NO_RECIPIENTS` · 500 لو قاعدة البيانات فشلت (عشان الـ cron يشوف الفشل) |

- **فلاتر القوائم (المرحلة 10، كلها اختيارية وغير كاسرة)**: الطلبات `kind` (market|request) · `gov` (تطابق تام) · `min_total` / `max_total` (أرقام صحيحة ≥ 0، الحدين شاملين) · `created_from` (شاملة) / `created_before` (مش شاملة) كلحظة ISO بـ UTC (`2026-12-05T00:00:00.000Z`؛ الواجهة بتحوّل حدود اليوم المحلي) · `sort` = `newest` (الافتراضي، `id` تنازلي) | `oldest` | `total_desc` | `total_asc`. العروض `category` · `cond` · `min_price` / `max_price` · `created_from` / `created_before` · `sort` = `newest` | `oldest` | `price_desc` | `price_asc`. كل ترتيب بيخلص بـ `id` عشان الصفحات تفضل ثابتة. التعارض (`min` أكبر من `max`، أو `created_from` مش قبل `created_before`) = 400 `VALIDATION_ERROR`. بحث الأدمن `q` في الطلبات بقى يشمل `whatsapp` كمان. الفلاتر دي مبتغيّرش الصلاحيات (`scope=all` لسه لصلاحية `orders`/`listings`).
- **query للقوائم**: `page` (≥1، افتراضي 1) · `limit` (1..100 للطلبات، 1..50 للعروض لأن العروض القديمة فيها `thumb` base64 لحد 120KB؛ افتراضي 20) · `status` · `q` (حتى 100 حرف) · `scope`. الترتيب `id` تنازلي. `q` للطلبات: `gov`/`address` (+ `name`/`phone` للأدمن) أو رقم الطلب لو أرقام بس. للعروض: `title`/`author` (+ `seller_name`/`seller_phone`/رقم العرض للأدمن).
- **رد النجاح**: `{ "data": ... }` والقوائم `{ "data": [...], "meta": { "page", "limit", "total", "pages" } }`. الإنشاء 201.
- **`POST /orders` (market)**: `{kind, name, phone, whatsapp, gov, address, notes?, listing_ids[1..20]}`. السعر والشحن بيتحسبوا من الـ DB (`kitabi_listings` و`kitabi_shipping`) ومبيتاخدوش من العميل. رد: `{order_id, subtotal, ship_fee, total}`. **(request)**: `{kind, name, phone, whatsapp, gov, address, notes?, title, author?, ref?, isbn?}` والسعر من `kitabi_store` لو `isbn` موجود ومش مخفي. رد: `{order_id, ship_fee, price, total}`.
- **قيود المدخلات (من الـ SQL)**: `name` 2..80 · `phone`/`whatsapp` `^[0-9+]{8,15}$` بعد شيل المسافات (whatsapp إجباري في الطلبات) · `address` 8..300 · `notes` ≤300 · `gov` لازم في `kitabi_shipping` · العروض: `title` 1..200، `price` 1..100000 (صحيح)، `cond` new|used، `category` من القائمة (الافتراضي other)، `descr` ≤1000، `photo_url` (إجباري) و`photo2_url` (اختياري): روابط https من `res.cloudinary.com` وحتى 500 حرف (وفحص الملكية تحت). الجسم `strict`: أي حقل زيادة (زي `status` أو `total`) = 400. ده بيفرق عن الـ SQL اللي بيقصّ النصوص الطويلة، هنا بنرفضها.
- **حالات الطلب**: `new|confirmed|shipped|delivered|cancelled`. زي الـ SQL: تتغيّر بحرية لحد `delivered`/`cancelled` (نهائيين، بعدها 409 `ORDER_FINAL`). `delivered` ← عروض الطلب `sold`. `cancelled` ← عروضه ترجع `approved` و`order_id=null`. `price` لطلبات `kind=request` بس (0..1000000) وبيحدّث `subtotal/total` وسعر البند، غير كده 409 `PRICE_NOT_ALLOWED`.
- **حالات العرض**: `pending|approved|reserved|sold|rejected`. الأدمن بيحط `pending|approved|rejected` بس، وعلى عرض حالته الحالية واحدة منهم. `reserved`/`sold` بيتحكّم فيهم الطلب، فمحاولة تغييرهم = 409 `LISTING_LOCKED` (الـ SQL كان بيتجاهلها بصمت).
- **حدود زي SQL**: 8 طلبات/ساعة للمستخدم (429 `TOO_MANY_ORDERS`) و5 عروض/ساعة للبائع (429 `TOO_MANY_LISTINGS`). حد الجسم JSON لكل المسارات 100KB (الصور بقت روابط). رفع الصور: 20 صورة/ساعة لكل مستخدم (`RATE_LIMIT_UPLOAD_MAX`).
- **أخطاء جديدة**: 400 `VALIDATION_ERROR` (+ `error.details: [{in,path,message}]`) · 400 `INVALID_GOV` · 404 `ORDER_NOT_FOUND` `LISTING_NOT_FOUND` · 409 `LISTING_UNAVAILABLE` `UNAVAILABLE` (مخزون الكتالوج) `ORDER_FINAL` `PRICE_NOT_ALLOWED` `LISTING_LOCKED` · 429 `TOO_MANY_ORDERS` `TOO_MANY_LISTINGS` · 500 `DB_ERROR` `PARTIAL_UPDATE` (التفاصيل في اللوج بس).
- **رفع الصور (`POST /api/v1/uploads/image`)**: `multipart/form-data` بحقل واحد اسمه `file`. multer في الذاكرة، الحد **2MB** والـ mimetype لازم `image/*`، وبعدها بنفحص البايتات (jpeg/png/webp بس، فـ SVG وGIF مرفوضين حتى لو اتعلنوا `image/*`). بنرفع على Cloudinary برفع موقّع (`allowed_formats=jpg,png,webp`) في مجلد `<CLOUDINARY_FOLDER>/<uid>/` من غير اسم الملف الأصلي. الرد 201 `{ "data": { "url": "https://res.cloudinary.com/.../abc.jpg" } }`. الأخطاء: 400 `NO_FILE` `UNEXPECTED_FILE` `BAD_UPLOAD` · 413 `FILE_TOO_LARGE` · 415 `UNSUPPORTED_MEDIA_TYPE` · 429 `RATE_LIMITED` · 502 `UPLOAD_FAILED` (Cloudinary فشل أو رد غلط) · 500 `SERVER_MISCONFIGURED` (مفاتيح Cloudinary ناقصة). الترتيب: `requireAuth` ← `requireNotBanned` ← `uploadLimiter` ← multer ← الرفع.
- **الصور في `POST /listings`**: `photo_url` من رد الرفع. الـ API بيقبل الرابط بس لو هو **بالظبط** شكل اللي بنرجّعه (`https://res.cloudinary.com/<cloud>/image/upload/[v123/]<folder>/<uid>/<id>.(jpg|png|webp)` من غير query/تحويلات/port) و`<uid>` هو المستخدم نفسه، يعني مفيش روابط خارجية ولا استخدام صور مستخدم تاني. غير كده 400 `INVALID_PHOTO_URL` (أو `VALIDATION_ERROR` لو الدومين غلط). المصغّرة `thumb_url` بتتولّد من `photo_url` بإضافة `CLOUDINARY_THUMB_TRANSFORM` بعد `/image/upload/`. الحقول `thumb`/`photo`/`photo2` (base64) بقت مرفوضة (400) في الـ API.
- **سجل النشاط**: تغيير حالة/سعر طلب وحالة عرض بيتسجّل في `kitabi_audit` (`order_status` `order_price` `listing_status`) بنفس أعمدة `kitabi_log`. لو التسجيل فشل بيتكتب في اللوج والعملية بتكمّل.

**WebSocket (`/ws`)** — مكتبة `ws` على نفس سيرفر HTTP والمنفذ (`app.hub.attach(server)` في `server.js`، وبيتقفل بـ `1001` وقت SIGTERM). Render بيدعم WebSocket على الـ web services العادية.
- **الاتصال**: `wss://<API_URL>/ws`. المصادقة بنفس JWT بتاع Supabase، بطريقتين: **أول رسالة** `{"type":"auth","token":"..."}` (الأفضل: التوكن مش بيظهر في لوجات الـ URL) أو `?token=` في الـ URL. لازم المصادقة تتم خلال 5 ثواني. أي رسالة قبل المصادقة = إغلاق `4401`.
- **Origin**: المتصفح بيبعت `Origin` وWebSocket مش بيخضع لـ CORS، فالسيرفر بيفحصه مقابل `CORS_ORIGINS` (غير المسموح 403 قبل الـ upgrade). العملاء من غير `Origin` (مش متصفحات) عاديين.
- **الغرف**: غرفة لكل `user_id`. العميل مبيقدرش يشترك في غرفة حد تاني ولا يبعت لحد؛ السيرفر هو اللي بيعمل push. حد أقصى 10 اتصالات لكل مستخدم (الأقدم بيتقفل `4409`).
- **رسائل السيرفر**: `{"type":"ready","user_id","exp"}` بعد المصادقة · `{"type":"pong"}` · `{"type":"notification","data":{id,kind,title,body,data,read_at,created_at}}` · `{"type":"read","id"}` أو `{"type":"read","all":true}` (لما إشعار يتعلّم مقروء من تاب/جهاز تاني) · `{"type":"error","code":"BAD_MESSAGE"|"UNKNOWN_TYPE"}`. **رسائل العميل**: `auth` (أول رسالة، وبعدين لتجديد التوكن لنفس المستخدم) و`ping`.
- **انتهاء التوكن**: السيرفر بيقفل الاتصال `4401 token_expired` وقت `exp`. العميل بيجدّد على نفس الاتصال قبلها بإعادة إرسال `auth` بتوكن جديد (لنفس المستخدم، غير كده `4403`).
- **أكواد الإغلاق**: `4401` مصادقة ناقصة/غلط/منتهية (والسبب في الـ reason: `invalid_token` `token_expired` `auth_required`) · `4403` تجديد لمستخدم تاني · `4408` مهلة المصادقة · `4409` اتفتح اتصال أحدث (عدّى الحد) · `4423` المستخدم محظور (reason=banned؛ الفحص عند المصادقة والتجديد وكل 30 ثانية) · `4429` أكتر من 30 رسالة/10 ثواني · `1003` رسالة غير نصية · `1009` أكبر من 4KB · `1011` إعداد ناقص · `1013` خدمة المصادقة مش متاحة (جرّب بعدين) · `1001` السيرفر بيقفل.
- **Heartbeat**: السيرفر بيعمل ping كل 25 ثانية وبيقفل اللي مش بيرد (`terminate`). ده كمان بيمنع بروكسيات Render/Cloudflare من قفل الاتصال الخامل.
- **الإشعارات**: لما حالة طلب تتغيّر في `PATCH /orders/:id/status` (والحالة الجديدة غير القديمة) بيتحفظ إشعار `kind=order_status` لصاحب الطلب (`title: "طلب رقم #id"`، `body` بالعربي حسب الحالة، `data: {order_id,status,previous_status}`) وبعدين يتبعت فورًا لكل اتصالاته. الحفظ الأول وبعدين الـ push، فلو المستخدم أوفلاين بيلاقيه من `GET /notifications`. تسعير بس أو نفس الحالة = من غير إشعار. فشل حفظ الإشعار بيتسجّل في اللوج ومبيكسرش تغيير الحالة (والـ push بيتلغي لأن الإشعار ملوش id).
- **مفيش replay**: اللي يفوت وقت انقطاع الاتصال مبيتبعتش تاني، فالعميل بيجيب غير المقروء من REST بعد كل اتصال (`onSync`).
- **عميل الواجهة `realtime.js`** (`window.KRT`): `KRT.start({apiBase, getToken, onNotification, onUnread, onSync, onState})` · `stop()` · `list()` · `markRead(id)` · `markAllRead()` · `state()` · `unread()`. بيتشغّل لوحده لو `KITABI_CONFIG.API_URL` متظبّط (بيتصل لما المستخدم يدخل ويقفل لما يطلع عن طريق `KA.onChange`، و`KA.token` متصدّرة من `auth.js` عشان كده) ويطلّق `KU.toast` وأحداث `kitabi:notification` و`kitabi:unread` على `window`. إعادة اتصال تلقائي: backoff أُسّي 1ث ← 30ث مع jitter، وفورًا لما الصفحة ترجع ظاهرة أو النت يرجع؛ كشف الاتصال الميت بـ ping/pong من العميل (25ث + مهلة 10ث)؛ تجديد التوكن على نفس الاتصال عند 80% من عمره؛ `4409` = `replaced` ومبيعيدش لوحده (عشان مفيش ping-pong بين التابات)؛ `4423` = `banned` ومبيعيدش لوحده.
- أخطاء الإشعارات: 404 `NOTIFICATION_NOT_FOUND` · 400 `VALIDATION_ERROR`.

**الاختبارات و CI**
- **تشغيل محلي**: `cd server && npm test` (node:test، الاختبارات الشاملة، 99) · `npm run test:vitest` (Vitest + supertest، 10) · `npm run test:all` الاتنين. `cd tests && npm test` (Vitest + jsdom، 6) · `npm run test:e2e` (Playwright، 4؛ أول مرة `npx playwright install chromium`).
- **backend Vitest** (`server/vitest/api.spec.js`): health (200، no-store، بره الـ rate limit) · 401 (من غير token / token غلط / منتهي، ومفيش لمس لقاعدة البيانات) · 403 (مستخدم عادي، أدمن من غير صلاحية orders، `scope=all`) · 400 للـ body (details بالحقول وحقول غريبة مرفوضة ومفيش كتابة) · 400 للـ query/params · pagination (`meta` page/limit/total/pages، الأحدث أول، طلبات المستخدم بس، صفحة فاضية، الافتراضي 20) · rate limit (عام وكتابة، 429 + Retry-After) · errorHandler (404 `ROUTE_NOT_FOUND`، `INVALID_JSON`، `PAYLOAD_TOO_LARGE`، وشكل `{error:{code,message}}` بس) · فشل DB = 500 `DB_ERROR` من غير تسريب · Supabase mock (`vi.fn`) بيتأكد من مفتاح service_role وفلتر `user_id` وإن طلب حد تاني 404.
- **mock Supabase** في الاختبارات = `vi.fn` فوق PostgREST وهمي (`testing/fakePostgrest.js`) بيطبّق قيود الـ SQL، من غير أي اتصال حقيقي. Cloudinary وResend وهميين برضه.
- **اختبارات الواجهة** (`tests/unit`): `core.js` (`esc`، `digits`/`money`، `img` الأمنية، `friendly`) و`i18n.js` (`t` + interpolation + fallback، `setLang` + dir/lang/localStorage/`data-i18n`، وتأكيد إن مفاتيح en/fr كلها موجودة في ar). السكريبتات بتتحمّل بـ `(0, eval)` في jsdom بنفس ترتيب `index.html`.
- **E2E** (`tests/e2e/site.spec.js`): الرئيسية (عربي RTL، من غير أخطاء JS ولا 4xx لأصول الموقع) · دخول الزائر ("كمّل كزائر" + بيتفتكر بعد الريفرش) · حماية الأدمن للزائر (`محتاج حساب`) · حماية الأدمن لمستخدم عادي (`مفيش صلاحية`). بتشتغل على `support/serve.mjs` اللي بيرجّع `config.js` تجريبي (من غير Supabase ولا API)، وأي طلب لبره localhost بيتقفل.
- **CI** (`.github/workflows/ci.yml`): على كل push (main/master) وpull request، تلات jobs بالتوازي بـ Node 22: `backend` و`frontend-unit` و`e2e` (Chromium بـ `--with-deps`، وبيرفع `playwright-report` لو فشل). مفيش أسرار مطلوبة. بيستخدم `npm ci` فلازم `package-lock.json` في `server/` و`tests/` يتـcommit.

**ربط الواجهة بالـ API (`api.js`)**
- **التفعيل**: `KITABI_CONFIG.API_URL` (من غير `/` في الآخر؛ `API_BASE` اسم قديم لسه مقبول). الشرط `USE_API = Supabase متظبّط && API_URL`. لو فاضي أو في وضع التجربة المحلي كل حاجة بتشتغل زي ما كانت (RPC / local).
- **اللي بقى على الـ API**: `KAPI.order` (`POST /orders` kind=market) · `KAPI.request` (kind=request) · `KAPI.myOrders` (`GET /orders?scope=mine`، كل الصفحات بـ limit 50 لحد 10 صفحات) · `KAPI.listings` (`GET /listings?scope=public`، لحد 4 صفحات = 200) · `KAPI.submit` (بيرفع الصورة/الصورتين `POST /uploads/image` ثم `POST /listings` بـ `photo_url`/`photo2_url`؛ الـ thumb من السيرفر) · `KAPI.uploadImage(File|Blob|dataURI)` جديدة · `KAPI.admin.orderUpdate` (`PATCH /orders/:id/status`، ودي اللي بتبعت الإشعار الفوري) · `KAPI.admin.listingUpdate` لما فيه status (`PATCH /listings/:id/status`). التحويل من `p_*` لأسماء الـ API جوّه `api.js` فـ `shop.js` وباقي الواجهة مفيهمش تغيير.
- **لسه على Supabase مباشرة**: الرفوف والبروفايل والمجتمع والتقييمات ومتجر الكتب والإعدادات والشحن وقوائم الأدمن (`orderNote` `listingEdit` وغيرهم) وتحديث `picked` لوحده (الـ API بيطلب `status` دايمًا) و`kitabi_me`.
- **التوكن**: `KA.token()` (بيجدّد لوحده) كـ `Authorization: Bearer`. من غير جلسة = `MISSING_TOKEN` (`message: "login"`).
- **الأخطاء الموحّدة**: أي فشل (رد `{error:{code,message,details}}` أو انقطاع شبكة `NETWORK_ERROR` أو رد مش JSON `HTTP_<status>`) بيتحوّل لـ `Error` فيه `code` و`status` و`apiMessage` و`details`. و`message` = الكود القصير القديم اللي `U.friendly` والواجهة بتترجمه (`unavailable` `too_many` `gov` `banned` `forbidden` `final` `not_found` `login` `photo`...). `VALIDATION_ERROR` بيتترجم بحسب أول حقل غلط (`phone` `address` `listing_ids`→`empty_cart`...). `TOKEN_EXPIRED` → `JWT expired`. أي كود غير معروف بيرجع `message` الإنجليزي من السيرفر.
- **الإشعارات**: `realtime.js` بيتصل بـ `wss://<API_URL>/ws` لما المستخدم يدخل (ويقفل لما يطلع) ويعرض كل إشعار في `KU.toast` (العنوان: النص) ويطلّق `kitabi:notification` و`kitabi:unread`.
- **الصور**: `U.img` (core.js) بقت تقبل كمان `https://res.cloudinary.com/...` (كانت data: بس)، وإلا صور الإعلانات الجديدة مكانتش هتظهر.
- **CSP**: `connect-src` لازم يفيها `https://<api-domain> wss://<api-domain>` في **`_headers` وفي `<meta http-equiv="Content-Security-Policy">` في `index.html` الاتنين** (الأضيق منهم هو اللي بيحكم). الموجود دلوقتي `kitabi-api.onrender.com`؛ لو دومين Render عندك غيره بدّله في الملفين وفي `API_URL`.

**الإيميلات (Resend) والـ jobs في الخلفية**
- **المزوّد**: Resend عبر `fetch` على `https://api.resend.com/emails` (من غير SDK). اخترناه بدل nodemailer/SMTP لأن Render بيقفل منافذ SMTP الصادرة على الخطة المجانية. لازم دومين المرسِل يكون متحقَّق في Resend. من غير `RESEND_API_KEY` + `MAIL_FROM` كل حاجة بتشتغل عادي من غير إيميلات (تحذير في اللوج وقت الإقلاع).
- **الـ queue** (`services/jobQueue.js`): في الذاكرة. `enqueue()` بيرجع فورًا (sync ومبيرميش)، فإيميل التأكيد **مبيأخّرش رد `POST /orders`** ولا بيكسره حتى لو Resend واقع أو معلّق. concurrency 2، حد أقصى 200 شغل مستني (الزيادة بتتجاهل وتتسجّل). **3 محاولات** لكل إيميل، والانتظار بين المحاولات 2ث ثم 8ث (±20% jitter). بتتعاد: خطأ شبكة/مهلة (10ث) و408 و409 و429 و5xx. مبتتعادش: باقي 4xx (مفتاح غلط 401، بيانات غلط 422...). الفشل النهائي بيتسجّل في اللوج (من غير إيميل المستلم كامل ولا المفتاح).
- **عدم التكرار**: كل إيميل ليه مفتاح `Idempotency-Key`: `order-<id>-confirmation` و`weekly-report-<YYYY-MM-DD>-<hash المستلم>`. لو محاولة اتعادت بعد ما الأولى نجحت فعلًا (مهلة مثلًا) Resend مبيبعتش مرتين (المفتاح بيتحفظ 24 ساعة). رد `409 invalid_idempotent_request` بيتعامل معاه كـ"اتبعت قبل كده".
- **تأكيد الطلب**: بعد نجاح `POST /orders` بيتحط في الطابور إيميل لـ `req.user.email` (إيميل الـ JWT؛ مستخدم anonymous من غير إيميل = مفيش إيميل). فيه رقم الطلب والبنود والإجمالي والعنوان وزر `SITE_URL`. طلب الكتاب اللي سعره لسه مش محدد بيعرض "السعر بعد المراجعة". الطلب المرفوض (400/409) مفيش له إيميل.
- **التقرير الأسبوعي** (`services/emailJobs.js`): آخر 7 أيام: عدد الطلبات، قيمتها (من غير الملغي)، قيمة المسلَّم، التوزيع حسب الحالة والنوع، أكتر 5 محافظات، وكمان اللي مستني تصرّف دلوقتي (طلبات `new` وإعلانات `pending`). بيتبعت إيميل منفصل لكل مستلم في `ADMIN_REPORT_EMAILS` (كل واحد retry لوحده). الحد 20 ألف طلب في التقرير (بعده بيتعلّم "مقطوع").
- **التشغيل**: (1) المجدول الداخلي: كل 30 ثانية بيفحص، وبيشتغل مرة في اليوم `REPORT_DAY` (0=الأحد..6=السبت، الافتراضي السبت) الساعة `REPORT_HOUR` (9) بتوقيت `REPORT_TZ` (Africa/Cairo، بيراعي التوقيت الصيفي). لو فشل بيعيد كل 5 دقايق لحد 3 مرات. (2) أو cron خارجي بـ `POST /api/v1/jobs/weekly-report` بسر `CRON_SECRET` (24 حرف+). ده **الأضمن على Render المجاني** لأن الخدمة بتنام بعد 15 دقيقة خمول والمجدول الداخلي مش بيصحّيها؛ الـ cron الخارجي بيصحّيها. لو بتستخدم الـ cron الخارجي حط `REPORT_SCHEDULE_ENABLED=false` (والمفتاح اليومي بيمنع التكرار لو الاتنين اشتغلوا). مفيش إرسال لو `ADMIN_REPORT_EMAILS` فاضي.
- **الأمان**: كل نص من المستخدم (عناوين الكتب، الاسم، العنوان) بيتهرّب قبل ما يدخل HTML الإيميل. `MAIL_FROM` والـ subject بيترفضوا لو فيهم CR/LF (منع حقن هيدرز). المستلم بيتفحص بنمط إيميل صارم قبل أي طلب شبكة. إيميلات الناس بتتطبع في اللوج مقنّعة (`a***@x.com`).
- **القوالب**: `src/emails/templates.js`، HTML بجداول و inline styles (RTL، `lang="ar"`) + نسخة نصية. للتعديل غيّر الدوال `orderConfirmation` و`weeklyReport` بس.

**الأمان (server/)**
- **`requireAuth`**: الواجهة تبعت `Authorization: Bearer <access_token بتاع Supabase>`. التحقق بـ `jose` من JWKS `SUPABASE_URL/auth/v1/.well-known/jwks.json` (مفاتيح غير متماثلة بس: ES256/RS256/EdDSA، وHS256 مرفوض عن قصد)، مع `iss = SUPABASE_URL/auth/v1` و`aud = authenticated`، وكمان `sub` لازم UUID و`role = authenticated`. بيملا `req.user = {id,email,role,isAnonymous,exp,claims}`. لو الإعداد ناقص 500 `SERVER_MISCONFIGURED`. التحقق نفسه (`createTokenVerifier` → `verifyToken(token)`) بيستخدمه الـ WebSocket كمان.
- **`requireRole(...perms)`**: بعد `requireAuth`. نفس منطق `kitabi_perm`: صف في `kitabi_admins` و(`role='owner'` أو واحدة من `perms` المطلوبة)، يعني owner يعدّي أي حاجة، و`requireRole('owner')` لـ owner بس. الصلاحيات: `orders listings catalog community reviews users settings team audit`. بيقرا بمفتاح `SUPABASE_SERVICE_ROLE_KEY` ويملا `req.admin = {role,perms}`. الكاش `ADMIN_CACHE_TTL_MS` (افتراضي 30 ثانية)، يعني سحب صلاحية أدمن ممكن يتأخّر بالمدة دي.
- **`requireNotBanned`**: بديل `kitabi_assert_ok` (لأن `auth.uid()` بيبقى null في RPC لما الـ API بيكلّم Supabase بـ service_role). حطّه بعد `requireAuth` على أي مسار كتابة. محظور → 403 `BANNED`.
- **Rate limit** (`express-rate-limit`، المفتاح IP، العدّاد في الذاكرة فنسخة واحدة بس): عام `RATE_LIMIT_MAX` (300) وكتابة `RATE_LIMIT_WRITE_MAX` (60، على POST/PUT/PATCH/DELETE) في نافذة `RATE_LIMIT_WINDOW_MS` (15 دقيقة)، وفوقهم رفع الصور `RATE_LIMIT_UPLOAD_MAX` (20 في الساعة لكل مستخدم). الرد 429 `RATE_LIMITED` + `Retry-After`.
- **CORS**: قائمة بيضاء من `CORS_ORIGINS`، methods GET/POST/PUT/PATCH/DELETE، headers `Authorization` و`Content-Type`، من غير credentials. **helmet**: CSP `default-src 'none'; frame-ancestors 'none'` وباقي الافتراضي.
- أكواد أخطاء الأمان: `MISSING_TOKEN` `INVALID_TOKEN` `TOKEN_EXPIRED` 401 · `FORBIDDEN` `BANNED` 403 · `RATE_LIMITED` 429 · `SERVER_MISCONFIGURED` 500 · `AUTH_UNAVAILABLE` `UPSTREAM_UNAVAILABLE` 503 (بيقفل لو Supabase مش متاح).
- مثال: `router.patch('/admin/orders/:id', requireAuth, requireRole('orders'), handler)` و`router.post('/orders', requireAuth, requireNotBanned, handler)`.

صيغة الخطأ الموحّدة: `{ "error": { "code": "...", "message": "..." } }` (ويضاف `stack` في التطوير بس). الأكواد الحالية: `ROUTE_NOT_FOUND` 404، `INVALID_JSON` 400، `PAYLOAD_TOO_LARGE` 413، `INTERNAL_ERROR` 500. المساعدات في `AppError`: BAD_REQUEST 400، UNAUTHORIZED 401، FORBIDDEN 403، NOT_FOUND 404، CONFLICT 409.
الإعدادات: JSON حتى 100kb، helmet، CORS بقائمة بيضاء من `CORS_ORIGINS` (فاضية = بدون CORS)، `trust proxy` = 1.

## 7) متغيرات البيئة
**Render (server/)**: `NODE_ENV` (development|production|test، الافتراضي development) · `PORT` (Render بيحطه؛ محليًا 3000) · `CORS_ORIGINS` (أصول مفصولة بفاصلة، مثال رابط `*.pages.dev` والدومين المخصص) · `NODE_VERSION=20`
· `SUPABASE_URL` (مثال `https://xxxx.supabase.co` من غير مسار) · `SUPABASE_SERVICE_ROLE_KEY` (**سر**، يتحط في لوحة Render بس، مش في الكود ولا Git) · `CLOUDINARY_CLOUD_NAME` · `CLOUDINARY_API_KEY` · `CLOUDINARY_API_SECRET` (**سر**) (التلاتة مع بعض أو ولا واحد؛ من غيرهم الرفع و`POST /listings` بيرجعوا 500) · اختياري: `CLOUDINARY_FOLDER` (الافتراضي `kitabi/listings`) · `CLOUDINARY_THUMB_TRANSFORM` (الافتراضي `c_fill,w_300,h_400,q_auto,f_auto`، فاضي = المصغّرة هي الصورة الأصلية) · الإيميلات: `RESEND_API_KEY` (**سر**) + `MAIL_FROM` (مثال `كتابي <noreply@yourdomain.com>`) مع بعض أو ولا واحد · اختياري `MAIL_REPLY_TO` `SITE_URL` (أصل الواجهة، بيظهر كزر في الإيميل) · التقرير: `ADMIN_REPORT_EMAILS` (حد أقصى 10، مفصولة بفاصلة) `REPORT_DAY` (6) `REPORT_HOUR` (9) `REPORT_TZ` (Africa/Cairo) `REPORT_SCHEDULE_ENABLED` (true) `CRON_SECRET` (**سر**، 24 حرف+) · `RATE_LIMIT_WINDOW_MS` `RATE_LIMIT_MAX` `RATE_LIMIT_WRITE_MAX` `RATE_LIMIT_UPLOAD_MAX` `ADMIN_CACHE_TTL_MS`.

**Cloudflare Pages**
`SUPABASE_URL`, `SUPABASE_KEY` (اختياريين لـ health؛ فيه قيم افتراضية من config.js) · `LLM_URL`, `LLM_KEY` (Secret), `LLM_MODEL` (للمساعد).

## 8) مفتوح / غير منجز
- **لوحة الأدمن (المرحلة 10)**: قوائم الطلبات والإعلانات بتقرا صفحة صفحة من `GET /orders?scope=all` و`GET /listings?scope=all` (الحد 100 للطلبات و50 للإعلانات في الصفحة) بدل تحميل `kitabi_admin_data` كلها. من غير `API_URL` (RPC أو وضع التجربة) نفس الفلاتر والصفحات بتتحسب في `api.js` على `kitabi_admin_data`، وده **لسه بيقصّ عند 500 طلب و500 عرض** (حد الدالة في SQL). رسمة الطلبات حسب الحالة من `kitabi_admin_stats().orders_by_status`، ورسمة المبيعات من `GET /listings/stats?include=sales`. **المبيعات حسب الفئة بتشمل عروض سوق القرّاء بس** (`kind=market`)؛ طلبات `kind=request` مفيهاش فئة فمش في الرسمة، فمجموعها أقل من "إجمالي المبيعات" في الـ KPI. بحث الأدمن في الطلبات (API) بقى على الاسم/التليفون/الواتساب/المحافظة/العنوان/الرقم؛ البحث في عناوين الكتب جوه `items` اتشال (مش ممكن بـ PostgREST على jsonb من غير RPC). الاختبارات الجديدة (`server/test/admin-filters.test.js`) اتكتبت لكن **متشغّلتش** (مفيش `node_modules` في بيئة الكتابة)؛ شغّل `cd server && npm test` أول حاجة. الواجهة لسه Vanilla JS، ومفيش تطبيق React/Vite (الـ endpoints framework-agnostic فأي واجهة تانية تستخدمها زي ما هي).
- **CI لسه متجرّبش على GitHub فعليًا**: الاختبارات الثلاثة اشتغلت محليًا (99 + 10 + 6 + 4) وملف الـ workflow اتفحص كـ YAML بس. أول push ممكن يكشف مشكلة في بيئة Actions (إصدار Playwright/المتصفح مثلًا). الـ E2E ثابت على Playwright 1.63.0 (مضبوط في `tests/package.json`).
- الـ E2E 4 اختبارات بوضع التجربة المحلي: مفيش تغطية لتدفق حقيقي ضد Supabase/الـ API (طلب، رفع صورة، إشعار فوري). تغطية `api.js` الحقيقية في `server/test/frontend-api.test.js` (node:test) مش في المتصفح.
- مفيش coverage report ولا lint ولا اختبارات لباقي ملفات الواجهة (`shop.js`، `admin.js`، `realtime.js` بيتغطّى جزئيًا من `server/test/client.test.js`).
- مجلد `tests/` و`server/` بيتنشروا مع الموقع على Cloudflare Pages لأنهم جوه نفس الجذر (ملفات اختبار وكود سيرفر بدون أسرار، لكن مش لازم تبقى عامة). لو عايز تمنع ده خلّي `Build output directory` فولدر منفصل أو انقل الموقع لـ `web/`.
- فلوس البائع (استلام ثمن الكتاب) مش معمولة.
- **الـ migrations**: `0001`..`0004` هي نفس ملفات setup/v3/v4/v5 القديمة (اتجرّبوا قبل كده بالترتيب على Postgres 16 محلي مع stubs لـ `auth.uid()` والأدوار، مش على Supabase نفسه). **`0005` و`seed.sql` متكتبوش واتراجعوا بالقراءة بس، ومتشغّلوش على Postgres حقيقي** (مفيش Postgres في بيئة الكتابة). أول `supabase db reset` محليًا هو الاختبار الفعلي؛ لو طلع خطأ ابعت نصه. شغّل `0003` على مشروعك قبل نشر نسخة الـ API دي، وإلا `POST /listings` هيفشل (500 `DB_ERROR`) لأن الأعمدة مش موجودة. مفيش CI لتطبيق الـ migrations (مفيش job بيعمل `supabase db reset`).
- **بعد 0005**: (1) `kitabi_delete_my_data()` لسه بتمسح المحتوى بس، ومسح حساب `auth.users` بيمسح كل ده بـ CASCADE، لكن **الطلبات وعروض البيع بتفضل** (`user_id`/`seller_uid` بيبقوا NULL) ومعاهم الاسم والتليفون والعنوان. لو عايز حذف شخصي كامل لازم تعمل مسح/تعمية لحقول الطلبات (قرار قانوني/محاسبي مش متاخد). (2) عرض ليه طلب (`kitabi_order_items`) مينفعش يتمسح (RESTRICT)، ولسه مفيش endpoint/دالة لمسح عروض أصلًا. (3) مسح طلب بيصفّر `order_id` بس مبيرجّع العرض من `reserved` (مفيش مسح طلبات في الكود حاليًا؛ الإلغاء هو اللي بيرجّعه). (4) الـ trigger بيسجّل الربط وقت ما `order_id` يتحط، لكن لو الـ API عمل rollback يدوي بعد كده، الصف في `kitabi_order_items` بيفضل. (5) الواجهة والـ API لسه ما بيقروش من `kitabi_order_items`؛ لو اتعمل ليه endpoint، السعر فيه لقطة وقت الطلب مش السعر الحالي للعرض.
- **seed.sql**: حسابات وهمية بكلمة سر واحدة (`Kitabi@123`) لتطوير محلي فقط، وبيكتب مباشرة في `auth.users`/`auth.identities` (شكل الأعمدة مبني على إصدارات GoTrue الحديثة اللي فيها `provider_id`). صور العروض روابط Cloudinary شكلية (cloud `kitabi-demo`) مش هتتحمّل. `SEED001..004` في `kitabi_store` للطلبات التجريبية بس. الـ seed بيعتمد على trigger `0005` عشان يملا `kitabi_order_items`.
- `ADMIN_WHATSAPP` و`CHAT_ENDPOINT` فاضيين.
- الخصوصية والشروط بالعربي بس.
- `server/`: endpoints الطلبات والعروض جاهزة. لسه مفيش endpoints للمجتمع/المراجعات/المتجر/المستخدمين. `package-lock.json` موجود (بدّل `buildCommand` لـ `npm ci`).
- **مفيش transaction** في الـ API: الـ RPCs في SQL (`place_order` وغيره) بتعتمد على `auth.uid()` فمينفعش تتندّه بـ service_role، فالمنطق اتعاد في الـ API بخطوات منفصلة. الحجز بـ UPDATE شرطي (`status='approved'`) فمفيش بيع مزدوج، وفيه rollback يدوي لو فشلت خطوة. بس لو السيرفر وقع بين خطوتين ممكن يفضل عرض `reserved` من غير طلب، أو طلب اتغيّرت حالته من غير ما عروضه تتزامن (`PARTIAL_UPDATE`). الحل الأقوى: دوال SQL مخصصة للـ API بتاخد `p_uid` وتتنفّذ بـ `service_role` بس.
- الواجهة (`shop.js` وصفحة البيع) لسه بتبعت base64 لـ `kitabi_submit_listing` مباشرة على Supabase ومتغيّرتش. عشان تستخدم الرفع الجديد لازم تتغيّر: ترفع كل صورة على `POST /uploads/image` وبعدين تبعت الروابط لـ `POST /listings`، وتعرض `thumb_url`/`photo_url` (مع fallback لـ `thumb` للعروض القديمة).
- الـ CSP: `connect-src` اتحدّث في `_headers` و`index.html` لدومين `kitabi-api.onrender.com` (https + wss). لو دومين الـ API عندك غيره لازم تبدّله في الملفين، وإلا المتصفح هيمنع الطلبات والـ WebSocket. `img-src` فيها `https:` فصور Cloudinary بتتعرض.
- صور اترفعت ومحدش استخدمها (المستخدم رفع وسابها) بتفضل في Cloudinary في `<folder>/<uid>/`. مفيش تنضيف تلقائي. والعروض القديمة (base64) ما اتنقلتش لـ Cloudinary.
- المصغّرة معتمدة على تحويلات الصور على الطاير في Cloudinary (الافتراضي مفعّل). لو فعّلت "Strict transformations" هتبوظ الروابط المصغّرة: ساعتها سيب `CLOUDINARY_THUMB_TRANSFORM` فاضي أو اعمل named transformation مسموح.
- **قائمة الإعلانات للزائر**: `GET /listings` محتاج تسجيل دخول (`requireAuth`)، فالزائر بيقرا العروض من Supabase مباشرة بأعمدة `thumb_url/photo_url` (محتاج `supabase_v4_uploads.sql`). لو عايز السوق كله على الـ API لازم route عام بتوكن اختياري.
- لو `API_URL` متحدد والسيرفر وقع، إنشاء الطلب والإعلان بيفشل (`network`) من غير رجوع تلقائي لـ RPC، عن قصد عشان نتجنّب إنشاء مزدوج. ترجمة رسائل `FILE_TOO_LARGE` وأخواتها حاليًا بتظهر كـ"صورة غلط"، ومفيش نص مخصص لحجم 2MB.
- **WebSocket لنسخة واحدة بس**: الغرف والاتصالات في ذاكرة العملية. لو Render اشتغل بأكتر من نسخة، الإشعار هيوصل بس لو المستخدم متصل بنفس النسخة اللي اتنفّذ عليها الـ PATCH. الحل: Redis pub/sub بين النسخ. الـ rate limit كمان في الذاكرة (نفس الملاحظة). على الخطة المجانية Render بينيّم الخدمة بعد خمول، فكل الاتصالات بتتقطع وترجع بإعادة الاتصال التلقائي.
- **الإيميلات في الذاكرة**: لو العملية وقفت (نشر جديد أو كراش أو نوم Render) أي إيميل لسه في الطابور أو منتظر retry بيضيع (الـ SIGTERM بيستنى اللي بيتبعت دلوقتي بحد 5 ثواني بس). مفيش جدول outbox يحفظها، ولو احتجت ضمان تسليم لازم جدول `kitabi_outbox` + worker. الـ retry 3 مرات في حدود ~10 ثواني، يعني عطل Resend الأطول من كده بيضيّع الإيميل (بيتسجّل في اللوج بس).
- **إيميل تأكيد الطلب مرتبط بإيميل الـ JWT**: لو المستخدم غيّر إيميله في Supabase والتوكن لسه قديم، بيروح للإيميل القديم. وعمود إيميل مش موجود في `kitabi_orders`، فالإيميل مبيتبعتش تاني لطلب قديم.
- المجدول الداخلي مش مضمون على Render المجاني (النوم) ومش بيتنسّق بين أكتر من نسخة؛ استخدم `POST /jobs/weekly-report` من cron خارجي. مفيش إيميل لتغيير حالة الطلب (الإشعارات الفورية بس)، ولا إيميل للبائع.
- حدود Resend (الخطة المجانية: 100 إيميل/يوم و3000/شهر تقريبًا وقت الكتابة، راجع حسابك): عدد الطلبات اليومي أكتر من الحد = الباقي بيفشل 429 ويتعاد 3 مرات ثم يضيع.
- لم تُختبر عملية الإرسال على Resend الحقيقي (الاختبارات بـ Resend وهمي). جرّب مرة بعد ما تضبط الدومين: `POST /jobs/weekly-report?force=true`.
- الإشعارات حاليًا لتغيير حالة الطلب بس (الـ `kind` قابل للتوسيع: `createNotifier().create(userId, {kind,title,body,data})`). مفيش إشعار لصاحب العرض لما حالة عرضه تتغيّر ولا لما حد يحجزه. مفيش حذف تلقائي للإشعارات القديمة (جدول بيكبر)، ومفيش تفضيلات إشعارات.
- الـ `title`/`body` بيتخزّنوا بالعربي. الواجهة لو عايزة en/fr تترجم من `kind` + `data` (مثلًا `data.status`) بدل النص الجاهز.
- لو مستخدم اتحظر أو اتغيّرت صلاحياته الاتصال المفتوح بيفضل شغّال لحد انتهاء التوكن (≤ ساعة). `hub.disconnectUser(uid)` موجودة للقفل الفوري لكن مش موصولة بـ `kitabi_admin_ban` (اللي بيتنفّذ من الواجهة على Supabase مباشرة). الاتصال بيستقبل إشعارات صاحبه هو بس، فمفيش تسريب.
- التوكن في `?token=` بيظهر في لوجات الـ proxy/CDN؛ الواجهة بتستخدم أول رسالة `auth` عشان كده.
- مفيش endpoint لقراءة `photo`/`photo2` (base64 القديم؛ مش بيرجعوا في القوائم عشان تقيلين)، ولا تعديل عرض ولا `admin_note`.
- لو مشروع Supabase لسه على مفتاح JWT القديم (HS256 بسر مشترك)، `requireAuth` هيرفض كل التوكنز. اتأكد بفتح `SUPABASE_URL/auth/v1/.well-known/jwks.json`: لو فيه `keys` يبقى تمام، ولو `{"keys":[]}` لازم تعمل Migrate لمفاتيح التوقيع (JWT Signing Keys) من لوحة Supabase.
- الـ rate limit في الذاكرة: لو Render اشتغل بأكتر من نسخة لازم store مشترك (Redis).
- Cloudflare Pages بيرفع جذر الريبو كله: لازم Build command = `rm -rf server supabase render.yaml CONTRACT.md` عشان كود السيرفر ما يتنشرش كملفات ثابتة.
