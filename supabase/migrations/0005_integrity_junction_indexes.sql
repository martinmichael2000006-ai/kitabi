-- Migration 0005: سلامة البيانات (Foreign Keys) + جدول وسيط للطلبات والعروض + فهارس.
-- آمن تشغّله أكتر من مرة (كل خطوة بتتخطّى نفسها لو اتنفّذت).
-- بيتنفّذ كله في transaction واحدة: لو أي خطوة فشلت مفيش حاجة بتتطبّق.
--
-- 1) Foreign Keys
--    - لكل عمود بيشاور على مستخدم (user_id / seller_uid / reporter / actor / by_admin) → auth.users(id).
--    - بيانات المستخدم الشخصية/المحتوى (بوستات، تعليقات، رفوف...) ON DELETE CASCADE.
--    - السجلات اللي لازم تفضل بعد مسح الحساب (الطلبات، عروض البيع، سجل النشاط) ON DELETE SET NULL.
--    - kitabi_listings.order_id → kitabi_orders(id) ON DELETE SET NULL.
--    قبل إضافة أي قيد بنضّف الصفوف اليتيمة (اللي بتشاور على مستخدم/طلب مش موجود)، وإلا الإضافة هتفشل.
--    الصفوف اللي بتتمسح بتتعدّ في رسالة NOTICE.
-- 2) kitabi_order_items: الجدول الوسيط لعلاقة many-to-many بين الطلبات والعروض (مع backfill + trigger).
-- 3) فهارس للأعمدة كتيرة الاستعلام.

-- ============================================================
-- 1) Foreign Keys
-- ============================================================

-- عرض متحجوز (reserved) على طلب مش موجود يرجع للسوق قبل ما order_id يتصفّر.
update kitabi_listings l
   set status = 'approved', order_id = null
 where l.order_id is not null
   and l.status = 'reserved'
   and not exists (select 1 from kitabi_orders o where o.id = l.order_id);

do $mig$
declare
  r      record;
  v_fk   text;
  v_rows bigint;
begin
  for r in
    select * from (values
      -- الجدول,                   العمود,       الجدول المرجعي,            عموده, ON DELETE
      -- ---- مستخدمين (auth.users) ----
      ('kitabi_admins',            'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_bans',              'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_bans',              'by_admin',   'auth.users',              'id',  'set null'),
      ('kitabi_profiles',          'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_shelf',             'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_userdata',          'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_reviews',           'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_posts',             'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_comments',          'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_likes',             'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_reports',           'reporter',   'auth.users',              'id',  'cascade'),
      ('kitabi_notifications',     'user_id',    'auth.users',              'id',  'cascade'),
      ('kitabi_orders',            'user_id',    'auth.users',              'id',  'set null'),
      ('kitabi_listings',          'seller_uid', 'auth.users',              'id',  'set null'),
      ('kitabi_audit',             'actor',      'auth.users',              'id',  'set null'),
      -- ---- علاقات داخلية ----
      -- (الاتنين دول موجودين من v3 بنفس الاسم الافتراضي، فبيتخطّوا؛ مكتوبين هنا عشان الصورة تبقى كاملة)
      ('kitabi_comments',          'post_id',    'public.kitabi_posts',     'id',  'cascade'),
      ('kitabi_likes',             'post_id',    'public.kitabi_posts',     'id',  'cascade'),
      ('kitabi_listings',          'order_id',   'public.kitabi_orders',    'id',  'set null')
    ) as t(tbl, col, ref_tbl, ref_col, on_del)
  loop
    v_fk := r.tbl || '_' || r.col || '_fkey';   -- نفس تسمية Postgres الافتراضية

    -- موجود بالفعل؟ يبقى مفيش يتامى ومفيش حاجة نعملها (idempotent).
    continue when exists (
      select 1 from pg_constraint
       where conname = v_fk and conrelid = ('public.' || r.tbl)::regclass
    );

    -- تنضيف اليتامى: العمود NOT NULL أو قيمته مش موجودة في الجدول المرجعي.
    if r.on_del = 'set null' then
      execute format(
        'update public.%I t set %I = null where t.%I is not null and not exists (select 1 from %s p where p.%I = t.%I)',
        r.tbl, r.col, r.col, r.ref_tbl, r.ref_col, r.col);
    else
      execute format(
        'delete from public.%I t where t.%I is not null and not exists (select 1 from %s p where p.%I = t.%I)',
        r.tbl, r.col, r.ref_tbl, r.ref_col, r.col);
    end if;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise notice '[0005] %.%: % orphan row(s) % before adding FK',
        r.tbl, r.col, v_rows, case when r.on_del = 'set null' then 'nulled' else 'deleted' end;
    end if;

    execute format(
      'alter table public.%I add constraint %I foreign key (%I) references %s (%I) on delete %s',
      r.tbl, v_fk, r.col, r.ref_tbl, r.ref_col, r.on_del);
  end loop;
