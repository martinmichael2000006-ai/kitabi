# أداء قاعدة البيانات (شات B)

> **حالة القياس: لسه ماتقاسش.** الملف ده اتكتب في بيئة مفيهاش Postgres ولا شبكة، فمفيش ولا خطة `EXPLAIN ANALYZE` ولا رقم زمن اتجمع.
> اللي اتعمل: تحليل للاستعلامات الحقيقية من الكود، وبيانات ضخمة جاهزة، وسكريبت بيجمع الخطط قبل/بعد على جهازك.
> أي كلام تحت عن "متوقع" هو قراءة للمخطط مش نتيجة تشغيل. الجداول اللي فيها `غير مقيس` بتتملا من `before.txt` / `after.txt` اللي هيطلعوا عندك.

## الملفات

| الملف | الغرض |
|---|---|
| `supabase/test/perf/seed_big.sql` | 30,000 طلب + 30,000 عرض + 5,000 بوست + 15,000 تعليق + 4,800 تقييم + 300 بلاغ + 300 مستخدم. حتمي وآمن للتكرار. مفيهوش تعديل على `seed.sql`. |
| `supabase/test/perf/explain.sql` | الاستعلامات (مترجمة من طلبات PostgREST لـ SQL) بـ `EXPLAIN (ANALYZE, BUFFERS)`. |
| `supabase/test/perf/run_perf.sh` | بيطبّق shim + 0001..0005 + seed + seed_big، `VACUUM ANALYZE`، يطلّع `before.txt`، يطبّق 0006، يطلّع `after.txt`، ويعيد 0006/seed/seed_big ويقارن عدد الصفوف. |
| `supabase/migrations/0006_perf_indexes.sql` | فهرسين جزئيين (idempotent). |

