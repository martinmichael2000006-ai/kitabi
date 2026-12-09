-- اختبار migration 0007: المحظور مينفعش يعمل عرض/طلب/تقييم عن طريق RPC مباشر.
-- بيتشغّل بعد shim + كل الـ migrations + seed (supabase/test/run-migration-tests.sh). كله داخل transaction وبيتعمله ROLLBACK في الآخر،
-- فمبيسيبش بيانات. أي فشل = exception برسالة واضحة وبيوقف (ON_ERROR_STOP).
\set ON_ERROR_STOP on
begin;

-- أدوات: as_user بيحاكي توكن Supabase (auth.uid() بيقرا request.jwt.claims)، expect_err/expect_ok بيجرّبوا استعلام ويقارنوا رسالة الخطأ
create function pg_temp.as_user(u uuid) returns void language sql as
$fn$ select set_config('request.jwt.claims', json_build_object('sub', u::text, 'role', 'authenticated', 'email', 'x@example.test')::text, true) $fn$;

create function pg_temp.as_nobody() returns void language sql as
$fn$ select set_config('request.jwt.claims', '', true) $fn$;

create function pg_temp.expect_err(q text, expected text) returns void language plpgsql as
$fn$
declare got text;
begin
  begin
    execute q; got := null;
  exception when others then got := sqlerrm;
  end;
  if got is distinct from expected then
    raise exception 'FAIL: كنت متوقّع خطأ "%" وجالي "%" في: %', expected, coalesce(got, '<من غير خطأ>'), q;
  end if;
end
$fn$;

create function pg_temp.expect_ok(q text) returns void language plpgsql as
$fn$
begin
  execute q;
exception when others then
  raise exception 'FAIL: كان المفروض ينجح وجاله خطأ "%" في: %', sqlerrm, q;
end
$fn$;

-- مستخدمين: a عادي · b محظور دايم · c حظر مؤقت ساري · d حظر انتهى
insert into auth.users (id, email) values
  ('70000000-0000-4000-8000-00000000000a', 't7a@example.test'),
  ('70000000-0000-4000-8000-00000000000b', 't7b@example.test'),
  ('70000000-0000-4000-8000-00000000000c', 't7c@example.test'),
  ('70000000-0000-4000-8000-00000000000d', 't7d@example.test');
insert into kitabi_bans (user_id, reason, until) values
  ('70000000-0000-4000-8000-00000000000b', 't7', null),
  ('70000000-0000-4000-8000-00000000000c', 't7', now() + interval '1 hour'),
  ('70000000-0000-4000-8000-00000000000d', 't7', now() - interval '1 hour');

-- عروض معتمدة جاهزة للشراء: واحد لكل مستخدم هيشتري (a وd) وواحد للمحظورين (لازم يفضل متحجزش)
create temp table t7 (who text primary key, lid bigint);
with ins as (
  insert into kitabi_listings (status, title, price, seller_name, seller_phone, seller_gov, seller_address, photo)
  select 'approved', 't7 book ' || w, 100, 'Seller', '01000000000', 'القاهرة', 'شارع التحرير 12', 'data:image/png;base64,iVBORw0KGgo='
  from unnest(array['a', 'd', 'banned']) w
  returning id, title
)
insert into t7 select split_part(title, ' ', 3), id from ins;

-- ===== 1) من غير توكن: 'login' للتلاتة =====
select pg_temp.as_nobody();
select pg_temp.expect_err($q$ select kitabi_add_review('f1', 5, 'x') $q$, 'login');
select pg_temp.expect_err($q$ select kitabi_place_order('Ahmed Ali', '01000000001', '01000000001', 'القاهرة', 'شارع الجمهورية 5 مدينة نصر', '', array[(select lid from t7 where who = 'banned')]) $q$, 'login');
select pg_temp.expect_err($q$ select kitabi_submit_listing('t7 sub', null, 'nov', 'used', 50, null, 'data:image/png;base64,iVBORw0KGgo=', 'data:image/png;base64,iVBORw0KGgo=', null, 'Seller One', '01000000000', 'القاهرة', 'شارع التحرير 12') $q$, 'login');

-- ===== 2) المحظور (دايم b ومؤقت ساري c): 'banned' للتلاتة =====
select pg_temp.as_user('70000000-0000-4000-8000-00000000000b');
select pg_temp.expect_err($q$ select kitabi_add_review('f1', 5, 'x') $q$, 'banned');
select pg_temp.expect_err($q$ select kitabi_place_order('Ahmed Ali', '01000000001', '01000000001', 'القاهرة', 'شارع الجمهورية 5 مدينة نصر', '', array[(select lid from t7 where who = 'banned')]) $q$, 'banned');
select pg_temp.expect_err($q$ select kitabi_submit_listing('t7 sub', null, 'nov', 'used', 50, null, 'data:image/png;base64,iVBORw0KGgo=', 'data:image/png;base64,iVBORw0KGgo=', null, 'Seller One', '01000000000', 'القاهرة', 'شارع التحرير 12') $q$, 'banned');