end
$mig$;

-- ملحوظات:
-- * kitabi_reports.target_id بيشاور على post أو comment أو review حسب kind، فمينفعش عليه FK عادي (polymorphic).
-- * book_key في الرفوف/البوستات/التقييمات بيشاور على كتالوج ثابت في الواجهة (data.js)، مش على جدول، فمفيهوش FK.

-- ============================================================
-- 2) الجدول الوسيط: kitabi_order_items  (طلبات ⇄ عروض سوق القرّاء، many-to-many)
-- ============================================================
-- الطلب الواحد فيه عروض كتير، والعرض الواحد ممكن يظهر في أكتر من طلب عبر الزمن
-- (طلب اتلغى فالعرض رجع للسوق وحد تاني طلبه). الجدول ده هو السجل الصريح للعلاقة.
-- kitabi_orders.items (jsonb) بيفضل لقطة للعرض/الإيميلات، وkitabi_listings.order_id بيفضل "الطلب الحالي".
create table if not exists kitabi_order_items (
  order_id   bigint      not null references kitabi_orders(id)   on delete cascade,   -- مسح الطلب بيمسح بنوده
  listing_id bigint      not null references kitabi_listings(id) on delete restrict,  -- عرض عليه طلبات مينفعش يتمسح (سجل مالي)
  price      int         not null check (price >= 0),                                -- سعر العرض وقت الطلب (لقطة)
  created_at timestamptz not null default now(),
  primary key (order_id, listing_id)
);
comment on table kitabi_order_items is 'many-to-many: طلبات ⇄ عروض سوق القرّاء. بيتملا تلقائيًا من trigger على kitabi_listings.order_id.';
comment on column kitabi_order_items.price is 'سعر العرض لحظة ربطه بالطلب';

-- بحث عكسي: "العرض ده كان في أنهي طلبات؟" + بيدعم فحص FK وقت مسح عرض.
create index if not exists kitabi_order_items_listing_idx on kitabi_order_items (listing_id);

-- Backfill من الطلبات القديمة (items jsonb بتاعة طلبات market فيها id العرض).
-- بيتجاهل أي بند id بتاعه مش رقم أو العرض اتمسح. ON CONFLICT يخليه آمن للتكرار.
insert into kitabi_order_items (order_id, listing_id, price, created_at)
select q.order_id, l.id, coalesce(q.item_price, l.price), q.created_at
from (
  select o.id as order_id,
         o.created_at,
         case when i.item->>'id'    ~ '^[0-9]{1,18}$' then (i.item->>'id')::bigint end as listing_id,
         case when i.item->>'price' ~ '^[0-9]{1,9}$'  then (i.item->>'price')::int  end as item_price
    from kitabi_orders o
   cross join lateral jsonb_array_elements(
           case when jsonb_typeof(o.items) = 'array' then o.items else '[]'::jsonb end
         ) as i(item)
   where o.kind = 'market'
) q
join kitabi_listings l on l.id = q.listing_id
on conflict (order_id, listing_id) do nothing;

