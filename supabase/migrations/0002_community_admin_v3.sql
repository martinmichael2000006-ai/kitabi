-- Migration 0002: البروفايل والرفوف والمجتمع والصلاحيات (supabase_v3.sql سابقًا)
-- منقول زي ما هو.

-- كتابي v3: ملف إضافي فوق supabase_setup.sql (الأساسي). شغّل الأساسي الأول (لو لسه)، وبعدين الملف ده كله.
-- آمن تشغّله أكتر من مرة. بيضيف: بروفايل + رفوف القراءة + المجتمع الحقيقي (بوستات/تعليقات/إعجابات) + أسعار المتجر
-- + صلاحيات الفريق + سجل النشاط + إعدادات الموقع + إحصائيات ومتابعة المستخدمين للأدمن.

-- ========== جداول جديدة ==========
create table if not exists kitabi_bans (
  user_id uuid primary key,
  reason text,
  until timestamptz,
  created_at timestamptz not null default now(),
  by_admin uuid
);

create table if not exists kitabi_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_email text,
  action text not null,
  target text,
  meta jsonb
);
create index if not exists kitabi_audit_idx on kitabi_audit (id desc);

create table if not exists kitabi_settings (
  k text primary key check (k ~ '^[a-z_]{1,40}$'),
  v jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists kitabi_profiles (
  user_id uuid primary key,
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio text check (char_length(bio) <= 300),
  city text check (char_length(city) <= 60),
  quote text check (char_length(quote) <= 160),
  avatar text,
  goal int check (goal between 0 and 1000),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists kitabi_shelf (
  user_id uuid not null,
  book_key text not null check (book_key ~ '^[fkl][0-9]{1,6}$'),
  shelf text not null check (shelf in ('fav','read','want','reading')),
  added_at timestamptz not null default now(),
  primary key (user_id, book_key, shelf)
);
create index if not exists kitabi_shelf_user_idx on kitabi_shelf (user_id, added_at desc);

create table if not exists kitabi_posts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  user_id uuid not null,
  user_name text not null,
  book_key text check (book_key is null or book_key ~ '^[fkl][0-9]{1,6}$'),
  book_title text not null check (char_length(book_title) between 1 and 200),
  rating int not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 10 and 2000),
  status text not null default 'ok' check (status in ('ok','hidden'))
);
create index if not exists kitabi_posts_idx on kitabi_posts (status, id desc);
create index if not exists kitabi_posts_user_idx on kitabi_posts (user_id, id desc);

create table if not exists kitabi_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references kitabi_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  user_id uuid not null,
  user_name text not null,
  body text not null check (char_length(body) between 1 and 500),
  status text not null default 'ok' check (status in ('ok','hidden'))
);
create index if not exists kitabi_comments_post_idx on kitabi_comments (post_id, id);

create table if not exists kitabi_likes (
  post_id bigint not null references kitabi_posts(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists kitabi_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reporter uuid not null,
  kind text not null check (kind in ('post','comment','review')),
  target_id bigint not null,
  reason text check (char_length(reason) <= 200),
  status text not null default 'open' check (status in ('open','done')),
  unique (reporter, kind, target_id)
);

create table if not exists kitabi_store (
  id bigint generated always as identity primary key,
  ref text not null unique check (ref ~ '^[A-Za-z0-9]{1,20}$'),
  custom boolean not null default false,
  title text,
  author text,
  category text check (category is null or category in ('nov','self','sci','study','kids','hist','faith','other')),
  price int check (price is null or price between 0 and 100000),
  in_stock boolean not null default true,
  hidden boolean not null default false,
  thumb text,
  updated_at timestamptz not null default now()
);

-- أعمدة جديدة في جداول موجودة
alter table kitabi_admins add column if not exists role text not null default 'owner';
alter table kitabi_admins add column if not exists perms text[] not null default '{}';
alter table kitabi_admins add column if not exists created_at timestamptz not null default now();
alter table kitabi_admins drop constraint if exists kitabi_admins_role_chk;
alter table kitabi_admins add constraint kitabi_admins_role_chk check (role in ('owner','admin','moderator','orders','catalog'));
alter table kitabi_orders add column if not exists admin_note text;

-- ========== الأمان (RLS) ==========
alter table kitabi_bans enable row level security;
alter table kitabi_audit enable row level security;
alter table kitabi_settings enable row level security;
alter table kitabi_profiles enable row level security;
alter table kitabi_shelf enable row level security;
alter table kitabi_posts enable row level security;
alter table kitabi_comments enable row level security;
alter table kitabi_likes enable row level security;
alter table kitabi_reports enable row level security;
alter table kitabi_store enable row level security;

revoke all on kitabi_bans, kitabi_audit, kitabi_settings, kitabi_profiles, kitabi_shelf, kitabi_posts, kitabi_comments, kitabi_likes, kitabi_reports, kitabi_store from anon, authenticated;

-- قراءة عامة: إعدادات الموقع + المتجر + البروفايلات العامة + الرفوف العامة
drop policy if exists set_read on kitabi_settings;
create policy set_read on kitabi_settings for select to anon, authenticated using (true);
grant select on kitabi_settings to anon, authenticated;

drop policy if exists store_read on kitabi_store;
create policy store_read on kitabi_store for select to anon, authenticated using (true);
grant select (id, ref, custom, title, author, category, price, in_stock, hidden, thumb, updated_at) on kitabi_store to anon, authenticated;

drop policy if exists prof_read on kitabi_profiles;
create policy prof_read on kitabi_profiles for select to anon, authenticated using (is_public or user_id = auth.uid());
grant select (user_id, display_name, bio, city, quote, avatar, goal, is_public, created_at) on kitabi_profiles to anon, authenticated;

drop policy if exists shelf_read on kitabi_shelf;
create policy shelf_read on kitabi_shelf for select to anon, authenticated
  using (user_id = auth.uid() or exists (select 1 from kitabi_profiles p where p.user_id = kitabi_shelf.user_id and p.is_public));
grant select on kitabi_shelf to anon, authenticated;
-- باقي الجداول (بوستات/تعليقات/إعجابات/بلاغات/حظر/سجل): من خلال الدوال بس.

-- حد أقصى لعدد صفوف بيانات المستخدم (حماية من الإساءة)
create or replace function kitabi_ud_cap() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from kitabi_userdata u where u.user_id = new.user_id and u.k = new.k) then return new; end if;
  if (select count(*) from kitabi_userdata u where u.user_id = new.user_id) >= 400 then raise exception 'limit'; end if;
  return new;
