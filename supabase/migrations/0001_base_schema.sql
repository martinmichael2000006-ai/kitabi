-- Migration 0001: الأساس (supabase_setup.sql سابقًا)
-- اتشال منه سطر إضافة الأدمن (PUT_ADMIN_EMAIL_HERE): الأدمن بيتضاف بعد ما الحساب يتعمل، بـ SQL Editor أو بـ supabase/seed.sql محليًا.

-- كتابي v2: إعداد قاعدة البيانات كاملة. الصقه كله في Supabase > SQL Editor ثم Run.
-- آمن تشغّله أكتر من مرة (وبيحدّث النسخة القديمة لو كنت شغّلتها قبل كده).

-- ========== الجداول ==========
create table if not exists kitabi_shipping (
  gov text primary key,
  fee int not null check (fee >= 0)
);

create table if not exists kitabi_listings (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','approved','reserved','sold','rejected')),
  title text not null check (char_length(title) between 1 and 200),
  author text check (char_length(author) <= 200),
  category text not null default 'other' check (category in ('nov','self','sci','study','kids','hist','faith','other')),
  cond text not null default 'used' check (cond in ('new','used')),
  price int not null check (price between 1 and 100000),
  descr text check (char_length(descr) <= 1000),
  thumb text, photo text, photo2 text,
  seller_name text not null, seller_phone text not null, seller_gov text not null, seller_address text not null,
  picked_up boolean not null default false,
  order_id bigint
);
alter table kitabi_listings add column if not exists seller_uid uuid;
alter table kitabi_listings add column if not exists seller_whatsapp text;

create table if not exists kitabi_orders (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','confirmed','shipped','delivered','cancelled')),
  name text not null, phone text not null, gov text not null, address text not null, notes text,
  subtotal int not null, ship_fee int not null, total int not null,
  items jsonb not null
);
alter table kitabi_orders add column if not exists user_id uuid;
alter table kitabi_orders add column if not exists whatsapp text;
alter table kitabi_orders add column if not exists kind text not null default 'market';   -- market = من السوق، request = طلب كتاب من الكتالوج
alter table kitabi_orders add column if not exists updated_at timestamptz not null default now();

create table if not exists kitabi_admins (user_id uuid primary key);

create table if not exists kitabi_reviews (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  book_key text not null check (book_key ~ '^[fkl][0-9]{1,6}$'),
  user_id uuid not null,
  user_name text not null,
  rating int not null check (rating between 1 and 5),
  body text check (char_length(body) <= 1000),
  unique (book_key, user_id)
);

create table if not exists kitabi_userdata (
  user_id uuid not null,
  k text not null check (char_length(k) between 1 and 80),
  v jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, k)
);

create index if not exists kitabi_listings_status_idx on kitabi_listings (status, id desc);
create index if not exists kitabi_orders_user_idx on kitabi_orders (user_id, id desc);
create index if not exists kitabi_reviews_book_idx on kitabi_reviews (book_key, id desc);

-- أسعار الشحن (مرة واحدة للطلب حسب المحافظة). عدّل الأرقام براحتك.
insert into kitabi_shipping (gov, fee) values
 ('القاهرة',40),('الجيزة',40),('القليوبية',40),
 ('الإسكندرية',55),('الغربية',55),('الدقهلية',55),('الشرقية',55),('المنوفية',55),('البحيرة',55),('كفر الشيخ',55),('دمياط',55),('بورسعيد',55),('الإسماعيلية',55),('السويس',55),('الفيوم',55),('بني سويف',55),
 ('المنيا',75),('أسيوط',75),('سوهاج',75),('قنا',75),('الأقصر',75),('أسوان',75),
 ('البحر الأحمر',95),('الوادي الجديد',95),('مطروح',95),('شمال سيناء',95),('جنوب سيناء',95)
on conflict (gov) do update set fee = excluded.fee;

-- ========== الأمان ==========
alter table kitabi_shipping enable row level security;
alter table kitabi_listings enable row level security;
alter table kitabi_orders enable row level security;
alter table kitabi_admins enable row level security;
alter table kitabi_reviews enable row level security;
alter table kitabi_userdata enable row level security;

-- شيل سياسات النسخة القديمة
drop policy if exists list_admin on kitabi_listings;
drop policy if exists ord_admin on kitabi_orders;

drop policy if exists ship_read on kitabi_shipping;
create policy ship_read on kitabi_shipping for select to anon, authenticated using (true);
drop policy if exists list_public on kitabi_listings;
create policy list_public on kitabi_listings for select to anon, authenticated using (status = 'approved');
drop policy if exists rev_read on kitabi_reviews;
create policy rev_read on kitabi_reviews for select to anon, authenticated using (true);
drop policy if exists ud_own on kitabi_userdata;
create policy ud_own on kitabi_userdata for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and pg_column_size(v) < 300000);