التشغيل (قاعدة Postgres عادية فاضية):

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_perf supabase/test/perf/run_perf.sh perf-out
```

التوزيع في `seed_big.sql` مصنوع بالكود عشان يشبه الواقع (طلبات قديمة غالبًا delivered/cancelled، حالات new/shipped نادرة ومحصورة في آخر 30 يوم، محافظات وفئات متحيّزة)، وهو مش مأخوذ من بيانات إنتاج. العدد الفعلي لكل حالة بيطلع في `perf-out/counts_first.txt`.

## الاستعلامات (من `server/src/controllers`)

| # | الاستعلام | مصدره | الفهرس الموجود اللي المفروض يخدمه (من القراءة) |
|---|---|---|---|
| Q1a/b | طلبات أدمن: `status` + `gov` + فترة `created_at`، `order by id desc`، + `count(*)` | `orders.js` `list` | `kitabi_orders_status_idx (status, id desc)` أو `kitabi_orders_created_idx (created_at desc)`. الـ planner هو اللي يختار. |
| Q1c | `status='new'` الأحدث أول | نفسه | `kitabi_orders_status_idx` |
| Q1d | طلبات مستخدم `user_id = ?` | نفسه (`scope=mine`) | `kitabi_orders_user_idx (user_id, id desc)` |
| Q1e | `total` بين قيمتين + `order by total desc` | نفسه | مفيش فهرس على `total` (اتسابت) |
| Q2a/b | سوق عام: `status='approved'` + `category` + `cond` + مدى `price`، `order by id desc` + `count(*)` | `listings.js` `list` | `kitabi_listings_status_idx (status, id desc)`؛ ومع 0006 `kitabi_listings_approved_cat_idx` |
| Q2c | نفسه بـ `order by price asc, id desc` | نفسه | محتاج sort على صفوف approved+category |
| Q2d | `status='approved'` من غير فلاتر | نفسه | `kitabi_listings_status_idx` |
| Q2e | بحث `title/author ILIKE '%..%'` | نفسه (`q`) | مفيش (btree ما بينفعش مع `%..%`) |
| Q2f | عروضي `seller_uid = ?` | نفسه (`scope=mine`) | `kitabi_listings_seller_idx` |
| Q3a | 5 استعلامات `count` (واحد لكل حالة) | `listings.js` `stats` | `kitabi_listings_status_idx` (index-only لو الـ visibility map محدّثة) |
| Q3b/c | `select category, price where status='sold' order by id asc` بدفعات 1000 | نفسه (`include=sales`) | `kitabi_listings_status_idx` + زيارة heap؛ ومع 0006 `kitabi_listings_sold_cover_idx` |
| Q3d/e | أجزاء `kitabi_admin_stats()` والدالة كاملة | `0002_community_admin_v3.sql` | `orders` بتتعمل فيها scan على الأغلب (group by status، sum على delivered) |

ملحوظة عن "stats لوحة الأدمن": في الكود فيه مساران. المسار اللي في الـ API (`GET /listings/stats`) هو Q3a/b/c. والدالة `kitabi_admin_stats()` (Q3d/e) هي اللي `api.js` بيندهها في وضع LIVE عن طريق Supabase RPC (سطر 388)، وفي وضع USE_API بيروح على `/listings/stats` (سطر 450). فاتقاسوا الاتنين.

## الخطة قبل وبعد

| الاستعلام | قبل 0006 (زمن التنفيذ، النوع) | بعد 0006 | ملاحظة |
|---|---|---|---|
| Q1a / Q1b / Q1c / Q1d / Q1e | غير مقيس | غير مقيس | مفيش فهارس جديدة للطلبات في 0006، فالمتوقع إن الخطة نفسها. القياس بيأكد/ينفي إن الفهارس الحالية كفاية |
| Q2a / Q2b | غير مقيس | غير مقيس | متوقع إن `kitabi_listings_approved_cat_idx` يتفضّل على `status_idx` لما فيه فلتر فئة (**ده توقع، مش نتيجة**) |
| Q2c / Q2d / Q2e / Q2f | غير مقيس | غير مقيس | Q2e متوقع seq scan (ILIKE `%..%`) |
| Q3a | غير مقيس | غير مقيس | |
| Q3b / Q3c | غير مقيس | غير مقيس | متوقع إن `kitabi_listings_sold_cover_idx` يتحوّل لـ Index Only Scan بعد `VACUUM` (**توقع**) |
| Q3d / Q3e | غير مقيس | غير مقيس | |

لما تشغّل السكريبت، انسخ من `before.txt`/`after.txt` سطر `Execution Time` ونوع الـ scan (Seq / Index / Index Only / Bitmap) لكل استعلام، وبدّل `غير مقيس` بيهم. ما تحطش رقم ماطلعش من تشغيلك.

## ليه الفهرسين دول (من غير قياس)

- `kitabi_listings_sold_cover_idx (id) include (category, price) where status='sold'`: استعلام المبيعات بيقرا `category, price` بس لصفوف `sold`. الفهرس الحالي بيدّي الترتيب لكن بيرجّع للـ heap لكل صف. ده الأوضح من الاتنين.
- `kitabi_listings_approved_cat_idx (category, id desc) where status='approved'`: السوق العام دايمًا `approved`، والفئة فلتر شائع. أضعف من الأول، وفايدته بتتوقف على اختيار الـ planner.

اتفحصوا واتسابوا: pg_trgm للبحث (extension، قرار منك)، فهارس إضافية للطلبات على `gov`/`total`، وفهرس سعر للعروض. السبب: مفيش قياس يبرّرهم وكل فهرس بيزوّد تكلفة الكتابة.

## ملاحظات من قراءة الكود (مش محتاجة قياس، بس مش في ملفاتي)

- `stats?include=sales` بيسحب الصفوف للـ Node على دفعات 1000 بـ `offset`، وبيقف عند 20,000 صف (`sales_truncated`). الدفعات العميقة بتكلّف أكتر لأن الـ offset بيمشي على كل اللي قبله. الحل الأنضف دالة SQL بـ `group by category` (أو view)، بس ده تعديل في `server/` أو migration تانية، فسبته لصاحب الـ controllers.
- `count: 'exact'` في كل قايمة بيعمل count مستقل بنفس الفلاتر على كل صفحة.

## حدود الفحص

- **Postgres عادي مش Supabase**: مفيش PostgREST ولا Supavisor/pgbouncer ولا RLS بحالة الإنتاج (الـ API بيستخدم `service_role` اللي بيتخطّى RLS، فده مش فرق كبير للـ API، لكنه فرق لو استعلمت بدور `anon`). `auth.users` هنا جدول من الـ shim مش جدول Supabase الحقيقي، فاستعلامات `users`/`users_7` في `kitabi_admin_stats()` مش ممثّلة.
- الاستعلامات متترجمة يدويًا لـ SQL مكافئ؛ SQL اللي PostgREST بيولّده فعليًا (مع `count`, `or()`, تحويل الـ JSON) ممكن يختلف شوية.
- زمن `EXPLAIN ANALYZE` بيتأثر بجهازك والـ cache والـ `shared_buffers`. أول تشغيل cold. شغّله أكتر من مرة وقارن الأنواع قبل الأزمنة.
- 30 ألف صف حجم "معقول" طلبت منه، مش حجم إنتاج مقيس. الخطط ممكن تتغيّر مع حجم أكبر أو توزيع مختلف.
- `VACUUM ANALYZE` لازم يتعمل بعد التحميل وإلا الـ Index Only Scan مش هيظهر والإحصائيات هتبقى قديمة. السكريبت بيعمله.
- التوزيع صناعي (hash حتمي)، فالتحيّز في المحافظات والفئات والحالات مفترض مش مقيس من الواقع.
