-- supabase/test/perf/seed_big.sql: بيانات كبيرة لقياس الأداء فقط (مش seed.sql ومش للإنتاج).
--
-- الحجم (ثابت ومحدد بالكود):
--   30,000 طلب  (kitabi_orders)         ids 100001..130000
--   30,000 عرض  (kitabi_listings)       ids 100001..130000
--   بند واحد في kitabi_order_items لكل طلب سوق مش ملغي (بيتملا بالـ trigger بتاع 0005؛ العدد الفعلي بيطلعه run_perf.sh)
--    5,000 بوست · 15,000 تعليق · 4,800 تقييم · 300 بلاغ · 300 مستخدم (perf1..perf300@kitabi.test)
--
-- الشروط: shim + migrations 0001..0005 (على الأقل) اتطبّقوا. مش لازم seed.sql، بس لو اتطبّق قبله مفيش تعارض (seed بيستخدم ids أقل من 100000).
-- آمن تشغّله أكتر من مرة: كل INSERT فيه ON CONFLICT DO NOTHING بمعرّفات ثابتة، والبيانات حتمية (بتعتمد على hash للـ id مش random()).
-- التوزيع (مقصود يشبه الواقع، مش أرقام قيست من موقع حقيقي):
--   * created_at موزّع على 400 يوم والـ id بيزيد مع الوقت.
--   * الطلبات الأقدم من 30 يوم: delivered أو cancelled بس. الأحدث فيها new/confirmed/shipped كمان (فحالة new/shipped نادرة).
--   * المحافظات متحيّزة (بعضها أكتر بكتير من الباقي). الفئات متحيّزة (nov الأكتر).
--   * 60% من الطلبات market (مربوطة بعرض بنفس رقم الترتيب)، 40% request.
-- بعد التحميل: شغّل  vacuum analyze  (run_perf.sh بيعملها).

-- ---------- مساعدات (بتتمسح مع الجلسة) ----------
create or replace function pg_temp.h(i int, salt int) returns float8
language sql immutable as
$$ select ((hashtextextended(i::text || ':' || salt::text, 0) & 2147483647) / 2147483648.0)::float8 $$;

create or replace function pg_temp.pu(k int) returns uuid
language sql immutable as
$$ select ('b2000000-0000-4000-8000-' || lpad(k::text, 12, '0'))::uuid $$;

-- سعر العرض (30..500، متحيّز للأرخص). بيستخدمه العرض والطلب عشان يتطابقوا.
create or replace function pg_temp.lp(i int) returns int
language sql immutable as
$$ select 30 + floor(power(pg_temp.h(i, 10), 2) * 470)::int $$;

-- ---------- المستخدمين ----------
insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000'::uuid, pg_temp.pu(n), 'authenticated', 'authenticated',
       'perf' || n || '@kitabi.test',
       now() - make_interval(days => n % 365), now() - make_interval(days => n % 365)
from generate_series(1, 300) n
on conflict (id) do nothing;

-- ---------- المحافظات (من kitabi_shipping) ----------
drop table if exists pg_temp._perf_gov;
create temp table _perf_gov as
select (row_number() over (order by gov))::int as n, gov, fee from kitabi_shipping;

-- ---------- الطلبات (بيانات وسيطة مشتركة بين الطلب والعرض) ----------
drop table if exists pg_temp._perf_o;
create temp table _perf_o as
with base as (
  select g.i,
         now() - interval '400 days' * (1 - g.i / 30000.0)::float8 as base_ts,
         400 * (1 - g.i / 30000.0) as age_days,
         pg_temp.h(g.i, 6) as u
  from generate_series(1, 30000) g(i)
)
select b.i,
       100000 + b.i as id,
       b.base_ts,
       case when pg_temp.h(b.i, 5) < 0.6 then 'market' else 'request' end as kind,
       case
         when b.age_days > 30 then (case when b.u < 0.82 then 'delivered' else 'cancelled' end)
         else (case when b.u < 0.15 then 'new' when b.u < 0.30 then 'confirmed' when b.u < 0.45 then 'shipped'
                    when b.u < 0.85 then 'delivered' else 'cancelled' end)
       end as status,
       1 + floor(power(pg_temp.h(b.i, 2), 2) * (select count(*) from _perf_gov))::int as gov_n,
       1 + floor(pg_temp.h(b.i, 3) * 300)::int as user_k
