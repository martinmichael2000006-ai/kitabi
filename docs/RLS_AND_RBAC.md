# RLS و RBAC في كتابي

> مصدر المعلومات: قراءة `supabase/migrations/0001..0005` و`server/src/` (شات A). **ما اتجرّبش على Postgres حقيقي** (مفيش Postgres في بيئة الكتابة)، وكل اللي هنا من قراءة الكود. الحاجات اللي محتاجة تحقق عندك معلّمة بـ ⚠️.
> migration `0007` بتقفل ثغرة المحظور (تحت). `0006` بتاعة شات تاني.

## 1) المطابقة مع شرط الـ 3 roles

| الشرط | في الكود | التحقق |
|---|---|---|
| **Super Admin** | صف في `kitabi_admins` بـ `role='owner'`. بيعدّي أي `kitabi_perm()` / `requireRole()`، وهو الوحيد اللي ينفع يكون عنده صلاحية `team` (إدارة الفريق). | `kitabi_perm` في 0002 · `hasPerm` في `adminAccess.js` |
| **Staff** | صف في `kitabi_admins` بـ role من `admin` / `moderator` / `orders` / `catalog` ومعاه `perms` محدّدة. بيشتغل في المناطق اللي في perms بس. | قيد `kitabi_admins_role_chk` (5 أدوار) |
| **Standard** | أي مستخدم مسجّل مالوش صف في `kitabi_admins`. | — |
| **banned** | مش دور: حالة في `kitabi_bans` (`until` فاضي = دايم، أو لسه ما عدّاش). بتتفحص بـ `kitabi_assert_ok()` في دوال الكتابة، وبـ `requireNotBanned` في الـ API، وبقفل WebSocket (4423). | 0002 · `requireNotBanned.js` · `ws/hub.js` |

الصلاحيات (`perms`): `orders listings catalog community reviews users settings audit` + `team`. الـ `admin` الافتراضي بياخد كل دول **ما عدا `team`**. `kitabi_admin_team_set` بترفض أي perm برا القايمة، فمفيش Staff ينفع يترقّى لـ `team` لوحده. في كل تعديل بيتأكد إن فيه owner واحد على الأقل (وإلا exception وrollback).

الـ API و SQL بنفس المنطق: owner يعدّي، غيره لازم واحدة من المطلوب في `perms`. الفرق: الـ API بيقرا بـ `service_role` ومعاه **كاش 30 ثانية** (`ADMIN_CACHE_TTL_MS`)، فسحب صلاحية أو حظر ممكن يتأخّر لحد 30 ثانية على الـ API، ومفيش تأخير في دوال SQL.

## 2) جدول لكل جدول (18 جدول، كلهم RLS مفعّل)

القاعدة العامة: الجداول عليها `revoke all from anon, authenticated`، وبعدين grants ضيقة. **الـ API (`server/`) بيكلّم Supabase بـ `service_role` اللي بيتخطّى RLS**، فحماية الـ API كلها في الكود (requireAuth/requireRole/فلترة user_id)، مش في RLS. ودوال SQL كلها `security definer` فبتتخطّى RLS كمان وبتتحقق من نفسها.