end $$;
drop trigger if exists kitabi_ud_cap_t on kitabi_userdata;
create trigger kitabi_ud_cap_t before insert on kitabi_userdata for each row execute function kitabi_ud_cap();

-- ========== دوال مساعدة داخلية ==========
create or replace function kitabi_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from kitabi_admins a where a.user_id = auth.uid() and (a.role = 'owner' or p = any (a.perms)));
$$;

create or replace function kitabi_log(p_action text, p_target text default null, p_meta jsonb default null) returns void
language sql security definer set search_path = public as $$
  insert into kitabi_audit (actor, actor_email, action, target, meta)
  values (auth.uid(), (select u.email from auth.users u where u.id = auth.uid()), p_action, p_target, p_meta);
$$;

create or replace function kitabi_assert_ok() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if exists (select 1 from kitabi_bans b where b.user_id = auth.uid() and (b.until is null or b.until > now())) then raise exception 'banned'; end if;
end $$;

create or replace function kitabi_uname() returns text
language sql stable security definer set search_path = public as $$
  select left(coalesce(
    (select p.display_name from kitabi_profiles p where p.user_id = auth.uid()),
    nullif(auth.jwt()->'user_metadata'->>'full_name',''),
    nullif(auth.jwt()->'user_metadata'->>'name',''),
    nullif(split_part(coalesce(auth.jwt()->>'email',''),'@',1),''),
    'قارئ'), 40);
$$;

-- من أنا (بيرجّع الدور والصلاحيات)
create or replace function kitabi_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', auth.uid(),
    'is_admin', kitabi_is_admin(),
    'role', (select a.role from kitabi_admins a where a.user_id = auth.uid()),
    'perms', (select case when a.role = 'owner' then to_jsonb(array['orders','listings','catalog','community','reviews','users','settings','team','audit']) else to_jsonb(a.perms) end from kitabi_admins a where a.user_id = auth.uid()),
    'banned', exists (select 1 from kitabi_bans b where b.user_id = auth.uid() and (b.until is null or b.until > now())));
$$;