from base b;

insert into kitabi_orders (
  id, created_at, updated_at, status, kind, user_id, name, phone, whatsapp, gov, address, notes,
  subtotal, ship_fee, total, items, admin_note
) overriding system value
select o.id,
       least(now(), o.base_ts + make_interval(secs => (pg_temp.h(o.i, 4) - 0.5) * 43200)),
       least(now(), o.base_ts + make_interval(hours => 6 + floor(pg_temp.h(o.i, 7) * 120)::int)),
       o.status, o.kind, pg_temp.pu(o.user_k),
       'مشتري تجريبي ' || o.user_k,
       '011' || lpad((o.i % 100000000)::text, 8, '0'),
       '011' || lpad((o.i % 100000000)::text, 8, '0'),
       g.gov, 'عنوان تجريبي رقم ' || o.i, null,
       p.sub, g.fee, p.sub + g.fee,
       case when o.kind = 'market'
            then jsonb_build_array(jsonb_build_object('id', o.id, 'title', 'كتاب تجريبي رقم ' || o.i, 'author', 'مؤلف ' || (o.i % 500), 'price', p.sub))
            else jsonb_build_array(jsonb_build_object('title', 'كتاب تجريبي رقم ' || o.i, 'author', 'مؤلف ' || (o.i % 500), 'ref', '', 'price', p.price_or_null))
       end,
       null
from _perf_o o
join _perf_gov g on g.n = o.gov_n
cross join lateral (
  select case when o.kind = 'market' then pg_temp.lp(o.i)
              when pg_temp.h(o.i, 20) < 0.5 then null
              else pg_temp.lp(o.i) end as price_or_null,
         case when o.kind = 'market' then pg_temp.lp(o.i)
              when pg_temp.h(o.i, 20) < 0.5 then 0
              else pg_temp.lp(o.i) end as sub
) p
on conflict (id) do nothing;

-- ---------- العروض ----------
-- طلب السوق: delivered → sold · cancelled → approved (من غير order_id) · غير كده → reserved.
-- العروض اللي مالهاش طلب سوق: approved 55% / pending 20% / rejected 25%.
insert into kitabi_listings (
  id, created_at, status, title, author, category, cond, price, descr,
  thumb_url, photo_url, seller_name, seller_phone, seller_gov, seller_address, seller_uid, picked_up
) overriding system value
select o.id,
       o.base_ts - make_interval(secs => pg_temp.h(o.i, 8) * 5 * 86400),
       case when o.kind = 'market'
              then (case o.status when 'delivered' then 'sold' when 'cancelled' then 'approved' else 'reserved' end)
            else (case when pg_temp.h(o.i, 11) < 0.55 then 'approved' when pg_temp.h(o.i, 11) < 0.75 then 'pending' else 'rejected' end)
       end,
       'كتاب تجريبي رقم ' || o.i,
       'مؤلف ' || (o.i % 500),
       case when pg_temp.h(o.i, 12) < 0.30 then 'nov'  when pg_temp.h(o.i, 12) < 0.50 then 'self'
            when pg_temp.h(o.i, 12) < 0.65 then 'study' when pg_temp.h(o.i, 12) < 0.75 then 'kids'
            when pg_temp.h(o.i, 12) < 0.83 then 'hist'  when pg_temp.h(o.i, 12) < 0.90 then 'sci'
            when pg_temp.h(o.i, 12) < 0.95 then 'faith' else 'other' end,
       case when pg_temp.h(o.i, 13) < 0.8 then 'used' else 'new' end,
       pg_temp.lp(o.i),
       case when pg_temp.h(o.i, 14) < 0.5 then 'وصف تجريبي للعرض رقم ' || o.i else null end,
       'https://res.cloudinary.com/kitabi-demo/image/upload/c_fill,w_300,h_400,q_auto,f_auto/v1/kitabi/listings/perf' || o.i || '.jpg',
       'https://res.cloudinary.com/kitabi-demo/image/upload/v1/kitabi/listings/perf' || o.i || '.jpg',
       'بائع تجريبي ' || (1 + o.i % 300),
       '010' || lpad((o.i % 100000000)::text, 8, '0'),
       g.gov, 'عنوان بائع تجريبي رقم ' || o.i,
       pg_temp.pu(1 + floor(pg_temp.h(o.i, 15) * 300)::int),
       case when pg_temp.h(o.i, 16) < 0.5 then true else false end