| الجدول | قراءة بـ RLS (anon/authenticated) | كتابة بـ RLS | عن طريق RPC (من المتصفح) | عن طريق الـ API (service_role) |
|---|---|---|---|---|
| `kitabi_shipping` | الكل (`ship_read`) | ممنوع | تعديل: `admin_shipping_set` (settings) | قراءة فقط (التحقق من المحافظة والرسوم) |
| `kitabi_listings` | صفوف `approved` بس، وأعمدة عامة بس (من غير بيانات البائع / `order_id`) | ممنوع | نشر: `submit_listing` (دخول + مش محظور بعد 0007) · أدمن: `admin_data/photos/listing_update/listing_edit` (listings) | `GET` (public / mine / all بصلاحية listings) · `POST` (دخول + مش محظور) · `PATCH :id/status` و`/stats` (listings) |
| `kitabi_orders` | ممنوع (مفيش policy ولا grant) | ممنوع | `place_order` · `request_book` · `my_orders` (طلباتي) · أدمن: `admin_data/order_update/order_note` (orders) | `GET` (طلباتي، أو `scope=all` بصلاحية orders) · `GET :id` (صاحبه أو orders، غير كده 404) · `POST` (مش محظور) · `PATCH :id/status` (orders) |
| `kitabi_admins` | ممنوع | ممنوع | `kitabi_me` (دوري أنا بس) · `admin_team` / `team_set` / `team_remove` (team = owner بس) | قراءة بس (`adminAccess.getAdmin`) |
| `kitabi_reviews` | الكل (`rev_read`، كل الأعمدة) | ممنوع | `add_review` (مش محظور بعد 0007) · `delete_review` (صاحبه أو reviews) · `admin_reviews` | — |
| `kitabi_userdata` | صفوفي بس (`ud_own`) | صفوفي بس + `pg_column_size(v) < 300000` + حد 400 صف (trigger عند الإدخال) | — | — |
| `kitabi_bans` | ممنوع | ممنوع | `admin_ban` / `admin_unban` (users؛ مينفعش تحظر أدمن) · `kitabi_me` بترجّع `banned` لنفسي | قراءة بس (`isBanned` / `bannedAmong`) |
| `kitabi_audit` | ممنوع | ممنوع | `admin_audit` (audit) · الكتابة جوه دوال الأدمن بـ `kitabi_log` | إدخال (`logAudit`) |
| `kitabi_settings` | الكل (`set_read`) | ممنوع | `admin_setting_set` (settings) | — |
| `kitabi_profiles` | `is_public` أو صفي، أعمدة محددة | ممنوع | `profile_save` (مش محظور) · `profile_get` · `avatars` | — |
| `kitabi_shelf` | صفي، أو صاحبها بروفايل عام | ممنوع | `shelf_set` (مش محظور) · `my_shelves` | — |
| `kitabi_posts` / `kitabi_comments` / `kitabi_likes` | ممنوع | ممنوع | `post_create/edit/delete` · `comment_add/delete` · `like_toggle` · `feed` · `comments_list` · إشراف: `admin_moderation/post_set/comment_set` (community) | — |
| `kitabi_reports` | ممنوع | ممنوع | `report` (مش محظور) · `admin_report_done` (community) | — |
| `kitabi_store` | الكل (أعمدة محددة) | ممنوع | `admin_store_set/bulk/add/edit/delete` (catalog) | قراءة بس (سعر/مخزون وقت طلب كتاب) |
| `kitabi_notifications` | ممنوع | ممنوع | — | قراءة + تعليم مقروء (صاحبها بس: `.eq('user_id')`) + إدخال من الـ notifier |
| `kitabi_order_items` | ممنوع | ممنوع | بيتملا بـ trigger (`kitabi_sync_order_items`) | — |

ملاحظات:
- `kitabi_settings` مقروء للزوار: **متحطّش فيه أسرار** أبدًا.
- `kitabi_avatars` و`profile_get` بيرجّعوا اسم وصورة حتى لبروفايل خاص (قرار تصميمي ظاهر في الكود).
- الحظر بيمنع الكتابة بس. القراءة وحذف المحتوى الخاص (`post_delete`, `comment_delete`, `delete_review`) والكتابة المباشرة في `kitabi_userdata` مش بتفحص الحظر.

## 3) ثغرات ومخاطر