-- ========== البروفايل والرفوف ==========
create or replace function kitabi_profile_save(p_name text, p_bio text, p_city text, p_quote text, p_avatar text, p_goal int, p_public boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text := left(trim(coalesce(p_name,'')), 40);
begin
  perform kitabi_assert_ok();
  if char_length(v_name) < 1 then raise exception 'name'; end if;
  if p_avatar is not null and p_avatar <> '' and (p_avatar !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or char_length(p_avatar) > 60000) then raise exception 'photo'; end if;
  if p_goal is not null and (p_goal < 0 or p_goal > 1000) then raise exception 'limit'; end if;
  insert into kitabi_profiles (user_id, display_name, bio, city, quote, avatar, goal, is_public, updated_at)
  values (auth.uid(), v_name, nullif(left(trim(coalesce(p_bio,'')),300),''), nullif(left(trim(coalesce(p_city,'')),60),''), nullif(left(trim(coalesce(p_quote,'')),160),''),
          nullif(p_avatar,''), p_goal, coalesce(p_public, true), now())
  on conflict (user_id) do update set display_name = excluded.display_name, bio = excluded.bio, city = excluded.city, quote = excluded.quote,
    avatar = excluded.avatar, goal = excluded.goal, is_public = excluded.is_public, updated_at = now();
end $$;

create or replace function kitabi_profile_get(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_p kitabi_profiles; v_self boolean := (p_uid = auth.uid());
begin
  select * into v_p from kitabi_profiles where user_id = p_uid;
  if not found then return jsonb_build_object('exists', false, 'self', v_self); end if;
  if not v_p.is_public and not v_self then
    return jsonb_build_object('exists', true, 'private', true, 'name', v_p.display_name, 'avatar', v_p.avatar);
  end if;
  return jsonb_build_object('exists', true, 'self', v_self, 'id', v_p.user_id, 'name', v_p.display_name, 'bio', v_p.bio, 'city', v_p.city,
    'quote', v_p.quote, 'avatar', v_p.avatar, 'goal', v_p.goal, 'public', v_p.is_public, 'since', v_p.created_at,
    'shelves', (select coalesce(jsonb_object_agg(s.shelf, s.keys), '{}'::jsonb) from (select shelf, jsonb_agg(book_key order by added_at desc) as keys from kitabi_shelf where user_id = p_uid group by shelf) s),
    'posts', (select count(*) from kitabi_posts where user_id = p_uid and status = 'ok'),
    'reviews', (select count(*) from kitabi_reviews where user_id = p_uid));
end $$;

create or replace function kitabi_avatars(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(p.user_id::text, jsonb_build_object('name', p.display_name, 'avatar', p.avatar, 'public', p.is_public)), '{}'::jsonb)
  from kitabi_profiles p where p.user_id = any (p_ids[1:60]);
$$;

create or replace function kitabi_my_shelves() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(s.shelf, s.keys), '{}'::jsonb)
  from (select shelf, jsonb_agg(book_key order by added_at desc) as keys from kitabi_shelf where user_id = auth.uid() group by shelf) s;
$$;

create or replace function kitabi_shelf_set(p_book text, p_shelf text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform kitabi_assert_ok();
  if p_book is null or p_book !~ '^[fkl][0-9]{1,6}$' then raise exception 'book'; end if;
  if p_shelf is null or p_shelf not in ('fav','read','want','reading') then raise exception 'status'; end if;
  if p_on then
    if (select count(*) from kitabi_shelf where user_id = auth.uid()) >= 800 then raise exception 'limit'; end if;
    insert into kitabi_shelf (user_id, book_key, shelf) values (auth.uid(), p_book, p_shelf) on conflict do nothing;
    if p_shelf = 'read' then delete from kitabi_shelf where user_id = auth.uid() and book_key = p_book and shelf in ('want','reading'); end if;
    if p_shelf = 'reading' then delete from kitabi_shelf where user_id = auth.uid() and book_key = p_book and shelf = 'want'; end if;
  else
    delete from kitabi_shelf where user_id = auth.uid() and book_key = p_book and shelf = p_shelf;
  end if;
end $$;

-- ========== المجتمع ==========
create or replace function kitabi_post_create(p_title text, p_book text, p_rating int, p_body text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform kitabi_assert_ok();
  if p_book = '' then p_book := null; end if;
  if p_title is null or char_length(trim(p_title)) < 1 then raise exception 'title'; end if;
  if p_body is null or char_length(trim(p_body)) < 10 then raise exception 'body'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'rating'; end if;
  if p_book is not null and p_book !~ '^[fkl][0-9]{1,6}$' then raise exception 'book'; end if;
  if (select count(*) from kitabi_posts where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then raise exception 'too_many'; end if;
  insert into kitabi_posts (user_id, user_name, book_key, book_title, rating, body)
  values (auth.uid(), kitabi_uname(), p_book, left(trim(p_title),200), p_rating, left(trim(p_body),2000))
  returning id into v_id;
  return v_id;
end $$;

create or replace function kitabi_post_edit(p_id bigint, p_body text, p_rating int default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform kitabi_assert_ok();
  if p_body is null or char_length(trim(p_body)) < 10 then raise exception 'body'; end if;
  if p_rating is not null and (p_rating < 1 or p_rating > 5) then raise exception 'rating'; end if;
  update kitabi_posts set body = left(trim(p_body),2000), rating = coalesce(p_rating, rating), edited_at = now()
  where id = p_id and user_id = auth.uid() and status = 'ok';
  if not found then raise exception 'forbidden'; end if;
end $$;

create or replace function kitabi_post_delete(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_mine boolean;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  select (user_id = auth.uid()) into v_mine from kitabi_posts where id = p_id;
  if not found then raise exception 'not_found'; end if;
  if not v_mine and not kitabi_perm('community') then raise exception 'forbidden'; end if;
  delete from kitabi_posts where id = p_id;
  if not v_mine then perform kitabi_log('post_delete', p_id::text, null); end if;
end $$;

create or replace function kitabi_feed(p_sort text default 'new', p_q text default null, p_book text default null, p_user uuid default null, p_limit int default 20, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_q text := nullif(lower(trim(replace(replace(coalesce(p_q,''),'%',''),'_',''))),''); v_res jsonb;
begin
  select coalesce(jsonb_agg(x.j order by x.ord1 desc, x.id desc), '[]'::jsonb) into v_res from (
    select p.id,
      (case when p_sort = 'top' then (select count(*) from kitabi_likes l where l.post_id = p.id) else 0 end) as ord1,
      jsonb_build_object(
        'id', p.id, 'created_at', p.created_at, 'edited', (p.edited_at is not null), 'user_id', p.user_id,
        'name', coalesce((select pr.display_name from kitabi_profiles pr where pr.user_id = p.user_id), p.user_name),
        'book_key', p.book_key, 'title', p.book_title, 'rating', p.rating, 'body', p.body,
        'likes', (select count(*) from kitabi_likes l where l.post_id = p.id),
        'comments', (select count(*) from kitabi_comments c where c.post_id = p.id and c.status = 'ok'),
        'liked', exists (select 1 from kitabi_likes l where l.post_id = p.id and l.user_id = auth.uid()),
        'verified', exists (select 1 from kitabi_orders o where o.user_id = p.user_id and o.status = 'delivered' and position(lower(p.book_title) in lower(o.items::text)) > 0)
      ) as j
    from kitabi_posts p
    where p.status = 'ok'
      and (v_q is null or lower(p.book_title) like '%' || v_q || '%' or lower(p.user_name) like '%' || v_q || '%')
      and (p_book is null or p.book_key = p_book)
      and (p_user is null or p.user_id = p_user)
    order by ord1 desc, p.id desc
    limit least(greatest(coalesce(p_limit,20),1),50) offset greatest(coalesce(p_offset,0),0)
  ) x;
  return v_res;
end $$;

create or replace function kitabi_feed_side() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'books', (select coalesce(jsonb_agg(to_jsonb(b) order by b.score desc), '[]'::jsonb) from (
        select p.book_title as title, max(p.book_key) as book_key, count(*)::int as posts,
               (count(*) * 2 + coalesce(sum(lk.c), 0))::int as score
        from kitabi_posts p
        left join (select post_id, count(*) as c from kitabi_likes group by post_id) lk on lk.post_id = p.id
        where p.status = 'ok' and p.created_at > now() - interval '90 days'
        group by p.book_title order by score desc limit 5) b),
    'readers', (select coalesce(jsonb_agg(to_jsonb(r) order by r.posts desc), '[]'::jsonb) from (
        select p.user_id, max(coalesce((select pr.display_name from kitabi_profiles pr where pr.user_id = p.user_id), p.user_name)) as name, count(*)::int as posts
        from kitabi_posts p where p.status = 'ok' and p.created_at > now() - interval '90 days'
        group by p.user_id order by posts desc limit 5) r));
$$;

create or replace function kitabi_comments_list(p_post bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'created_at', c.created_at, 'user_id', c.user_id,
    'name', coalesce((select pr.display_name from kitabi_profiles pr where pr.user_id = c.user_id), c.user_name),
    'body', c.body, 'mine', (c.user_id = auth.uid())) order by c.id), '[]'::jsonb)
  from (select * from kitabi_comments where post_id = p_post and status = 'ok' order by id limit 200) c
  where exists (select 1 from kitabi_posts p where p.id = p_post and p.status = 'ok');
$$;

create or replace function kitabi_comment_add(p_post bigint, p_body text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_body text := left(trim(coalesce(p_body,'')), 500);
begin
  perform kitabi_assert_ok();
  if char_length(v_body) < 1 then raise exception 'body'; end if;
  if not exists (select 1 from kitabi_posts where id = p_post and status = 'ok') then raise exception 'not_found'; end if;
  if (select count(*) from kitabi_comments where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then raise exception 'too_many'; end if;
  if exists (select 1 from kitabi_comments where user_id = auth.uid() and post_id = p_post and body = v_body and created_at > now() - interval '10 minutes') then raise exception 'too_many'; end if;
  insert into kitabi_comments (post_id, user_id, user_name, body) values (p_post, auth.uid(), kitabi_uname(), v_body) returning id into v_id;
  return v_id;
end $$;

create or replace function kitabi_comment_delete(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_c kitabi_comments; v_owner uuid;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  select * into v_c from kitabi_comments where id = p_id;
  if not found then raise exception 'not_found'; end if;
  select user_id into v_owner from kitabi_posts where id = v_c.post_id;
  if v_c.user_id <> auth.uid() and v_owner is distinct from auth.uid() and not kitabi_perm('community') then raise exception 'forbidden'; end if;
  delete from kitabi_comments where id = p_id;
  if v_c.user_id <> auth.uid() and kitabi_perm('community') then perform kitabi_log('comment_delete', p_id::text, null); end if;
end $$;

create or replace function kitabi_like_toggle(p_post bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_owner uuid; v_liked boolean;
begin
  perform kitabi_assert_ok();
  select user_id into v_owner from kitabi_posts where id = p_post and status = 'ok';
  if not found then raise exception 'not_found'; end if;
  if v_owner = auth.uid() then raise exception 'self_like'; end if;
  if exists (select 1 from kitabi_likes where post_id = p_post and user_id = auth.uid()) then
    delete from kitabi_likes where post_id = p_post and user_id = auth.uid();
    v_liked := false;
  else
    if (select count(*) from kitabi_likes where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 120 then raise exception 'too_many'; end if;
    insert into kitabi_likes (post_id, user_id) values (p_post, auth.uid());
    v_liked := true;
  end if;
  return jsonb_build_object('liked', v_liked, 'likes', (select count(*) from kitabi_likes where post_id = p_post));
end $$;

create or replace function kitabi_report(p_kind text, p_id bigint, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform kitabi_assert_ok();
  if p_kind is null or p_kind not in ('post','comment','review') then raise exception 'status'; end if;
  if (select count(*) from kitabi_reports where reporter = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'too_many'; end if;
  insert into kitabi_reports (reporter, kind, target_id, reason) values (auth.uid(), p_kind, p_id, nullif(left(trim(coalesce(p_reason,'')),200),''))
  on conflict (reporter, kind, target_id) do nothing;
end $$;

-- مسح بياناتي من المجتمع والبروفايل (الطلبات بتفضل للمحاسبة)
create or replace function kitabi_delete_my_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login'; end if;
  delete from kitabi_posts where user_id = auth.uid();
  delete from kitabi_comments where user_id = auth.uid();
  delete from kitabi_likes where user_id = auth.uid();
  delete from kitabi_reviews where user_id = auth.uid();
  delete from kitabi_reports where reporter = auth.uid();
  delete from kitabi_shelf where user_id = auth.uid();
  delete from kitabi_profiles where user_id = auth.uid();
  delete from kitabi_userdata where user_id = auth.uid();
end $$;

-- ========== المتجر: طلب كتاب بسعر الكتالوج ==========
drop function if exists kitabi_request_book(text,text,text,text,text,text,text,text,text);
create or replace function kitabi_request_book(
  p_title text, p_author text, p_ref text, p_name text, p_phone text, p_whatsapp text, p_gov text, p_address text, p_notes text, p_isbn text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_phone text := regexp_replace(coalesce(p_phone,''), '\s', '', 'g'); v_wa text := regexp_replace(coalesce(p_whatsapp,''), '\s', '', 'g');
        v_fee int; v_oid bigint; v_price int; v_stock boolean; v_sub int;
begin
  perform kitabi_assert_ok();
  if p_title is null or char_length(trim(p_title)) < 1 then raise exception 'title'; end if;
  if p_name is null or char_length(trim(p_name)) < 2 then raise exception 'name'; end if;
  if v_phone !~ '^[0-9+]{8,15}$' then raise exception 'phone'; end if;
  if v_wa !~ '^[0-9+]{8,15}$' then raise exception 'whatsapp'; end if;
  if p_address is null or char_length(trim(p_address)) < 8 then raise exception 'address'; end if;
  select fee into v_fee from kitabi_shipping where gov = p_gov;
  if v_fee is null then raise exception 'gov'; end if;
  if (select count(*) from kitabi_orders where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 8 then raise exception 'too_many'; end if;
  if p_isbn is not null and p_isbn <> '' then
    select s.price, s.in_stock into v_price, v_stock from kitabi_store s where s.ref = p_isbn and s.hidden = false;
    if found and v_stock = false then raise exception 'unavailable'; end if;
  end if;
  v_sub := coalesce(v_price, 0);
  insert into kitabi_orders (user_id, kind, name, phone, whatsapp, gov, address, notes, subtotal, ship_fee, total, items)
  values (auth.uid(), 'request', left(trim(p_name),80), v_phone, v_wa, p_gov, left(trim(p_address),300), nullif(left(trim(coalesce(p_notes,'')),300),''), v_sub, v_fee, v_sub + v_fee,
          jsonb_build_array(jsonb_build_object('title', left(trim(p_title),200), 'author', left(coalesce(p_author,''),200), 'ref', left(coalesce(p_ref,''),40), 'price', v_price)))
  returning id into v_oid;
  return jsonb_build_object('order_id', v_oid, 'ship_fee', v_fee, 'price', v_price, 'total', v_sub + v_fee);
end $$;

-- ========== دوال الأدمن (كل واحدة بتتحقق من الصلاحية المناسبة) ==========
create or replace function kitabi_admin_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'orders', case when kitabi_perm('orders') then (select coalesce(jsonb_agg(to_jsonb(o) order by o.id desc), '[]'::jsonb) from (select * from kitabi_orders order by id desc limit 500) o) else '[]'::jsonb end,
    'listings', case when kitabi_perm('listings') then (select coalesce(jsonb_agg((to_jsonb(l) - 'photo' - 'photo2') order by l.id desc), '[]'::jsonb) from (select * from kitabi_listings order by id desc limit 500) l) else '[]'::jsonb end
  );
end $$;

create or replace function kitabi_admin_photos(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_perm('listings') then raise exception 'forbidden'; end if;
  return (select jsonb_build_object('photo', photo, 'photo2', photo2) from kitabi_listings where id = p_id);
end $$;

create or replace function kitabi_admin_order_update(p_id bigint, p_status text, p_price int default null) returns void
language plpgsql security definer set search_path = public as $$
declare o kitabi_orders;
begin
  if not kitabi_perm('orders') then raise exception 'forbidden'; end if;
  select * into o from kitabi_orders where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if o.status in ('delivered','cancelled') then raise exception 'final'; end if;
  if p_status is not null and p_status not in ('new','confirmed','shipped','delivered','cancelled') then raise exception 'status'; end if;
  if p_price is not null then
    if o.kind <> 'request' or p_price < 0 or p_price > 1000000 then raise exception 'price'; end if;
    update kitabi_orders set subtotal = p_price, total = p_price + ship_fee,
      items = (select jsonb_agg(i || jsonb_build_object('price', p_price)) from jsonb_array_elements(items) i) where id = p_id;
    perform kitabi_log('order_price', p_id::text, jsonb_build_object('price', p_price));
  end if;
  if p_status is not null then
    update kitabi_orders set status = p_status, updated_at = now() where id = p_id;
    if p_status = 'delivered' then update kitabi_listings set status = 'sold' where order_id = p_id;
    elsif p_status = 'cancelled' then update kitabi_listings set status = 'approved', order_id = null where order_id = p_id; end if;
    perform kitabi_log('order_status', p_id::text, jsonb_build_object('status', p_status));
  else
    update kitabi_orders set updated_at = now() where id = p_id;
  end if;
end $$;

create or replace function kitabi_admin_order_note(p_id bigint, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('orders') then raise exception 'forbidden'; end if;
  update kitabi_orders set admin_note = nullif(left(trim(coalesce(p_note,'')),500),'') where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

create or replace function kitabi_admin_listing_update(p_id bigint, p_status text default null, p_picked boolean default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('listings') then raise exception 'forbidden'; end if;
  if p_status is not null and p_status not in ('pending','approved','rejected') then raise exception 'status'; end if;
  update kitabi_listings set status = coalesce(p_status, status), picked_up = coalesce(p_picked, picked_up)
  where id = p_id and (p_status is null or status in ('pending','approved','rejected'));
  if p_status is not null then perform kitabi_log('listing_status', p_id::text, jsonb_build_object('status', p_status)); end if;
end $$;

create or replace function kitabi_admin_listing_edit(p_id bigint, p_title text, p_author text, p_price int, p_category text, p_cond text, p_descr text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('listings') then raise exception 'forbidden'; end if;
  if p_title is null or char_length(trim(p_title)) < 1 then raise exception 'title'; end if;
  if p_price is null or p_price < 1 or p_price > 100000 then raise exception 'price'; end if;
  if p_category not in ('nov','self','sci','study','kids','hist','faith','other') then raise exception 'book'; end if;
  if p_cond not in ('new','used') then raise exception 'cond'; end if;
  update kitabi_listings set title = left(trim(p_title),200), author = nullif(left(trim(coalesce(p_author,'')),200),''), price = p_price,
    category = p_category, cond = p_cond, descr = nullif(left(trim(coalesce(p_descr,'')),1000),'')
  where id = p_id and status <> 'sold';
  if not found then raise exception 'not_found'; end if;
  perform kitabi_log('listing_edit', p_id::text, jsonb_build_object('price', p_price));
end $$;

create or replace function kitabi_admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'orders_by_status', (select coalesce(jsonb_object_agg(s.status, s.c), '{}'::jsonb) from (select status, count(*)::int as c from kitabi_orders group by status) s),
    'revenue', (select coalesce(sum(subtotal),0) from kitabi_orders where status = 'delivered'),
    'revenue_30', (select coalesce(sum(subtotal),0) from kitabi_orders where status = 'delivered' and updated_at > now() - interval '30 days'),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('d', g.d::date, 'n', coalesce(o.c,0)) order by g.d), '[]'::jsonb)
              from generate_series(current_date - 13, current_date, interval '1 day') as g(d)
              left join (select created_at::date as dd, count(*)::int as c from kitabi_orders where created_at > current_date - 14 group by 1) o on o.dd = g.d::date),
    'users', (select count(*) from auth.users),
    'users_7', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'listings_pending', (select count(*) from kitabi_listings where status = 'pending'),
    'listings_approved', (select count(*) from kitabi_listings where status = 'approved'),
    'posts', (select count(*) from kitabi_posts where status = 'ok'),
    'comments', (select count(*) from kitabi_comments where status = 'ok'),
    'reviews', (select count(*) from kitabi_reviews),
    'reports_open', (select count(*) from kitabi_reports where status = 'open')
  );
end $$;

create or replace function kitabi_admin_users(p_q text default null, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_q text := nullif(lower(trim(replace(replace(coalesce(p_q,''),'%',''),'_',''))),'');
begin
  if not kitabi_perm('users') then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select u.id, u.email, u.created_at, u.last_sign_in_at,
      coalesce(u.raw_app_meta_data->>'provider', 'email') as provider,
      coalesce(nullif(u.raw_user_meta_data->>'full_name',''), nullif(u.raw_user_meta_data->>'name',''), '') as name,
      (select count(*) from kitabi_orders o where o.user_id = u.id)::int as orders,
      (select count(*) from kitabi_posts p where p.user_id = u.id)::int as posts,
      exists (select 1 from kitabi_bans b where b.user_id = u.id and (b.until is null or b.until > now())) as banned,
      (select a.role from kitabi_admins a where a.user_id = u.id) as role
    from auth.users u
    where v_q is null or lower(coalesce(u.email,'')) like '%' || v_q || '%' or lower(coalesce(u.raw_user_meta_data->>'full_name','')) like '%' || v_q || '%'
    order by u.created_at desc
    limit least(greatest(coalesce(p_limit,50),1),200) offset greatest(coalesce(p_offset,0),0)) x);
end $$;

create or replace function kitabi_admin_ban(p_user uuid, p_reason text default null, p_days int default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('users') then raise exception 'forbidden'; end if;
  if exists (select 1 from kitabi_admins where user_id = p_user) then raise exception 'forbidden'; end if;
  insert into kitabi_bans (user_id, reason, until, by_admin)
  values (p_user, nullif(left(trim(coalesce(p_reason,'')),200),''), case when p_days is null then null else now() + (least(greatest(p_days,1),3650) || ' days')::interval end, auth.uid())
  on conflict (user_id) do update set reason = excluded.reason, until = excluded.until, by_admin = excluded.by_admin, created_at = now();
  perform kitabi_log('ban', p_user::text, jsonb_build_object('reason', p_reason, 'days', p_days));
end $$;

create or replace function kitabi_admin_unban(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('users') then raise exception 'forbidden'; end if;
  delete from kitabi_bans where user_id = p_user;
  perform kitabi_log('unban', p_user::text, null);
end $$;

create or replace function kitabi_admin_team() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_perm('team') then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'email', u.email, 'role', a.role, 'perms', a.perms, 'created_at', a.created_at) order by a.created_at), '[]'::jsonb)
          from kitabi_admins a left join auth.users u on u.id = a.user_id);
end $$;

create or replace function kitabi_admin_team_set(p_email text, p_role text, p_perms text[] default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_perms text[];
begin
  if not kitabi_perm('team') then raise exception 'forbidden'; end if;
  if p_role is null or p_role not in ('owner','admin','moderator','orders','catalog') then raise exception 'role'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(coalesce(p_email,'')));
  if v_uid is null then raise exception 'not_found'; end if;
  v_perms := case
    when p_role = 'owner' then '{}'::text[]
    when p_perms is not null then p_perms
    when p_role = 'admin' then array['orders','listings','catalog','community','reviews','users','settings','audit']
    when p_role = 'moderator' then array['community','reviews']
    when p_role = 'orders' then array['orders','listings']
    else array['catalog'] end;
  if exists (select 1 from unnest(v_perms) x where x not in ('orders','listings','catalog','community','reviews','users','settings','audit')) then raise exception 'perm'; end if;
  insert into kitabi_admins (user_id, role, perms) values (v_uid, p_role, v_perms)
  on conflict (user_id) do update set role = excluded.role, perms = excluded.perms;
  if not exists (select 1 from kitabi_admins where role = 'owner') then raise exception 'forbidden'; end if;
  perform kitabi_log('team_set', lower(trim(p_email)), jsonb_build_object('role', p_role, 'perms', v_perms));
end $$;

create or replace function kitabi_admin_team_remove(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('team') then raise exception 'forbidden'; end if;
  delete from kitabi_admins where user_id = p_user;
  if not exists (select 1 from kitabi_admins where role = 'owner') then raise exception 'forbidden'; end if;
  perform kitabi_log('team_remove', p_user::text, null);
end $$;

create or replace function kitabi_admin_audit(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_perm('audit') then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(a) order by a.id desc), '[]'::jsonb) from (select * from kitabi_audit order by id desc limit least(greatest(coalesce(p_limit,100),1),500)) a);
end $$;

create or replace function kitabi_admin_setting_set(p_k text, p_v jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('settings') then raise exception 'forbidden'; end if;
  if p_k is null or p_k !~ '^[a-z_]{1,40}$' or p_v is null or pg_column_size(p_v) > 4000 then raise exception 'body'; end if;
  insert into kitabi_settings (k, v) values (p_k, p_v) on conflict (k) do update set v = excluded.v, updated_at = now();
  perform kitabi_log('setting', p_k, p_v);
end $$;

create or replace function kitabi_admin_shipping_set(p_gov text, p_fee int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('settings') then raise exception 'forbidden'; end if;
  if p_fee is null or p_fee < 0 or p_fee > 1000 then raise exception 'price'; end if;
  update kitabi_shipping set fee = p_fee where gov = p_gov;
  if not found then raise exception 'gov'; end if;
  perform kitabi_log('shipping', p_gov, jsonb_build_object('fee', p_fee));
end $$;

create or replace function kitabi_admin_reviews(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_perm('reviews') then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc), '[]'::jsonb) from (select id, created_at, book_key, user_id, user_name, rating, body from kitabi_reviews order by id desc limit least(greatest(coalesce(p_limit,100),1),300)) r);
end $$;

create or replace function kitabi_admin_moderation() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_perm('community') then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'reports', (select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc), '[]'::jsonb) from (
        select rp.id, rp.created_at, rp.kind, rp.target_id, rp.reason,
               case rp.kind when 'post' then (select left(p.body, 300) from kitabi_posts p where p.id = rp.target_id)
                            when 'comment' then (select left(c.body, 300) from kitabi_comments c where c.id = rp.target_id)
                            else (select left(coalesce(v.body,''), 300) from kitabi_reviews v where v.id = rp.target_id) end as snippet,
               case rp.kind when 'post' then (select p.user_name from kitabi_posts p where p.id = rp.target_id)
                            when 'comment' then (select c.user_name from kitabi_comments c where c.id = rp.target_id)
                            else (select v.user_name from kitabi_reviews v where v.id = rp.target_id) end as author
        from kitabi_reports rp where rp.status = 'open' order by rp.id desc limit 100) r),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) order by p.id desc), '[]'::jsonb) from (
        select id, created_at, user_name, book_title, rating, left(body, 300) as body, status,
               (select count(*) from kitabi_likes l where l.post_id = kitabi_posts.id)::int as likes,
               (select count(*) from kitabi_comments c where c.post_id = kitabi_posts.id)::int as comments
        from kitabi_posts order by id desc limit 100) p),
    'comments', (select coalesce(jsonb_agg(to_jsonb(c) order by c.id desc), '[]'::jsonb) from (
        select id, post_id, created_at, user_name, left(body, 300) as body, status from kitabi_comments order by id desc limit 100) c)
  );
end $$;

create or replace function kitabi_admin_post_set(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('community') then raise exception 'forbidden'; end if;
  if p_status not in ('ok','hidden') then raise exception 'status'; end if;
  update kitabi_posts set status = p_status where id = p_id;
  perform kitabi_log('post_' || p_status, p_id::text, null);
end $$;

create or replace function kitabi_admin_comment_set(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('community') then raise exception 'forbidden'; end if;
  if p_status not in ('ok','hidden') then raise exception 'status'; end if;
  update kitabi_comments set status = p_status where id = p_id;
  perform kitabi_log('comment_' || p_status, p_id::text, null);
end $$;

create or replace function kitabi_admin_report_done(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('community') then raise exception 'forbidden'; end if;
  update kitabi_reports set status = 'done' where id = p_id;
end $$;

-- المتجر (أسعار الكتب اللي الموقع بيبيعها)
create or replace function kitabi_admin_store_set(p_ref text, p_price int, p_in_stock boolean, p_hidden boolean, p_clear_price boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('catalog') then raise exception 'forbidden'; end if;
  if p_ref is null or p_ref !~ '^[A-Za-z0-9]{1,20}$' then raise exception 'book'; end if;
  if p_price is not null and (p_price < 0 or p_price > 100000) then raise exception 'price'; end if;
  insert into kitabi_store (ref, price, in_stock, hidden) values (p_ref, p_price, coalesce(p_in_stock, true), coalesce(p_hidden, false))
  on conflict (ref) do update set
    price = case when p_clear_price then null else coalesce(p_price, kitabi_store.price) end,
    in_stock = coalesce(p_in_stock, kitabi_store.in_stock),
    hidden = coalesce(p_hidden, kitabi_store.hidden),
    updated_at = now();
  perform kitabi_log('store_set', p_ref, jsonb_build_object('price', p_price, 'in_stock', p_in_stock, 'hidden', p_hidden));
end $$;

create or replace function kitabi_admin_store_bulk(p_refs text[], p_price int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('catalog') then raise exception 'forbidden'; end if;
  if p_price is null or p_price < 0 or p_price > 100000 then raise exception 'price'; end if;
  if p_refs is null or array_length(p_refs, 1) is null or array_length(p_refs, 1) > 300 then raise exception 'limit'; end if;
  insert into kitabi_store (ref, price)
  select distinct r, p_price from unnest(p_refs) r where r ~ '^[0-9]{9}[0-9X]$'
  on conflict (ref) do update set price = excluded.price, updated_at = now();
  perform kitabi_log('store_bulk', array_length(p_refs, 1)::text, jsonb_build_object('price', p_price));
end $$;

create or replace function kitabi_admin_store_add(p_title text, p_author text, p_category text, p_price int, p_thumb text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not kitabi_perm('catalog') then raise exception 'forbidden'; end if;
  if p_title is null or char_length(trim(p_title)) < 1 then raise exception 'title'; end if;
  if p_category not in ('nov','self','sci','study','kids','hist','faith','other') then raise exception 'book'; end if;
  if p_price is not null and (p_price < 0 or p_price > 100000) then raise exception 'price'; end if;
  if p_thumb is not null and p_thumb <> '' and (p_thumb !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or char_length(p_thumb) > 120000) then raise exception 'photo'; end if;
  insert into kitabi_store (ref, custom, title, author, category, price, thumb)
  values ('c' || substr(md5(random()::text || clock_timestamp()::text), 1, 12), true, left(trim(p_title),200), nullif(left(trim(coalesce(p_author,'')),200),''), p_category, p_price, nullif(p_thumb,''))
  returning id into v_id;
  update kitabi_store set ref = 'c' || v_id where id = v_id;
  perform kitabi_log('store_add', v_id::text, jsonb_build_object('title', p_title));
  return v_id;
end $$;

create or replace function kitabi_admin_store_edit(p_id bigint, p_title text, p_author text, p_category text, p_price int, p_thumb text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('catalog') then raise exception 'forbidden'; end if;
  if p_title is null or char_length(trim(p_title)) < 1 then raise exception 'title'; end if;
  if p_category not in ('nov','self','sci','study','kids','hist','faith','other') then raise exception 'book'; end if;
  if p_price is not null and (p_price < 0 or p_price > 100000) then raise exception 'price'; end if;
  if p_thumb is not null and p_thumb <> '' and (p_thumb !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or char_length(p_thumb) > 120000) then raise exception 'photo'; end if;
  update kitabi_store set title = left(trim(p_title),200), author = nullif(left(trim(coalesce(p_author,'')),200),''), category = p_category, price = p_price,
    thumb = case when p_thumb is null then thumb else nullif(p_thumb,'') end, updated_at = now()
  where id = p_id and custom;
  if not found then raise exception 'not_found'; end if;
  perform kitabi_log('store_edit', p_id::text, jsonb_build_object('price', p_price));
end $$;

create or replace function kitabi_admin_store_delete(p_ref text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not kitabi_perm('catalog') then raise exception 'forbidden'; end if;
  delete from kitabi_store where ref = p_ref;
  perform kitabi_log('store_delete', p_ref, null);
end $$;

-- ========== مراجعة التقييمات: المشرف يقدر يمسح ==========
create or replace function kitabi_delete_review(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_mine boolean;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  select (user_id = auth.uid()) into v_mine from kitabi_reviews where id = p_id;
  if not found then return; end if;
  if not v_mine and not kitabi_perm('reviews') then raise exception 'forbidden'; end if;
  delete from kitabi_reviews where id = p_id;
  if not v_mine then perform kitabi_log('review_delete', p_id::text, null); end if;
end $$;

-- ========== إعدادات افتراضية ==========
insert into kitabi_settings (k, v) values ('announcement', '{"active": false, "kind": "info", "text": {"ar": "", "en": "", "fr": ""}}'::jsonb) on conflict (k) do nothing;
insert into kitabi_settings (k, v) values ('contact', '{"whatsapp": "", "email": ""}'::jsonb) on conflict (k) do nothing;

-- ========== صلاحيات تشغيل الدوال ==========
-- داخلية بس
revoke all on function kitabi_perm(text) from public, anon, authenticated;
revoke all on function kitabi_log(text,text,jsonb) from public, anon, authenticated;
revoke all on function kitabi_assert_ok() from public, anon, authenticated;
revoke all on function kitabi_uname() from public, anon, authenticated;

-- مفتوحة للزوار والمستخدمين (قراءة بس)
revoke all on function kitabi_me() from public;
revoke all on function kitabi_profile_get(uuid) from public;
revoke all on function kitabi_avatars(uuid[]) from public;
revoke all on function kitabi_feed(text,text,text,uuid,int,int) from public;
revoke all on function kitabi_feed_side() from public;
revoke all on function kitabi_comments_list(bigint) from public;
grant execute on function kitabi_me() to anon, authenticated;
grant execute on function kitabi_profile_get(uuid) to anon, authenticated;
grant execute on function kitabi_avatars(uuid[]) to anon, authenticated;
grant execute on function kitabi_feed(text,text,text,uuid,int,int) to anon, authenticated;
grant execute on function kitabi_feed_side() to anon, authenticated;
grant execute on function kitabi_comments_list(bigint) to anon, authenticated;

-- للمستخدمين المسجّلين
revoke all on function kitabi_my_shelves() from public;
revoke all on function kitabi_profile_save(text,text,text,text,text,int,boolean) from public;
revoke all on function kitabi_shelf_set(text,text,boolean) from public;
revoke all on function kitabi_post_create(text,text,int,text) from public;
revoke all on function kitabi_post_edit(bigint,text,int) from public;
revoke all on function kitabi_post_delete(bigint) from public;
revoke all on function kitabi_comment_add(bigint,text) from public;
revoke all on function kitabi_comment_delete(bigint) from public;
revoke all on function kitabi_like_toggle(bigint) from public;
revoke all on function kitabi_report(text,bigint,text) from public;
revoke all on function kitabi_delete_my_data() from public;
revoke all on function kitabi_request_book(text,text,text,text,text,text,text,text,text,text) from public;
grant execute on function kitabi_my_shelves() to authenticated;
grant execute on function kitabi_profile_save(text,text,text,text,text,int,boolean) to authenticated;
grant execute on function kitabi_shelf_set(text,text,boolean) to authenticated;
grant execute on function kitabi_post_create(text,text,int,text) to authenticated;
grant execute on function kitabi_post_edit(bigint,text,int) to authenticated;
grant execute on function kitabi_post_delete(bigint) to authenticated;
grant execute on function kitabi_comment_add(bigint,text) to authenticated;
grant execute on function kitabi_comment_delete(bigint) to authenticated;
grant execute on function kitabi_like_toggle(bigint) to authenticated;
grant execute on function kitabi_report(text,bigint,text) to authenticated;
grant execute on function kitabi_delete_my_data() to authenticated;
grant execute on function kitabi_request_book(text,text,text,text,text,text,text,text,text,text) to authenticated;

-- دوال الأدمن (كل دالة بتتحقق من الصلاحية جواها)
revoke all on function kitabi_admin_data() from public;
revoke all on function kitabi_admin_photos(bigint) from public;
revoke all on function kitabi_admin_order_update(bigint,text,int) from public;
revoke all on function kitabi_admin_order_note(bigint,text) from public;
revoke all on function kitabi_admin_listing_update(bigint,text,boolean) from public;
revoke all on function kitabi_admin_listing_edit(bigint,text,text,int,text,text,text) from public;
revoke all on function kitabi_admin_stats() from public;
revoke all on function kitabi_admin_users(text,int,int) from public;
revoke all on function kitabi_admin_ban(uuid,text,int) from public;
revoke all on function kitabi_admin_unban(uuid) from public;
revoke all on function kitabi_admin_team() from public;
revoke all on function kitabi_admin_team_set(text,text,text[]) from public;
revoke all on function kitabi_admin_team_remove(uuid) from public;
revoke all on function kitabi_admin_audit(int) from public;
revoke all on function kitabi_admin_setting_set(text,jsonb) from public;
revoke all on function kitabi_admin_shipping_set(text,int) from public;
revoke all on function kitabi_admin_reviews(int) from public;
revoke all on function kitabi_admin_moderation() from public;
revoke all on function kitabi_admin_post_set(bigint,text) from public;
revoke all on function kitabi_admin_comment_set(bigint,text) from public;
revoke all on function kitabi_admin_report_done(bigint) from public;
revoke all on function kitabi_admin_store_set(text,int,boolean,boolean,boolean) from public;
revoke all on function kitabi_admin_store_bulk(text[],int) from public;
revoke all on function kitabi_admin_store_add(text,text,text,int,text) from public;
revoke all on function kitabi_admin_store_edit(bigint,text,text,text,int,text) from public;
revoke all on function kitabi_admin_store_delete(text) from public;
grant execute on function kitabi_admin_data() to authenticated;
grant execute on function kitabi_admin_photos(bigint) to authenticated;
grant execute on function kitabi_admin_order_update(bigint,text,int) to authenticated;
grant execute on function kitabi_admin_order_note(bigint,text) to authenticated;
grant execute on function kitabi_admin_listing_update(bigint,text,boolean) to authenticated;
grant execute on function kitabi_admin_listing_edit(bigint,text,text,int,text,text,text) to authenticated;
grant execute on function kitabi_admin_stats() to authenticated;
grant execute on function kitabi_admin_users(text,int,int) to authenticated;
grant execute on function kitabi_admin_ban(uuid,text,int) to authenticated;
grant execute on function kitabi_admin_unban(uuid) to authenticated;
grant execute on function kitabi_admin_team() to authenticated;
grant execute on function kitabi_admin_team_set(text,text,text[]) to authenticated;
grant execute on function kitabi_admin_team_remove(uuid) to authenticated;
grant execute on function kitabi_admin_audit(int) to authenticated;
grant execute on function kitabi_admin_setting_set(text,jsonb) to authenticated;
grant execute on function kitabi_admin_shipping_set(text,int) to authenticated;
grant execute on function kitabi_admin_reviews(int) to authenticated;
grant execute on function kitabi_admin_moderation() to authenticated;
grant execute on function kitabi_admin_post_set(bigint,text) to authenticated;
grant execute on function kitabi_admin_comment_set(bigint,text) to authenticated;
grant execute on function kitabi_admin_report_done(bigint) to authenticated;
grant execute on function kitabi_admin_store_set(text,int,boolean,boolean,boolean) to authenticated;
grant execute on function kitabi_admin_store_bulk(text[],int) to authenticated;
grant execute on function kitabi_admin_store_add(text,text,text,int,text) to authenticated;
grant execute on function kitabi_admin_store_edit(bigint,text,text,text,int,text) to authenticated;
grant execute on function kitabi_admin_store_delete(text) to authenticated;