-- Trigger: أي ما order_id بيتحط على عرض (من RPC kitabi_place_order أو من الـ API) بيتسجّل في الجدول الوسيط.
-- كده مفيش تعديل مطلوب في server/ ولا في الدوال الحالية.
-- security definer عشان يشتغل حتى لو اللي نفّذ الـ UPDATE مالوش صلاحية على الجدول.
create or replace function kitabi_sync_order_items() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into kitabi_order_items (order_id, listing_id, price)
  values (new.order_id, new.id, new.price)
  on conflict (order_id, listing_id) do nothing;
  return null;
end $$;
revoke all on function kitabi_sync_order_items() from public, anon, authenticated;

drop trigger if exists kitabi_listings_order_items_t on kitabi_listings;
create trigger kitabi_listings_order_items_t
  after update of order_id on kitabi_listings
  for each row
  when (new.order_id is not null and new.order_id is distinct from old.order_id)
  execute function kitabi_sync_order_items();

-- الأمان: زي kitabi_orders، من غير وصول مباشر من المتصفح (RLS مفعّل من غير سياسات). الـ API بيقرا بـ service_role.
alter table kitabi_order_items enable row level security;
revoke all on kitabi_order_items from anon, authenticated;

-- ============================================================
-- 3) الفهارس
-- ============================================================
-- (فهارس موجودة قبل كده: listings(status,id desc) · orders(user_id,id desc) · reviews(book_key,id desc) · shelf(user_id,added_at desc)
--  · posts(status,id desc) · posts(user_id,id desc) · comments(post_id,id) · audit(id desc) · notifications × 2)

-- عروضي (GET /listings?scope=mine) + حد 5 عروض/ساعة للبائع + دعم FK على seller_uid
create index if not exists kitabi_listings_seller_idx on kitabi_listings (seller_uid, id desc) where seller_uid is not null;
-- تحرير/تسليم الطلب بيعمل "where order_id = ?" على العروض + دعم FK على order_id
create index if not exists kitabi_listings_order_idx  on kitabi_listings (order_id) where order_id is not null;

-- فلتر حالة الطلبات في الأدمن/الـ API (GET /orders?status=)
create index if not exists kitabi_orders_status_idx  on kitabi_orders (status, id desc);
-- التقرير الأسبوعي (آخر 7 أيام)
create index if not exists kitabi_orders_created_idx on kitabi_orders (created_at desc);

-- تقييمات مستخدم (عدّاد البروفايل، المسح، FK)
create index if not exists kitabi_reviews_user_idx on kitabi_reviews (user_id, created_at desc);

-- الفيد حسب كتاب (p_book)
create index if not exists kitabi_posts_book_idx on kitabi_posts (book_key, id desc) where book_key is not null and status = 'ok';

-- حدود المعدّل (30 تعليق/ساعة، 120 إعجاب/ساعة) + مسح بيانات المستخدم + FK
create index if not exists kitabi_comments_user_idx on kitabi_comments (user_id, created_at desc);
create index if not exists kitabi_likes_user_idx    on kitabi_likes (user_id, created_at desc);

-- لوحة الإشراف: البلاغات المفتوحة بس + البحث عن بلاغات هدف معيّن
create index if not exists kitabi_reports_open_idx   on kitabi_reports (id desc) where status = 'open';
create index if not exists kitabi_reports_target_idx on kitabi_reports (kind, target_id);

-- دعم ON DELETE SET NULL (من غير الفهارس دي مسح مستخدم بيعمل scan كامل)
create index if not exists kitabi_audit_actor_idx   on kitabi_audit (actor) where actor is not null;
create index if not exists kitabi_bans_by_admin_idx on kitabi_bans (by_admin) where by_admin is not null;