from _perf_o o
join _perf_gov g on g.n = 1 + floor(pg_temp.h(o.i, 17) * (select count(*) from _perf_gov))::int
on conflict (id) do nothing;

-- ربط عروض السوق بطلباتها. الـ trigger بتاع 0005 بيملا kitabi_order_items تلقائيًا (هو بيشتغل على UPDATE of order_id).
update kitabi_listings l
   set order_id = o.id
  from _perf_o o
 where l.id = o.id and o.kind = 'market' and o.status <> 'cancelled' and l.order_id is distinct from o.id;

-- ---------- المجتمع ----------
insert into kitabi_posts (id, created_at, user_id, user_name, book_key, book_title, rating, body, status) overriding system value
select 100000 + i, now() - interval '300 days' * (1 - i / 5000.0)::float8,
       pg_temp.pu(1 + floor(pg_temp.h(i, 30) * 300)::int), 'قارئ تجريبي',
       'f' || (1 + floor(pg_temp.h(i, 31) * 200)::int), 'كتاب تجريبي ' || (i % 200),
       1 + floor(pg_temp.h(i, 32) * 5)::int, 'مراجعة تجريبية رقم ' || i,
       case when pg_temp.h(i, 33) < 0.95 then 'ok' else 'hidden' end
from generate_series(1, 5000) i
on conflict (id) do nothing;

insert into kitabi_comments (id, post_id, created_at, user_id, user_name, body, status) overriding system value
select 100000 + i, 100000 + 1 + (i % 5000), now() - interval '300 days' * (1 - i / 15000.0)::float8,
       pg_temp.pu(1 + floor(pg_temp.h(i, 40) * 300)::int), 'قارئ تجريبي', 'تعليق تجريبي رقم ' || i,
       case when pg_temp.h(i, 41) < 0.97 then 'ok' else 'hidden' end
from generate_series(1, 15000) i
on conflict (id) do nothing;

-- (book_key, user_id) فريد: 300 مستخدم × 16 كتاب = 4800 زوج مختلف
insert into kitabi_reviews (id, created_at, book_key, user_id, user_name, rating, body) overriding system value
select 100000 + i, now() - interval '300 days' * (1 - i / 4800.0)::float8,
       'f' || (1 + (i - 1) / 300), pg_temp.pu(1 + (i - 1) % 300), 'قارئ تجريبي',
       1 + floor(pg_temp.h(i, 50) * 5)::int, 'تقييم تجريبي رقم ' || i
from generate_series(1, 4800) i
on conflict (id) do nothing;

-- (reporter, kind, target_id) فريد: الهدف مختلف لكل بلاغ
insert into kitabi_reports (id, created_at, reporter, kind, target_id, reason, status) overriding system value
select 100000 + i, now() - make_interval(days => i % 60),
       pg_temp.pu(1 + (i - 1) % 300), 'post', 100000 + i, 'بلاغ تجريبي',
       case when pg_temp.h(i, 60) < 0.4 then 'open' else 'done' end
from generate_series(1, 300) i
on conflict (id) do nothing;

-- ---------- إعادة ضبط عدّادات الـ identity (زي seed.sql) ----------
do $seq$
declare t text;
begin
  foreach t in array array['kitabi_listings','kitabi_orders','kitabi_posts','kitabi_comments','kitabi_reviews','kitabi_reports'] loop
    execute format(
      'select setval(pg_get_serial_sequence(%L, ''id''), coalesce((select max(id) from %I), 1), (select max(id) is not null from %I))',
      t, t, t);
  end loop;
end
$seq$;

drop table _perf_o;
drop table _perf_gov;
analyze kitabi_orders;
analyze kitabi_listings;
