-- Migration 0003: روابط الصور Cloudinary (supabase_v4_uploads.sql سابقًا)
-- منقول زي ما هو.

-- كتابي v4: روابط الصور (Cloudinary) بدل base64 جوه الجدول.
-- شغّله بعد supabase_setup.sql و supabase_v3.sql. آمن تشغّله أكتر من مرة.
-- مبيمسّش أي بيانات قديمة: الأعمدة thumb/photo/photo2 (base64) زي ما هي، والعروض القديمة تفضل شغّالة.
-- العروض الجديدة اللي بتتعمل من الـ API (POST /api/v1/listings) بتتحفظ في أعمدة الروابط وأعمدة base64 فيها NULL.

-- ========== الأعمدة ==========
alter table kitabi_listings add column if not exists thumb_url  text;   -- مصغّرة (بيطلّعها الـ API من photo_url)
alter table kitabi_listings add column if not exists photo_url  text;   -- الصورة الأساسية
alter table kitabi_listings add column if not exists photo2_url text;   -- صورة تانية (اختيارية)

-- ========== القيود ==========
-- الرابط لازم يكون صورة مرفوعة على Cloudinary (https بس) وطوله معقول. ده خط دفاع تاني بعد تحقق الـ API.
alter table kitabi_listings drop constraint if exists kitabi_listings_urls_chk;
alter table kitabi_listings add constraint kitabi_listings_urls_chk check (
  (thumb_url  is null or (char_length(thumb_url)  <= 500 and thumb_url  ~ '^https://res\.cloudinary\.com/[A-Za-z0-9_-]+/image/upload/')) and
  (photo_url  is null or (char_length(photo_url)  <= 500 and photo_url  ~ '^https://res\.cloudinary\.com/[A-Za-z0-9_-]+/image/upload/')) and
  (photo2_url is null or (char_length(photo2_url) <= 500 and photo2_url ~ '^https://res\.cloudinary\.com/[A-Za-z0-9_-]+/image/upload/'))
);

-- أي عرض لازم فيه صورة (base64 قديم أو رابط جديد). NOT VALID = بتتطبّق على الصفوف الجديدة بس.
alter table kitabi_listings drop constraint if exists kitabi_listings_has_photo_chk;
alter table kitabi_listings add constraint kitabi_listings_has_photo_chk check (photo is not null or photo_url is not null) not valid;

-- ========== الصلاحيات ==========
-- الأعمدة العامة للكتب المنشورة (الصف نفسه محكوم بسياسة list_public: approved بس). بيانات البائع مش داخلة هنا.
grant select (thumb_url, photo_url, photo2_url) on kitabi_listings to anon, authenticated;

-- ========== صور العرض للأدمن ==========
-- نفس الدالة بنفس الشكل، بس بترجّع الرابط لو مفيش base64 (عشان لوحة الأدمن تعرض العروض الجديدة).
create or replace function kitabi_admin_photos(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not kitabi_perm('listings') then raise exception 'forbidden'; end if;
  return (select jsonb_build_object('photo', coalesce(photo, photo_url), 'photo2', coalesce(photo2, photo2_url)) from kitabi_listings where id = p_id);
end $$;