revoke all on kitabi_shipping, kitabi_listings, kitabi_orders, kitabi_admins, kitabi_reviews, kitabi_userdata from anon, authenticated;
grant select on kitabi_shipping to anon, authenticated;
-- الكتب المنشورة: أعمدة عامة بس. بيانات البائع مش بتطلع لأي حد من هنا.
grant select (id, title, author, category, cond, price, descr, thumb, photo, photo2, status) on kitabi_listings to anon, authenticated;
grant select on kitabi_reviews to anon, authenticated;
grant select, insert, update, delete on kitabi_userdata to authenticated;
-- الطلبات والأدمن: بالدوال بس (تحت).

-- ========== دوال مساعدة ==========
create or replace function kitabi_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kitabi_admins a where a.user_id = auth.uid());
$$;

create or replace function kitabi_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', auth.uid(), 'is_admin', kitabi_is_admin());
$$;

-- ========== عرض كتاب للبيع ==========
drop function if exists kitabi_submit_listing(text,text,text,text,int,text,text,text,text,text,text,text,text);
create or replace function kitabi_submit_listing(
  p_title text, p_author text, p_category text, p_cond text, p_price int, p_descr text,
  p_thumb text, p_photo text, p_photo2 text,
  p_seller_name text, p_seller_phone text, p_seller_gov text, p_seller_address text
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_phone text := regexp_replace(coalesce(p_seller_phone,''), '\s', '', 'g'); img_re text := '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$';
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if p_title is null or char_length(trim(p_title)) < 1 then raise exception 'title'; end if;
  if p_price is null or p_price < 1 or p_price > 100000 then raise exception 'price'; end if;
  if p_category not in ('nov','self','sci','study','kids','hist','faith','other') then p_category := 'other'; end if;
  if p_cond not in ('new','used') then raise exception 'cond'; end if;
  if v_phone !~ '^[0-9+]{8,15}$' then raise exception 'seller_phone'; end if;
  if p_seller_name is null or char_length(trim(p_seller_name)) < 2 then raise exception 'seller_name'; end if;
  if p_seller_address is null or char_length(trim(p_seller_address)) < 8 then raise exception 'seller_address'; end if;
  if not exists (select 1 from kitabi_shipping where gov = p_seller_gov) then raise exception 'seller_gov'; end if;
  if p_photo is null or p_photo !~ img_re or char_length(p_photo) > 400000 then raise exception 'photo'; end if;
  if p_thumb is null or p_thumb !~ img_re or char_length(p_thumb) > 120000 then raise exception 'photo'; end if;
  if p_photo2 is not null and (p_photo2 !~ img_re or char_length(p_photo2) > 400000) then raise exception 'photo'; end if;
  if (select count(*) from kitabi_listings where seller_uid = auth.uid() and created_at > now() - interval '1 hour') >= 5 then raise exception 'too_many'; end if;
  insert into kitabi_listings (title, author, category, cond, price, descr, thumb, photo, photo2, seller_name, seller_phone, seller_gov, seller_address, seller_uid)
  values (left(trim(p_title),200), nullif(left(trim(coalesce(p_author,'')),200),''), p_category, p_cond, p_price, nullif(left(trim(coalesce(p_descr,'')),1000),''),
          p_thumb, p_photo, p_photo2, left(trim(p_seller_name),80), v_phone, p_seller_gov, left(trim(p_seller_address),300), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- ========== طلب شراء من السوق (السعر والتوصيل بيتحسبوا هنا) ==========
drop function if exists kitabi_place_order(text,text,text,text,text,bigint[]);
create or replace function kitabi_place_order(
  p_name text, p_phone text, p_whatsapp text, p_gov text, p_address text, p_notes text, p_ids bigint[]
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_phone text := regexp_replace(coalesce(p_phone,''), '\s', '', 'g'); v_wa text := regexp_replace(coalesce(p_whatsapp,''), '\s', '', 'g');
        v_fee int; v_sub int; v_oid bigint; v_items jsonb; v_cnt int; v_ids bigint[];
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if p_name is null or char_length(trim(p_name)) < 2 then raise exception 'name'; end if;
  if v_phone !~ '^[0-9+]{8,15}$' then raise exception 'phone'; end if;
  if v_wa !~ '^[0-9+]{8,15}$' then raise exception 'whatsapp'; end if;
  if p_address is null or char_length(trim(p_address)) < 8 then raise exception 'address'; end if;
  select fee into v_fee from kitabi_shipping where gov = p_gov;
  if v_fee is null then raise exception 'gov'; end if;
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_ids, '{}')) x;
  if v_ids is null or array_length(v_ids,1) is null then raise exception 'empty_cart'; end if;
  if array_length(v_ids,1) > 20 then raise exception 'too_many'; end if;
  if (select count(*) from kitabi_orders where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 8 then raise exception 'too_many'; end if;

  perform 1 from kitabi_listings where id = any(v_ids) order by id for update;
  select count(*), coalesce(sum(price),0) into v_cnt, v_sub from kitabi_listings where id = any(v_ids) and status = 'approved';
  if v_cnt <> array_length(v_ids,1) then raise exception 'unavailable'; end if;

  select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'price', price, 'seller_name', seller_name, 'seller_phone', seller_phone, 'seller_gov', seller_gov, 'seller_address', seller_address) order by id)
    into v_items from kitabi_listings where id = any(v_ids);

  insert into kitabi_orders (user_id, kind, name, phone, whatsapp, gov, address, notes, subtotal, ship_fee, total, items)
  values (auth.uid(), 'market', left(trim(p_name),80), v_phone, v_wa, p_gov, left(trim(p_address),300), nullif(left(trim(coalesce(p_notes,'')),300),''), v_sub, v_fee, v_sub + v_fee, v_items)
  returning id into v_oid;

  update kitabi_listings set status = 'reserved', order_id = v_oid where id = any(v_ids);
  return jsonb_build_object('order_id', v_oid, 'subtotal', v_sub, 'ship_fee', v_fee, 'total', v_sub + v_fee);
