-- Migration 0007: المحظور مينفعش يكتب عن طريق RPC مباشر (ثغرة في 0001)
-- (0006 محجوزة لشات تاني. الملف ده بيعتمد على kitabi_assert_ok من 0002 بس.)
--
-- المشكلة: kitabi_submit_listing و kitabi_place_order و kitabi_add_review (من 0001) بيتحقّقوا من الدخول بس (auth.uid() is null)
-- ومبيناديوش kitabi_assert_ok()، فمستخدم محظور (صف ساري في kitabi_bans) كان بيقدر يعمل عرض بيع وطلب شراء وتقييم لو نادى الـ RPC من Supabase مباشرة
-- بتوكنه (الـ API في server/ بيمنعه بـ requireNotBanned، لكن الواجهة والمهاجم يقدروا يتخطّوا الـ API). باقي دوال الكتابة (المجتمع، الرفوف، البروفايل،
-- kitabi_request_book من 0002) بتنادي kitabi_assert_ok فعلًا.
--
-- الحل: نفس الدوال بنفس التواقيع والمنطق بالظبط، والاستبدال الوحيد: سطر "login" بقى perform kitabi_assert_ok()
-- (اللي بيرمي 'login' لو مفيش auth.uid() و'banned' لو محظور، فرسالة الدخول القديمة متتغيّرتش).
-- create or replace بيحافظ على الـ GRANT/REVOKE الحاليين (revoke من public + grant لـ authenticated)، فمفيش حاجة تانية بتتغيّر.
-- آمن تشغّله أكتر من مرة. الاختبار: supabase/test/0007_ban_enforcement.test.sql

create or replace function kitabi_submit_listing(
  p_title text, p_author text, p_category text, p_cond text, p_price int, p_descr text,
  p_thumb text, p_photo text, p_photo2 text,
  p_seller_name text, p_seller_phone text, p_seller_gov text, p_seller_address text
) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_phone text := regexp_replace(coalesce(p_seller_phone,''), '\s', '', 'g'); img_re text := '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$';
begin
  perform kitabi_assert_ok(); -- login + banned (نفس باقي دوال الكتابة في 0002)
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


create or replace function kitabi_place_order(
  p_name text, p_phone text, p_whatsapp text, p_gov text, p_address text, p_notes text, p_ids bigint[]
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_phone text := regexp_replace(coalesce(p_phone,''), '\s', '', 'g'); v_wa text := regexp_replace(coalesce(p_whatsapp,''), '\s', '', 'g');
        v_fee int; v_sub int; v_oid bigint; v_items jsonb; v_cnt int; v_ids bigint[];
begin
  perform kitabi_assert_ok(); -- login + banned (نفس باقي دوال الكتابة في 0002)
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


create or replace function kitabi_add_review(p_book text, p_rating int, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  perform kitabi_assert_ok(); -- login + banned (نفس باقي دوال الكتابة في 0002)
  if p_book !~ '^[fkl][0-9]{1,6}$' then raise exception 'book'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'rating'; end if;
  if (select count(*) from kitabi_reviews where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 20 then raise exception 'too_many'; end if;
  v_name := left(coalesce(nullif(auth.jwt()->'user_metadata'->>'full_name',''), nullif(auth.jwt()->'user_metadata'->>'name',''), nullif(split_part(coalesce(auth.jwt()->>'email',''),'@',1),''), 'قارئ'), 40);
  insert into kitabi_reviews (book_key, user_id, user_name, rating, body)
  values (p_book, auth.uid(), v_name, p_rating, nullif(left(trim(coalesce(p_body,'')),1000),''))
  on conflict (book_key, user_id) do update set rating = excluded.rating, body = excluded.body, user_name = excluded.user_name, created_at = now();
end $$;