select pg_temp.as_user('70000000-0000-4000-8000-00000000000c');
select pg_temp.expect_err($q$ select kitabi_add_review('f1', 5, 'x') $q$, 'banned');
select pg_temp.expect_err($q$ select kitabi_place_order('Ahmed Ali', '01000000001', '01000000001', 'القاهرة', 'شارع الجمهورية 5 مدينة نصر', '', array[(select lid from t7 where who = 'banned')]) $q$, 'banned');
select pg_temp.expect_err($q$ select kitabi_submit_listing('t7 sub', null, 'nov', 'used', 50, null, 'data:image/png;base64,iVBORw0KGgo=', 'data:image/png;base64,iVBORw0KGgo=', null, 'Seller One', '01000000000', 'القاهرة', 'شارع التحرير 12') $q$, 'banned');

-- ===== 3) غير محظور (a) وحظر منتهي (d): بينجح =====
select pg_temp.as_user('70000000-0000-4000-8000-00000000000a');
select pg_temp.expect_ok($q$ select kitabi_add_review('f1', 5, 'ok') $q$);
select pg_temp.expect_ok($q$ select kitabi_place_order('Ahmed Ali', '01000000001', '01000000001', 'القاهرة', 'شارع الجمهورية 5 مدينة نصر', '', array[(select lid from t7 where who = 'a')]) $q$);
select pg_temp.expect_ok($q$ select kitabi_submit_listing('t7 sub', null, 'nov', 'used', 50, null, 'data:image/png;base64,iVBORw0KGgo=', 'data:image/png;base64,iVBORw0KGgo=', null, 'Seller One', '01000000000', 'القاهرة', 'شارع التحرير 12') $q$);

select pg_temp.as_user('70000000-0000-4000-8000-00000000000d');
select pg_temp.expect_ok($q$ select kitabi_add_review('f1', 4, 'ok') $q$);
select pg_temp.expect_ok($q$ select kitabi_place_order('Ahmed Ali', '01000000001', '01000000001', 'القاهرة', 'شارع الجمهورية 5 مدينة نصر', '', array[(select lid from t7 where who = 'd')]) $q$);
select pg_temp.expect_ok($q$ select kitabi_submit_listing('t7 sub', null, 'nov', 'used', 50, null, 'data:image/png;base64,iVBORw0KGgo=', 'data:image/png;base64,iVBORw0KGgo=', null, 'Seller One', '01000000000', 'القاهرة', 'شارع التحرير 12') $q$);

-- ===== 4) الأثر: المحظورين مفيش لهم صفوف، وعرضهم لسه معتمد ومش محجوز =====
select pg_temp.as_nobody();
do $t$
declare
  banned_ids uuid[] := array['70000000-0000-4000-8000-00000000000b', '70000000-0000-4000-8000-00000000000c']::uuid[];
  ok_ids uuid[] := array['70000000-0000-4000-8000-00000000000a', '70000000-0000-4000-8000-00000000000d']::uuid[];
  n int;
begin
  select count(*) into n from kitabi_reviews where user_id = any(banned_ids);
  if n <> 0 then raise exception 'FAIL: المحظور سجّل % تقييم', n; end if;
  select count(*) into n from kitabi_orders where user_id = any(banned_ids);
  if n <> 0 then raise exception 'FAIL: المحظور عمل % طلب', n; end if;
  select count(*) into n from kitabi_listings where seller_uid = any(banned_ids);
  if n <> 0 then raise exception 'FAIL: المحظور نشر % عرض', n; end if;
  select count(*) into n from kitabi_listings where id = (select lid from t7 where who = 'banned') and status = 'approved' and order_id is null;
  if n <> 1 then raise exception 'FAIL: العرض اتحجز أو اتغيّر بسبب محاولة محظور'; end if;

  select count(*) into n from kitabi_reviews where user_id = any(ok_ids);
  if n <> 2 then raise exception 'FAIL: المتوقّع تقييمين لغير المحظورين، لقيت %', n; end if;
  select count(*) into n from kitabi_orders where user_id = any(ok_ids);
  if n <> 2 then raise exception 'FAIL: المتوقّع طلبين لغير المحظورين، لقيت %', n; end if;
  select count(*) into n from kitabi_listings where seller_uid = any(ok_ids);
  if n <> 2 then raise exception 'FAIL: المتوقّع عرضين لغير المحظورين، لقيت %', n; end if;
end
$t$;

-- ===== 5) الدوال فيها الفحص، والـ authenticated لسه يقدر ينفّذها =====
do $t$
declare r record; n int := 0;
begin
  for r in
    select p.oid, p.proname, p.prosrc from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname in ('kitabi_submit_listing', 'kitabi_place_order', 'kitabi_add_review')
  loop
    n := n + 1;
    if r.prosrc not like '%kitabi_assert_ok()%' then raise exception 'FAIL: % مفيهاش kitabi_assert_ok()', r.proname; end if;
    if not has_function_privilege('authenticated', r.oid, 'execute') then raise exception 'FAIL: authenticated فقد EXECUTE على %', r.proname; end if;
  end loop;
  if n <> 3 then raise exception 'FAIL: المتوقّع 3 دوال، لقيت % (overload زيادة؟)', n; end if;
end
$t$;

-- ===== 6) إعادة تطبيق الـ migration (idempotent) وبعدها المحظور لسه محظور =====
\i migrations/0007_banned_cannot_write.sql
select pg_temp.as_user('70000000-0000-4000-8000-00000000000b');
select pg_temp.expect_err($q$ select kitabi_add_review('f1', 5, 'x') $q$, 'banned');

rollback;
\echo PASS: 0007_ban_enforcement