end $$;

-- ========== طلب كتاب من الكتالوج (الأدمن بيحدد السعر بعد التأكيد) ==========
create or replace function kitabi_request_book(
  p_title text, p_author text, p_ref text, p_name text, p_phone text, p_whatsapp text, p_gov text, p_address text, p_notes text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_phone text := regexp_replace(coalesce(p_phone,''), '\s', '', 'g'); v_wa text := regexp_replace(coalesce(p_whatsapp,''), '\s', '', 'g'); v_fee int; v_oid bigint;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if p_title is null or char_length(trim(p_title)) < 1 then raise exception 'title'; end if;
  if p_name is null or char_length(trim(p_name)) < 2 then raise exception 'name'; end if;
  if v_phone !~ '^[0-9+]{8,15}$' then raise exception 'phone'; end if;
  if v_wa !~ '^[0-9+]{8,15}$' then raise exception 'whatsapp'; end if;
  if p_address is null or char_length(trim(p_address)) < 8 then raise exception 'address'; end if;
  select fee into v_fee from kitabi_shipping where gov = p_gov;
  if v_fee is null then raise exception 'gov'; end if;
  if (select count(*) from kitabi_orders where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 8 then raise exception 'too_many'; end if;
  insert into kitabi_orders (user_id, kind, name, phone, whatsapp, gov, address, notes, subtotal, ship_fee, total, items)
  values (auth.uid(), 'request', left(trim(p_name),80), v_phone, v_wa, p_gov, left(trim(p_address),300), nullif(left(trim(coalesce(p_notes,'')),300),''), 0, v_fee, v_fee,
          jsonb_build_array(jsonb_build_object('title', left(trim(p_title),200), 'author', left(coalesce(p_author,''),200), 'ref', left(coalesce(p_ref,''),40), 'price', null)))
  returning id into v_oid;
  return jsonb_build_object('order_id', v_oid, 'ship_fee', v_fee);
end $$;

-- ========== طلباتي (من غير بيانات البائعين) ==========
create or replace function kitabi_my_orders() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'created_at', o.created_at, 'updated_at', o.updated_at, 'status', o.status, 'kind', o.kind,
    'gov', o.gov, 'address', o.address, 'subtotal', o.subtotal, 'ship_fee', o.ship_fee, 'total', o.total,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('title', i->>'title', 'author', i->>'author', 'price', i->'price')), '[]'::jsonb) from jsonb_array_elements(o.items) i)
  ) order by o.id desc), '[]'::jsonb)
  from kitabi_orders o where o.user_id = auth.uid();
$$;

-- ========== دوال الأدمن ==========
create or replace function kitabi_admin_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'orders', (select coalesce(jsonb_agg(to_jsonb(o) order by o.id desc), '[]'::jsonb) from (select * from kitabi_orders order by id desc limit 300) o),
    'listings', (select coalesce(jsonb_agg((to_jsonb(l) - 'photo' - 'photo2') order by l.id desc), '[]'::jsonb) from (select * from kitabi_listings order by id desc limit 300) l)
  );
end $$;

