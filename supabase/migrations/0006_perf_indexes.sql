-- Migration 0006: فهارس أداء إضافية لاستعلامات الـ API (server/src/controllers/listings.js).
-- آمن تشغّله أكتر من مرة (create index if not exists). مفيش تغيير في الجداول ولا البيانات ولا الصلاحيات.
--
-- ملحوظة مهمة: الفهرسين دول اتحدّدوا من قراءة الاستعلامات في الكود وخطط 0001..0005، ومش من قياس EXPLAIN ANALYZE
-- (البيئة اللي اتكتب فيها مكانش فيها Postgres). قبل الاعتماد عليهم شغّل supabase/test/perf/run_perf.sh
-- وقارن before/after، ولو مفيش فرق احذفهم:
--     drop index if exists kitabi_listings_sold_cover_idx;
--     drop index if exists kitabi_listings_approved_cat_idx;
-- الفهارس هنا بدون CONCURRENTLY لأن migrations بتتنفّذ داخل transaction. على جدول كبير في الإنتاج
-- ممكن تعملهم يدويًا بـ CREATE INDEX CONCURRENTLY بنفس التعريف قبل ما تطبّق الـ migration (الـ IF NOT EXISTS هيتخطّاهم).

-- 1) تجميع مبيعات الأدمن: GET /listings/stats?include=sales
--    الاستعلام: select category, price from kitabi_listings where status='sold' order by id asc  (دفعات 1000، offset لحد 19000).
--    الفهرس الحالي (status, id desc) بيدّي الترتيب بس، فكل صف محتاج زيارة الـ heap عشان category/price.
--    الفهرس الجزئي ده فيه الأعمدة الثلاثة (id للترتيب + category, price مضمّنين) فبيتيح index-only scan على عروض sold بس.
--    index-only scan بيحتاج visibility map محدّثة (autovacuum/VACUUM).
create index if not exists kitabi_listings_sold_cover_idx
  on kitabi_listings (id) include (category, price)
  where status = 'sold';

-- 2) السوق العام بفلتر الفئة: GET /listings?category=..   (scope=public دايمًا status='approved')
--    الفهرس الحالي (status, id desc) مفيهوش category، فالفئة بتتفلتر بعد قراءة الصف.
--    الفهرس الجزئي ده بيخلّي where status='approved' and category=? order by id desc يمشي على الفهرس مباشرة.
create index if not exists kitabi_listings_approved_cat_idx
  on kitabi_listings (category, id desc)
  where status = 'approved';

-- اتفحصوا واتسابوا من غير فهرس (مفيش قياس يبرّرهم دلوقتي، وكل فهرس بيزوّد تكلفة الكتابة):
--  * بحث q بـ ILIKE '%..%' على title/author/name/phone/address: btree ما بينفعش. الحل لو احتجته هو pg_trgm + GIN،
--    بس ده extension وبيغيّر بيئة التشغيل (shim الاختبار مفيهوش غير pgcrypto)، فمتحطّش من غير قرار منك.
--  * kitabi_orders على gov أو total أو (status, created_at): الفهارس الموجودة (status,id desc) و(created_at desc) و(user_id,id desc) مغطيّة الأنماط الأساسية.
--  * kitabi_listings على price/cond: مفيش دليل إن الترتيب بالسعر بيحتاج فهرس على صفوف approved وحدها.
