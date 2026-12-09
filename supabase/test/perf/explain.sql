-- supabase/test/perf/explain.sql: EXPLAIN (ANALYZE, BUFFERS) للأنماط الحقيقية في server/src/controllers.
-- كل استعلام مترجم يدويًا من طلب PostgREST (supabase-js) لـ SQL مكافئ. مش بيتشغّل عبر PostgREST نفسه.
-- التشغيل: psql "$DATABASE_URL" -X -f explain.sql   (لازم seed_big.sql + vacuum analyze قبله)
-- ملحوظة: EXPLAIN ANALYZE بينفّذ الاستعلام فعلًا، وكلها SELECT فمفيش تعديل بيانات.
\set ON_ERROR_STOP on
\pset pager off
\timing off

\echo
\echo '######## Q1: الطلبات (controllers/orders.js list) ########'

\echo '--- Q1a أدمن scope=all: status + gov + فترة تاريخ، الأحدث أول (صفحة 1، limit 20) ---'
explain (analyze, buffers)
select * from kitabi_orders
 where status = 'delivered' and gov = 'القاهرة'
   and created_at >= now() - interval '90 days' and created_at < now() - interval '30 days'
 order by id desc limit 20 offset 0;

\echo '--- Q1b نفس الفلاتر: count=exact (PostgREST بيعمل count مستقل) ---'
explain (analyze, buffers)
select count(*) from kitabi_orders
 where status = 'delivered' and gov = 'القاهرة'
   and created_at >= now() - interval '90 days' and created_at < now() - interval '30 days';

\echo '--- Q1c حالة نادرة: status = new، الأحدث أول ---'
explain (analyze, buffers)
select * from kitabi_orders where status = 'new' order by id desc limit 20 offset 0;

\echo '--- Q1d طلبات مستخدم (scope=mine) ---'
explain (analyze, buffers)
select id, created_at, updated_at, status, kind, gov, address, subtotal, ship_fee, total, items
  from kitabi_orders
 where user_id = 'b2000000-0000-4000-8000-000000000005'
 order by id desc limit 20 offset 0;

\echo '--- Q1e نطاق total + ترتيب total_desc (مفيش فهرس على total) ---'
explain (analyze, buffers)
select * from kitabi_orders
 where total >= 100 and total <= 400
 order by total desc, id desc limit 20 offset 0;

\echo
\echo '######## Q2: العروض (controllers/listings.js list) ########'
-- الأعمدة = PUBLIC_COLS في الـ controller.

\echo '--- Q2a عام: approved + category + cond + مدى سعر، الأحدث أول ---'
explain (analyze, buffers)
select id, title, author, category, cond, price, descr, thumb, thumb_url, photo_url, photo2_url, status
  from kitabi_listings
 where status = 'approved' and category = 'nov' and cond = 'used' and price >= 50 and price <= 200
 order by id desc limit 20 offset 0;

\echo '--- Q2b نفس الفلاتر: count=exact ---'
explain (analyze, buffers)
select count(*) from kitabi_listings
 where status = 'approved' and category = 'nov' and cond = 'used' and price >= 50 and price <= 200;

\echo '--- Q2c عام: approved + category، ترتيب price_asc ---'
explain (analyze, buffers)
select id, title, author, category, cond, price, descr, thumb, thumb_url, photo_url, photo2_url, status
  from kitabi_listings
 where status = 'approved' and category = 'nov'
 order by price asc, id desc limit 20 offset 0;

\echo '--- Q2d عام من غير فلاتر (الصفحة الرئيسية للسوق) ---'
explain (analyze, buffers)
select id, title, author, category, cond, price, descr, thumb, thumb_url, photo_url, photo2_url, status
  from kitabi_listings
 where status = 'approved'
 order by id desc limit 20 offset 0;

\echo '--- Q2e بحث نصي (q): title/author ILIKE %..% مع approved ---'
explain (analyze, buffers)
select id, title, author, category, cond, price, descr, thumb, thumb_url, photo_url, photo2_url, status
  from kitabi_listings
 where status = 'approved' and (title ilike '%رقم 12%' or author ilike '%رقم 12%')
 order by id desc limit 20 offset 0;

\echo '--- Q2f عروضي (scope=mine) ---'
explain (analyze, buffers)
select id, title, author, category, cond, price, descr, thumb, thumb_url, photo_url, photo2_url, status,
       created_at, seller_name, seller_phone, seller_gov, seller_address
  from kitabi_listings
 where seller_uid = 'b2000000-0000-4000-8000-000000000007'
 order by id desc limit 20 offset 0;

\echo
\echo '######## Q3: stats لوحة الأدمن ########'

\echo '--- Q3a GET /listings/stats: عدّاد لكل حالة (5 استعلامات head+count) ---'
select format('explain (analyze, buffers) select count(*) from kitabi_listings where status = %L', s)
  from unnest(array['pending','approved','reserved','sold','rejected']) s \gexec

\echo '--- Q3b GET /listings/stats?include=sales: دفعة المبيعات الأولى (offset 0) ---'
explain (analyze, buffers)
select category, price from kitabi_listings where status = 'sold' order by id asc limit 1000 offset 0;

\echo '--- Q3c نفس الاستعلام بدفعة عميقة (offset 10000؛ الكود بيوصل لـ 19000 كحد أقصى) ---'
explain (analyze, buffers)
select category, price from kitabi_listings where status = 'sold' order by id asc limit 1000 offset 10000;

\echo '--- Q3d kitabi_admin_stats() RPC: كل جزء لوحده (نص الدالة في 0002) ---'
\echo '    orders_by_status'
explain (analyze, buffers)
select status, count(*)::int as c from kitabi_orders group by status;
\echo '    revenue'
explain (analyze, buffers)
select coalesce(sum(subtotal), 0) from kitabi_orders where status = 'delivered';
\echo '    revenue_30'
explain (analyze, buffers)
select coalesce(sum(subtotal), 0) from kitabi_orders where status = 'delivered' and updated_at > now() - interval '30 days';
\echo '    daily (آخر 14 يوم)'
explain (analyze, buffers)
select created_at::date as dd, count(*)::int as c from kitabi_orders where created_at > current_date - 14 group by 1;
\echo '    listings_pending / listings_approved'
explain (analyze, buffers) select count(*) from kitabi_listings where status = 'pending';
explain (analyze, buffers) select count(*) from kitabi_listings where status = 'approved';
\echo '    posts / comments / reviews / reports_open'
explain (analyze, buffers) select count(*) from kitabi_posts where status = 'ok';
explain (analyze, buffers) select count(*) from kitabi_comments where status = 'ok';
explain (analyze, buffers) select count(*) from kitabi_reviews;
explain (analyze, buffers) select count(*) from kitabi_reports where status = 'open';
\echo '    (users / users_7 بتقرا auth.users: ملك Supabase، خارج النطاق)'

\echo '--- Q3e الدالة كاملة بدور الأدمن (owner من seed.sql) — لازم seed.sql يكون متطبّق ---'
begin;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001"}', true);
explain (analyze, buffers) select kitabi_admin_stats();
rollback;
