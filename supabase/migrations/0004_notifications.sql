-- Migration 0004: الإشعارات (supabase_v5_notifications.sql سابقًا)
-- منقول زي ما هو.

-- كتابي v5: الإشعارات. شغّله بعد supabase_setup.sql و supabase_v3.sql (v4 مش شرط). آمن تشغّله أكتر من مرة.
-- الجدول بيتكتب ويتقرا من الـ API (server/) بمفتاح service_role بس. مفيش وصول مباشر من المتصفح (RLS مفعّل من غير سياسات).

create table if not exists kitabi_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  kind text not null check (kind ~ '^[a-z_]{1,40}$'),            -- order_status ... (النوع بيحدد شكل data)
  title text not null check (char_length(title) between 1 and 200),
  body text check (body is null or char_length(body) <= 500),
  data jsonb check (data is null or pg_column_size(data) < 4000),  -- مثال: {"order_id":12,"status":"shipped","previous_status":"confirmed"}
  read_at timestamptz,                                           -- NULL = لسه متقرتش
  created_at timestamptz not null default now()
);

-- قايمة المستخدم (الأحدث أول) وعدّاد غير المقروء
create index if not exists kitabi_notifications_user_idx on kitabi_notifications (user_id, id desc);
create index if not exists kitabi_notifications_unread_idx on kitabi_notifications (user_id) where read_at is null;

alter table kitabi_notifications enable row level security;
revoke all on kitabi_notifications from anon, authenticated;