create or replace function kitabi_admin_photos(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_is_admin() then raise exception 'forbidden'; end if;
  return (select jsonb_build_object('photo', photo, 'photo2', photo2) from kitabi_listings where id = p_id);
end $$;

create or replace function kitabi_admin_order_update(p_id bigint, p_status text, p_price int default null) returns void
language plpgsql security definer set search_path = public as $$
declare o kitabi_orders;
begin
  if not kitabi_is_admin() then raise exception 'forbidden'; end if;
  select * into o from kitabi_orders where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if o.status in ('delivered','cancelled') then raise exception 'final'; end if;
  if p_status is not null and p_status not in ('new','confirmed','shipped','delivered','cancelled') then raise exception 'status'; end if;
  if p_price is not null then
    if o.kind <> 'request' or p_price < 0 or p_price > 1000000 then raise exception 'price'; end if;
    update kitabi_orders set subtotal = p_price, total = p_price + ship_fee,
      items = (select jsonb_agg(i || jsonb_build_object('price', p_price)) from jsonb_array_elements(items) i) where id = p_id;
  end if;
  if p_status is not null then
    update kitabi_orders set status = p_status, updated_at = now() where id = p_id;
    if p_status = 'delivered' then update kitabi_listings set status = 'sold' where order_id = p_id;
    elsif p_status = 'cancelled' then update kitabi_listings set status = 'approved', order_id = null where order_id = p_id; end if;
  else
    update kitabi_orders set updated_at = now() where id = p_id;
  end if;
end $$;

create or replace function kitabi_admin_listing_update(p_id bigint, p_status text default null, p_picked boolean default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_is_admin() then raise exception 'forbidden'; end if;
  if p_status is not null and p_status not in ('pending','approved','rejected') then raise exception 'status'; end if;
  update kitabi_listings set status = coalesce(p_status, status), picked_up = coalesce(p_picked, picked_up)
  where id = p_id and (p_status is null or status in ('pending','approved','rejected'));
end $$;

-- ========== التقييمات ==========
create or replace function kitabi_add_review(p_book text, p_rating int, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if p_book !~ '^[fkl][0-9]{1,6}$' then raise exception 'book'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'rating'; end if;
  if (select count(*) from kitabi_reviews where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 20 then raise exception 'too_many'; end if;
  v_name := left(coalesce(nullif(auth.jwt()->'user_metadata'->>'full_name',''), nullif(auth.jwt()->'user_metadata'->>'name',''), nullif(split_part(coalesce(auth.jwt()->>'email',''),'@',1),''), 'قارئ'), 40);
  insert into kitabi_reviews (book_key, user_id, user_name, rating, body)
  values (p_book, auth.uid(), v_name, p_rating, nullif(left(trim(coalesce(p_body,'')),1000),''))
  on conflict (book_key, user_id) do update set rating = excluded.rating, body = excluded.body, user_name = excluded.user_name, created_at = now();
end $$;

create or replace function kitabi_delete_review(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login'; end if;
  delete from kitabi_reviews where id = p_id and (user_id = auth.uid() or kitabi_is_admin());
end $$;

-- ========== صلاحيات تشغيل الدوال ==========
revoke all on function kitabi_is_admin() from public, anon, authenticated;
revoke all on function kitabi_me() from public;
revoke all on function kitabi_submit_listing(text,text,text,text,int,text,text,text,text,text,text,text,text) from public;
revoke all on function kitabi_place_order(text,text,text,text,text,text,bigint[]) from public;
revoke all on function kitabi_request_book(text,text,text,text,text,text,text,text,text) from public;
revoke all on function kitabi_my_orders() from public;
revoke all on function kitabi_admin_data() from public;
revoke all on function kitabi_admin_photos(bigint) from public;
revoke all on function kitabi_admin_order_update(bigint,text,int) from public;
revoke all on function kitabi_admin_listing_update(bigint,text,boolean) from public;
revoke all on function kitabi_add_review(text,int,text) from public;
revoke all on function kitabi_delete_review(bigint) from public;

grant execute on function kitabi_me() to anon, authenticated;
grant execute on function kitabi_submit_listing(text,text,text,text,int,text,text,text,text,text,text,text,text) to authenticated;
grant execute on function kitabi_place_order(text,text,text,text,text,text,bigint[]) to authenticated;
grant execute on function kitabi_request_book(text,text,text,text,text,text,text,text,text) to authenticated;
grant execute on function kitabi_my_orders() to authenticated;
grant execute on function kitabi_admin_data() to authenticated;
grant execute on function kitabi_admin_photos(bigint) to authenticated;
grant execute on function kitabi_admin_order_update(bigint,text,int) to authenticated;
grant execute on function kitabi_admin_listing_update(bigint,text,boolean) to authenticated;
grant execute on function kitabi_add_review(text,int,text) to authenticated;
grant execute on function kitabi_delete_review(bigint) to authenticated;