| # | الوصف | الحالة |
|---|---|---|
| 1 | **`submit_listing` و`place_order` و`add_review` (0001) مكانوش بيفحصوا الحظر**: محظور يقدر يكتب لو نادى RPC من Supabase بتوكنه (الـ API كان بيمنعه، بس الـ API ممكن يتخطّاه المهاجم). | **اتصلّحت في `0007`** (سطر واحد في كل دالة). الاختبار: `supabase/test/0007_ban_enforcement.test.sql`. **ما اتشغّلش**. |
| 2 | الـ WebSocket فضل مفتوح للمحظور لحد انتهاء التوكن. | اتصلّحت في `ws/hub.js` (كود 4423 + فحص كل 30 ثانية). اختبار الـ hub شغّال (17/17). |
| 3 | `kitabi_admins.role` الافتراضي `'owner'`: أي `insert into kitabi_admins (user_id)` من غير role بيعمل Super Admin (وأدلة التشغيل بتعتمد على كده لأول أدمن). | ما اتغيّرتش (هتكسر الإعداد). الأحسن تكتب `role` صراحة وتتفادى insert من غيره. |
| 4 | `kitabi_admin_stats` بتفحص `kitabi_is_admin()` بس، فأي Staff (حتى `catalog`) يشوف الإيرادات وعدد المستخدمين. | ما اتغيّرتش (ممكن يكسر لوحة الأدمن لبعض الأدوار؛ لازم قرار منتج). |
| 5 | ⚠️ `revoke … from public` لوحده مش بيشيل `EXECUTE` من `anon` لو إعدادات Supabase الافتراضية بتمنحه صراحة. الدوال بتتحقق من نفسها (`login` / `forbidden`) فالأثر محدود. | ما اتحققتش. افحص: `select proname, proacl from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname like 'kitabi\_%';` ولو `anon=X` ظاهر على دوال "للمسجّلين" اعمل `revoke execute … from anon` (بعد ما تتأكد إن الواجهة مبتناديهاش كزائر). |
| 6 | ⚠️ لو **Anonymous sign-ins** مفعّلة في Supabase، أي زائر ياخد توكن `authenticated` (`is_anonymous=true`) والـ API بيقبله. | ما اتحققتش (إعداد لوحة). اقفلها لو مش مستخدمة. |
| 7 | الحظر بيبان على الـ API بتأخير لحد 30 ثانية (كاش)، وعلى الـ WebSocket لحد `banCheckMs` (30 ثانية). | موثّق. |
| 8 | `kitabi_admin_ban` على `p_user` مش موجود في `auth.users` بيرمي خطأ FK خام بعد 0005 بدل رسالة نظيفة. | بسيط، ما اتغيّرش. |

## 4) تسجيل الدخول والباسورد (Supabase Auth)

- **تشفير الباسورد**: بيتم في Supabase Auth مش في كودنا (حسب توثيق Supabase، الباسورد بيتخزّن مجزّأ في `auth.users.encrypted_password`؛ **نوع الـ hash بالظبط ما تحققتش منه**). في `server/src` مفيش أي كود بيتعامل مع باسورد (فحصت بـ grep)، والواجهة بتبعته مباشرة لـ `/auth/v1/token?grant_type=password` (`auth.js` سطر 89).
- **Refresh rotation**: التجديد بيتم عند Supabase (`grant_type=refresh_token`، `auth.js` سطر 33، والواجهة بتحفظ refresh_token الجديد اللي بيرجع). حسب توثيق Supabase، التدوير وفترة إعادة الاستخدام (reuse interval) وعمر الـ JWT **إعدادات في لوحة Supabase** ⚠️ ما اتحققتش منها: راجع Auth → Sessions / JWT expiry (التوكن التقريبي ساعة حسب `expires_in || 3600` في الكود، مش إعداد متحقق منه).
- **اللي اتحقق منه في كودنا**: الـ API بيتحقق من الـ JWT بمفاتيح عامة (JWKS) ويرفض الخوارزميات المتماثلة (HS256)، ويفحص issuer وaudience و`role=authenticated` و`sub` UUID (`requireAuth.js`). الـ `server/src/db/supabase.js` بيقفل `autoRefreshToken` و`persistSession`.
- تسجيل الخروج أو الحظر **مش بيلغي** التوكن الجاري عند Supabase قبل انتهائه؛ لهذا فحص الحظر على الـ API والـ WebSocket والـ RPC.
