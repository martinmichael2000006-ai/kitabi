-- supabase/seed.sql: بيانات تجريبية عربية لبيئة التطوير المحلية (supabase db reset بيشغّله بعد الـ migrations).
-- مش للإنتاج: بيعمل حسابات وهمية (@kitabi.test) كلمة سرها واحدة: Kitabi@123
--
-- المحتوى: 8 مستخدمين · 14 عرض في سوق القرّاء · 10 طلبات · 15 بوست · 30 تعليق
--          + إعجابات وتقييمات ورفوف وبلاغات وإشعارات وسجل نشاط وأربع كتب في المتجر.
-- آمن تشغّله أكتر من مرة: كل INSERT بـ ON CONFLICT DO NOTHING وبمعرّفات ثابتة.
-- لازم migrations 0001..0005 تكون اتطبّقت قبله (الـ seed بيعتمد على الـ trigger بتاع kitabi_order_items).

-- مساعد: UUID ثابت لكل مستخدم تجريبي (u(1) .. u(8)). بيتمسح مع نهاية الجلسة.
create or replace function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('a1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- بيانات الناس (جدول مؤقت بيُستخدم في كل الأقسام عشان الأسماء والعناوين تتطابق).
create temp table seed_people (
  n int primary key, email text, full_name text, gov text, address text, phone text, joined interval
);
insert into seed_people (n, email, full_name, gov, address, phone, joined) values
  (1, 'ahmed.hassan@kitabi.test',     'أحمد حسن',      'القاهرة',   'شارع التحرير، الدقي، عمارة 12، شقة 5',            '01012345601', interval '120 days'),
  (2, 'sara.mahmoud@kitabi.test',     'سارة محمود',    'القاهرة',   'شارع مصطفى النحاس، مدينة نصر، برج الأمل، شقة 9',  '01012345602', interval '100 days'),
  (3, 'mohamed.abdallah@kitabi.test', 'محمد عبد الله', 'الجيزة',    'شارع فيصل، الهرم، عمارة 31، الدور الثالث',        '01012345603', interval '95 days'),
  (4, 'mona.ibrahim@kitabi.test',     'منى إبراهيم',   'القليوبية', 'شارع الجمهورية، شبرا الخيمة، عمارة 7، شقة 2',     '01012345604', interval '80 days'),
  (5, 'youssef.elsherif@kitabi.test', 'يوسف الشريف',   'الإسكندرية','شارع الكورنيش، سموحة، عمارة 4، شقة 11',           '01012345605', interval '70 days'),
  (6, 'nourhan.samir@kitabi.test',    'نورهان سمير',   'المنيا',    'شارع كورنيش النيل، المنيا، بجوار مدرسة الراهبات','01012345606', interval '60 days'),
  (7, 'omar.farouk@kitabi.test',      'عمر فاروق',     'القاهرة',   'شارع الخليفة المأمون، مصر الجديدة، عمارة 18',      '01012345607', interval '50 days'),
  (8, 'heba.mostafa@kitabi.test',     'هبة مصطفى',     'الدقهلية',  'شارع الجلاء، المنصورة، عمارة 6، الدور الرابع',     '01012345608', interval '40 days');

-- ========== المستخدمين (Supabase Auth) ==========
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select '00000000-0000-0000-0000-000000000000'::uuid, pg_temp.u(s.n), 'authenticated', 'authenticated', s.email,
       extensions.crypt('Kitabi@123', extensions.gen_salt('bf')), now() - s.joined,
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('full_name', s.full_name, 'email_verified', true),
       now() - s.joined, now() - s.joined,
       '', '', '', ''
from seed_people s
on conflict (id) do nothing;

insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), pg_temp.u(s.n)::text, pg_temp.u(s.n),
       jsonb_build_object('sub', pg_temp.u(s.n)::text, 'email', s.email, 'email_verified', true, 'phone_verified', false),
       'email', now() - interval '1 day', now() - s.joined, now() - s.joined
from seed_people s
on conflict do nothing;

-- ========== الأدمن والبروفايلات ==========
insert into kitabi_admins (user_id, role, perms) values
  (pg_temp.u(1), 'owner',     '{}'),
  (pg_temp.u(2), 'moderator', array['community','reviews'])
on conflict (user_id) do nothing;

insert into kitabi_profiles (user_id, display_name, bio, city, quote, goal, is_public, created_at, updated_at)
select pg_temp.u(p.n), s.full_name, p.bio, s.gov, p.quote, p.goal, p.is_public, now() - s.joined, now() - s.joined
from (values
  (1, 'مؤسس كتابي، وقارئ نهم للتاريخ والأدب العربي.',          'الكتاب الكويس صاحب ما بيزهقش منه.',            30, true),
  (2, 'مشرفة المجتمع. بحب الروايات الكلاسيكية والقهوة.',       'كل صفحة بتفتحلك باب جديد.',                     24, true),
  (3, 'مهندس برمجيات، بقرا نجيب محفوظ في الإجازات.',           'مفيش أحلى من رواية تنسّيك الوقت.',              18, true),
  (4, 'معلمة لغة عربية وأم لطفلين.',                           'القراءة عادة، والعادة بتتبني يوم بيوم.',        36, true),
  (5, 'طالب طب، بقرا في الفراغ اللي بين المحاضرات.',           'القراءة بتريّح دماغي بعد المذاكرة.',            12, true),
  (6, 'مصممة جرافيك بحب أغلفة الكتب القديمة.',                 'الغلاف الحلو بيخليني أفتح الكتاب.',             15, false),
  (7, 'محاسب وهاوي روايات الجريمة والغموض.',                   'مفيش لغز ما يتحلش بصفحة كمان.',                 20, true),
  (8, 'صيدلانية، بدأت أقرا بانتظام السنة دي.',                 'المهم أبدأ وأكمّل، حتى لو صفحتين في اليوم.',    10, true)
) as p(n, bio, quote, goal, is_public)
join seed_people s on s.n = p.n
on conflict (user_id) do nothing;

-- ========== المتجر (كتب بأسعار الكتالوج؛ الرابع من غير سعر عن قصد) ==========
insert into kitabi_store (ref, custom, title, author, category, price, in_stock, hidden) values
  ('SEED001', true, 'قواعد العشق الأربعون',                  'إليف شافاق',      'nov',  195, true, false),
  ('SEED002', true, 'العادات السبع للأشخاص الأكثر فعالية',   'ستيفن كوفي',      'self', 220, true, false),
  ('SEED003', true, 'دع القلق وابدأ الحياة',                 'ديل كارنيجي',     'self', 170, true, false),
  ('SEED004', true, 'الحرافيش',                              'نجيب محفوظ',      'nov',  null, true, false)
on conflict (ref) do nothing;

-- ========== سوق القرّاء: العروض (14) ==========
-- الصور روابط Cloudinary شكلية (cloud اسمه kitabi-demo) بنفس نمط الـ API: .../<folder>/<uid>/<file>.jpg
insert into kitabi_listings (
  id, created_at, status, title, author, category, cond, price, descr,
  thumb_url, photo_url, seller_name, seller_phone, seller_gov, seller_address, seller_uid, picked_up
) overriding system value
select l.id, now() - l.ago, l.status, l.title, l.author, l.category, l.cond, l.price, l.descr,
       'https://res.cloudinary.com/kitabi-demo/image/upload/c_fill,w_300,h_400,q_auto,f_auto/v1/kitabi/listings/' || pg_temp.u(l.seller)::text || '/seed' || l.id || '.jpg',
       'https://res.cloudinary.com/kitabi-demo/image/upload/v1/kitabi/listings/' || pg_temp.u(l.seller)::text || '/seed' || l.id || '.jpg',
       s.full_name, s.phone, s.gov, s.address, pg_temp.u(l.seller), l.picked
from (values
  (1,  'approved', 'الأيام',                           'طه حسين',          'nov',   'used', 85,  'الجزء الأول، الغلاف سليم والورق أصفر شوية من الزمن.',                   1, interval '30 days', true),
  (2,  'approved', 'ثلاثية غرناطة',                    'رضوى عاشور',       'nov',   'used', 150, 'ثلاثة أجزاء في مجلد واحد، حالتها كويسة جدًا من غير أي كتابة جواها.',  8, interval '26 days', true),
  (3,  'reserved', 'مئة عام من العزلة',                'غابرييل غارسيا ماركيز','nov','used', 180, 'ترجمة صالح علماني، قراءة واحدة فقط.',                                     7, interval '24 days', true),
  (4,  'reserved', 'عمارة يعقوبيان',                   'علاء الأسواني',    'nov',   'used', 120, 'طبعة دار الشروق، فيها علامة قراءة بسيطة.',                              3, interval '22 days', true),
  (5,  'sold',     'أولاد حارتنا',                     'نجيب محفوظ',       'nov',   'used', 140, 'نسخة قديمة بس متماسكة والخط واضح.',                                      7, interval '40 days', true),
  (6,  'sold',     'اللص والكلاب',                     'نجيب محفوظ',       'nov',   'used', 90,  'حالة جيدة، من غير تمزيق.',                                               7, interval '40 days', true),
  (7,  'sold',     'العادات الذرية',                   'جيمس كلير',        'self',  'new',  260, 'نسخة جديدة لسه في الغلاف البلاستيك.',                                    5, interval '35 days', true),
  (8,  'approved', 'فن اللامبالاة',                    'مارك مانسون',      'self',  'used', 130, 'مقروء مرة واحدة، فيه تحديد بالقلم الرصاص في كام صفحة.',                   2, interval '12 days', false),
  (9,  'pending',  'قصة الحضارة (المجلد الأول)',       'ويل ديورانت',      'hist',  'used', 400, 'مجلد ضخم بحالة ممتازة، مستني مراجعة الأدمن.',                             4, interval '2 days',  false),
  (10, 'approved', 'رياض الصالحين',                    'الإمام النووي',    'faith', 'used', 110, 'طبعة مجلدة بخط كبير ومريح للقراءة.',                                      1, interval '18 days', true),
  (11, 'rejected', 'ملخص الفيزياء للثانوية العامة',    null,               'study', 'used', 60,  'ملخص مصوّر، اترفض لأن مفيهوش بيانات نشر واضحة.',                         6, interval '15 days', false),
  (12, 'approved', 'مغامرات سندباد',                   'مجموعة مؤلفين',    'kids',  'new',  75,  'قصة مصورة للأطفال بألوان زاهية، جديدة.',                                  4, interval '9 days',  false),
  (13, 'reserved', 'ساق البامبو',                      'سعود السنعوسي',    'nov',   'used', 135, 'حالة كويسة جدًا، فيها إهداء مكتوب بخط اليد على أول صفحة.',               6, interval '14 days', true),
  (14, 'approved', 'تاريخ مصر الحديث',                 'عبد الرحمن الرافعي','hist', 'used', 210, 'مجلد قديم ونادر، الورق محفوظ كويس.',                                     5, interval '6 days',  false)
) as l(id, status, title, author, category, cond, price, descr, seller, ago, picked)
join seed_people s on s.n = l.seller
on conflict (id) do nothing;

-- ========== الطلبات (10): 5 من السوق + 5 طلبات كتب من الكتالوج ==========
-- (1) طلبات السوق: السعر والبنود بتتحسب من العروض زي kitabi_place_order، والشحن من kitabi_shipping.
insert into kitabi_orders (
  id, created_at, updated_at, status, kind, user_id, name, phone, whatsapp, gov, address, notes, subtotal, ship_fee, total, items
) overriding system value
select o.id, now() - o.ago, now() - o.upd, o.status, 'market', pg_temp.u(o.buyer), p.full_name, p.phone, p.phone, p.gov, p.address, o.notes,
       agg.sub, sh.fee, agg.sub + sh.fee, agg.items
from (values
  (1, 'new',       2, array[3]::bigint[],   interval '1 day',   interval '1 day',   'لو سمحت الاتصال قبل التوصيل بساعة.'),
  (2, 'confirmed', 5, array[4]::bigint[],   interval '4 days',  interval '3 days',  null),
  (3, 'delivered', 3, array[5,6]::bigint[], interval '20 days', interval '16 days', 'التوصيل بعد الساعة 5 مساءً.'),
  (4, 'delivered', 4, array[7]::bigint[],   interval '14 days', interval '10 days', null),
  (5, 'shipped',   8, array[13]::bigint[],  interval '5 days',  interval '2 days',  null)
) as o(id, status, buyer, lids, ago, upd, notes)
join seed_people p on p.n = o.buyer
cross join lateral (
  select sum(l.price)::int as sub,
         jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'price', l.price, 'seller_name', l.seller_name,
                                      'seller_phone', l.seller_phone, 'seller_gov', l.seller_gov, 'seller_address', l.seller_address) order by l.id) as items
    from kitabi_listings l where l.id = any(o.lids)
) agg
join kitabi_shipping sh on sh.gov = p.gov
on conflict (id) do nothing;

-- (2) طلبات كتب من الكتالوج (kind = request). السعر null = لسه الأدمن مش محدده.
insert into kitabi_orders (
  id, created_at, updated_at, status, kind, user_id, name, phone, whatsapp, gov, address, notes, subtotal, ship_fee, total, items
) overriding system value
select o.id, now() - o.ago, now() - o.upd, o.status, 'request', pg_temp.u(o.buyer), p.full_name, p.phone, p.phone, p.gov, p.address, o.notes,
       coalesce(o.price, 0), sh.fee, coalesce(o.price, 0) + sh.fee,
       jsonb_build_array(jsonb_build_object('title', o.title, 'author', o.author, 'ref', o.ref, 'price', o.price))
from (values
  (6,  'new',       6, 'الحرافيش',                            'نجيب محفوظ',   'SEED004', null::int, interval '1 day',   interval '1 day',   null::text),
  (7,  'confirmed', 7, 'قواعد العشق الأربعون',                'إليف شافاق',   'SEED001', 195,       interval '6 days',  interval '5 days',  null),
  (8,  'cancelled', 2, 'دع القلق وابدأ الحياة',               'ديل كارنيجي',  'SEED003', 170,       interval '12 days', interval '11 days', 'غيّرت رأيي وهشتريه من مكان تاني.'),
  (9,  'delivered', 4, 'العادات السبع للأشخاص الأكثر فعالية', 'ستيفن كوفي',   'SEED002', 220,       interval '25 days', interval '19 days', null),
  (10, 'new',       5, 'قواعد العشق الأربعون',                'إليف شافاق',   'SEED001', 195,       interval '2 days',  interval '2 days',  'هدية، لو ممكن تغليف بسيط.')
) as o(id, status, buyer, title, author, ref, price, ago, upd, notes)
join seed_people p on p.n = o.buyer
join kitabi_shipping sh on sh.gov = p.gov
on conflict (id) do nothing;

-- (3) ربط العروض بالطلبات. الـ trigger (kitabi_listings_order_items_t) بيملا kitabi_order_items لوحده.
update kitabi_listings l
   set order_id = m.ord_id
  from (values (3, 1), (4, 2), (5, 3), (6, 3), (7, 4), (13, 5)) as m(lid, ord_id)
 where l.id = m.lid and l.order_id is distinct from m.ord_id;

-- ========== المجتمع: 15 بوست ==========
-- البوست 15 مخفي (إعلان ترويجي) لتجربة لوحة الإشراف. البوستات 1 و9 و4 من مشترين "سلّموا" كتبهم فبيطلعوا "موثّق" في الفيد.
insert into kitabi_posts (id, created_at, user_id, user_name, book_key, book_title, rating, body, status)
overriding system value
select p.id, now() - p.ago, pg_temp.u(p.author_n), sp.full_name, p.book_key, p.title, p.rating, p.body, p.status
from (values
  (1,  3, null::text, 'أولاد حارتنا',               5, 'قريتها بعد ما استلمتها من السوق وكانت بحالة ممتازة. نجيب محفوظ بيحكي عن حارة بسيطة بس المعنى أكبر بكتير، والنهاية فضلت في دماغي كام يوم.', 'ok', interval '9 days'),
  (2,  2, 'f11',      'كبرياء وهوى',                5, 'أجمل قصة حب كلاسيكية قريتها. شخصية إليزابيث ذكية وجريئة، والحوار بينها وبين دارسي ممتع جدًا. مش هزهق أرجعلها.', 'ok', interval '21 days'),
  (3,  5, 'f2',       'مقدمة ابن خلدون',            4, 'كتاب تقيل بس مفيد جدًا. فكرة العصبية وقيام الدول وسقوطها لسه بتفسّر حاجات كتير النهارده. محتاج تركيز وقراءة على مهل.', 'ok', interval '17 days'),
  (4,  4, null,       'العادات الذرية',             5, 'غيّر طريقة تفكيري في العادات. فكرة تحسين 1% كل يوم بسيطة بس فعلًا بتفرق. بدأت أطبّقها على القراءة وبقيت أقرا نص ساعة كل ليلة.', 'ok', interval '8 days'),
  (5,  6, 'f13',      'فرانكنشتاين',                4, 'مش رواية رعب زي ما كنت فاكرة، دي أقرب لتساؤل عن مسؤولية العالِم. الوحش كان أكتر إنسانية من صانعه في مواضع كتير.', 'ok', interval '13 days'),
  (6,  7, 'f14',      'دراكيولا',                   3, 'الجو مرعب والبداية قوية، بس الأسلوب بالرسائل واليوميات بطّأ الإيقاع في النص. حلوة بس مش اللي توقعته.', 'ok', interval '11 days'),
  (7,  8, null,       'ثلاثية غرناطة',              5, 'رضوى عاشور كتبت وجع الأندلس بحب وصدق. بكيت في أكتر من موضع. ماجتش على بالي لغة عربية بالجمال ده من فترة طويلة.', 'ok', interval '7 days'),
  (8,  1, 'f1',       'كليلة ودمنة',                4, 'حكايات على لسان الحيوان لكن الحكمة جواها عميقة. بنصح بيها اللي بيدور على قراءة خفيفة بمعنى كبير، ومتاحة مجانًا في المكتبة.', 'ok', interval '25 days'),
  (9,  3, null,       'اللص والكلاب',               4, 'رواية قصيرة سريعة وإيقاعها متوتر. حالة سعيد مهدي وانتقامه خلتني متعاطف معاه ومتضايق في نفس الوقت، وده سر عبقرية محفوظ.', 'ok', interval '6 days'),
  (10, 2, 'f16',      'صورة دوريان جراي',           5, 'فكرة اللوحة اللي بتشيل آثار الذنوب عبقرية. عبارات اللورد هنري مليانة سخرية وحكمة، وكنت بقف عند كل صفحة أقرا جملة تاني.', 'ok', interval '19 days'),
  (11, 5, 'f18',      'آلة الزمن',                  4, 'قصيرة وممتعة، وتخيّل ويلز للمستقبل البعيد لسه مبهر. النهاية فتحت عندي أسئلة كتير عن مصير البشرية.', 'ok', interval '15 days'),
  (12, 6, 'f17',      'مغامرات شيرلوك هولمز',       5, 'كل قصة لغز لوحدها وبتتحل بمنطق جميل. أحب حاجة العلاقة بين هولمز وواطسون. قريت الكتاب كله في أسبوع.', 'ok', interval '10 days'),
  (13, 4, null,       'عمارة يعقوبيان',             3, 'شخصيات كتير وصورة واضحة لمصر في فترة معينة، بس حسيت إن بعض الخطوط اتسابت من غير نهاية مقنعة. تستاهل القراءة برضه.', 'ok', interval '5 days'),
  (14, 7, 'f19',      'حرب العوالم',                4, 'غزو المريخيين اتكتب بأسلوب صحفي بيخليك تحس إنك جوه الحدث. نهاية الغزو كانت مفاجأة ذكية جدًا.', 'ok', interval '4 days'),
  (15, 8, null,       'خصم على كتب مقلّدة',         1, 'عندنا كتب مقلّدة بنص السعر وتوصيل لكل المحافظات، كلّمني على الخاص وأنا أبعتلك الأسعار.', 'hidden', interval '3 days')
) as p(id, author_n, book_key, title, rating, body, status, ago)
join seed_people sp on sp.n = p.author_n
on conflict (id) do nothing;

-- ========== المجتمع: 30 تعليق ==========
-- created_at = وقت البوست + عدد ساعات (عشان التعليق دايمًا بعد البوست).
insert into kitabi_comments (id, post_id, created_at, user_id, user_name, body, status)
overriding system value
select c.id, c.post_id, least(po.created_at + make_interval(hours => c.hrs), now()), pg_temp.u(c.n), sp.full_name, c.body, c.status
from (values
  (1,  1, 2, 2,  'اختيار ممتاز! قريتها من سنتين وفضلت أفكر في نهايتها كتير.',                              'ok'),
  (2,  1, 5, 5,  'نجيب محفوظ ملوش حل. تنصحني أبدأ بأنهي رواية بعدها؟',                                      'ok'),
  (3,  1, 6, 3,  'ابدأ باللص والكلاب، أقصر وإيقاعها أسرع.',                                                 'ok'),
  (4,  2, 3, 1,  'كبرياء وهوى من الكتب اللي كل مرة بقراها بلاقي فيها حاجة جديدة.',                          'ok'),
  (5,  2, 4, 4,  'والترجمة العربية كمان حلوة؟ ولا الأحسن أقراها بالإنجليزي؟',                               'ok'),
  (6,  2, 6, 2,  'النسخة الإنجليزي متاحة في المكتبة المجانية وأسلوبها سهل، جرّبي الاتنين.',                  'ok'),
  (7,  3, 2, 7,  'قريت منه فصلين وحسيت إنه محتاج وقت. تنصح بالمختصر الأول؟',                                'ok'),
  (8,  3, 8, 1,  'أنا بقراه على جرعات، فصل كل يوم. ونفس تعليقك: تقيل بس يستاهل.',                           'ok'),
  (9,  4, 1, 3,  'نفس الحكاية عندي! بقيت أقرا عشر صفحات قبل النوم بدل الموبايل.',                           'ok'),
  (10, 4, 4, 8,  'بدأت فيه امبارح بسبب بوستك، شكرًا على الترشيح.',                                           'ok'),
  (11, 4, 7, 4,  'يا رب تكمليه! ابقي قوليلي رأيك في فصل البيئة والعادات.',                                  'ok'),
  (12, 5, 3, 3,  'جملة "الوحش كان أكتر إنسانية" لخّصت الرواية كلها.',                                       'ok'),
  (13, 5, 9, 5,  'أنا كنت فاكرها رعب برضه! هبدأها الأسبوع ده.',                                              'ok'),
  (14, 6, 2, 2,  'مش متفق معاك في التقييم، أنا حبيت أسلوب الرسائل لأنه بيدّي إحساس بالواقعية.',             'ok'),
  (15, 6, 6, 6,  'نفس رأيك، النص التاني من الرواية كان أبطأ بكتير.',                                        'ok'),
  (16, 7, 2, 1,  'ثلاثية غرناطة من أحسن اللي اتكتب عن الأندلس. عندي نسخة ورق لو حبيتي تستعيريها.',         'ok'),
  (17, 7, 5, 3,  'قريت الجزء الأول وهكمل. رضوى عاشور لغتها بتشدّك.',                                        'ok'),
  (18, 7, 8, 4,  'وفيه مسلسل اتعمل عنها، بس الكتاب أجمل بمراحل.',                                           'ok'),
  (19, 8, 3, 5,  'كليلة ودمنة كانت أول كتاب قريته بجد في الجامعة، فكرتني بيها.',                            'ok'),
  (20, 8, 6, 7,  'أجمل حاجة إنها مجانية ومتاحة في المكتبة. شكرًا على التذكير.',                             'ok'),
  (21, 9, 2, 1,  'اللص والكلاب أول رواية ليه قريتها، ومن بعدها دخلت عالمه.',                                'ok'),
  (22, 9, 5, 4,  'الإيقاع المتوتر ده هو اللي خلّاني أخلصها في قعدة واحدة.',                                 'ok'),
  (23, 10, 1, 1, 'اللورد هنري شخصية بتتكرر في دماغي لحد النهارده 😄',                                       'ok'),
  (24, 10, 7, 6, 'الرواية دي غيّرت نظرتي لفكرة الجمال والشباب.',                                            'ok'),
  (25, 10, 10, 7,'عندي منها نسخة إنجليزي وبحاول أقرا الترجمة العربية جنبها.',                              'ok'),
  (26, 11, 4, 3, 'ويلز سابق عصره فعلًا. حرب العوالم كمان تستاهل لو لسه ماقريتهاش.',                         'ok'),
  (27, 12, 2, 4, 'أول مرة أقرأ هولمز كان في ابتدائي ولسه فاكر لغز العصابة المرقّطة.',                       'ok'),
  (28, 12, 6, 1, 'تحسّ إن كل قصة فيها درس في الملاحظة الدقيقة، مش مجرد لغز.',                              'ok'),
  (29, 13, 3, 2, 'ماشي مع رأيك، بس أنا حبيت إن الرواية ما بتحاولش تدّيك أحكام جاهزة.',                      'ok'),
  (30, 14, 3, 5, 'تقييمك ده مش مظبوط وإنت متعرفش حاجة في الأدب.',                                           'hidden')
) as c(id, post_id, hrs, n, body, status)
join kitabi_posts po on po.id = c.post_id
join seed_people sp on sp.n = c.n
on conflict (id) do nothing;

-- ========== إعجابات ==========
insert into kitabi_likes (post_id, user_id, created_at)
select v.post_id, pg_temp.u(lu.n), least(po.created_at + make_interval(hours => lu.n), now())
from (values
  (1,  array[2,5,7,8]), (2, array[1,3,4,6]), (3, array[2,4]),   (4, array[1,2,3,5,8]),
  (5,  array[3,7]),     (6, array[2]),       (7, array[1,3,4]), (8, array[2,5]),
  (9,  array[1,4]),     (10, array[1,5,6]),  (11, array[3]),    (12, array[1,4,7]),
  (13, array[2]),       (14, array[5,8])
) as v(post_id, users)
cross join lateral unnest(v.users) as lu(n)
join kitabi_posts po on po.id = v.post_id
on conflict do nothing;

-- ========== تقييمات الكتب ==========
insert into kitabi_reviews (id, created_at, book_key, user_id, user_name, rating, body)
overriding system value
select r.id, now() - r.ago, r.book_key, pg_temp.u(r.n), sp.full_name, r.rating, r.body
from (values
  (1, 'f11', 2, 5, 'قصة حب ذكية وحوارات ممتعة. أكتر كتاب رجعتله.',                       interval '20 days'),
  (2, 'f13', 6, 4, 'فكرة فلسفية عميقة أكتر منها قصة رعب.',                               interval '12 days'),
  (3, 'f14', 7, 3, 'الجو مرعب بس الإيقاع بطيء في النص التاني.',                          interval '10 days'),
  (4, 'f16', 2, 5, 'عبقرية. كل جملة فيها تستاهل تتعلّم.',                                interval '18 days'),
  (5, 'f17', 6, 5, 'أحسن مجموعة ألغاز قريتها.',                                          interval '9 days'),
  (6, 'f18', 5, 4, 'قصيرة وملهمة، وتخيّل ويلز للمستقبل لسه بيبهرني.',                    interval '14 days'),
  (7, 'f19', 7, 4, 'أسلوب صحفي يخليك جوه الأحداث.',                                      interval '3 days'),
  (8, 'f2',  5, 4, 'محتاج وقت وتركيز بس مفيد جدًا لفهم التاريخ.',                        interval '16 days')
) as r(id, book_key, n, rating, body, ago)
join seed_people sp on sp.n = r.n
on conflict (id) do nothing;

-- ========== رفوف القراءة ==========
insert into kitabi_shelf (user_id, book_key, shelf, added_at)
select pg_temp.u(s.n), s.book_key, s.shelf, now() - s.ago
from (values
  (1, 'f1',  'read',    interval '40 days'), (1, 'f2',  'fav',     interval '30 days'),
  (2, 'f11', 'fav',     interval '25 days'), (2, 'f11', 'read',    interval '25 days'),
  (2, 'f16', 'fav',     interval '20 days'), (2, 'f16', 'read',    interval '20 days'),
  (2, 'f1',  'want',    interval '5 days'),
  (3, 'f2',  'want',    interval '14 days'), (3, 'f13', 'want',    interval '8 days'),
  (5, 'f2',  'read',    interval '18 days'), (5, 'f18', 'read',    interval '16 days'), (5, 'f20', 'want', interval '4 days'),
  (6, 'f13', 'read',    interval '13 days'), (6, 'f17', 'fav',     interval '10 days'), (6, 'f17', 'read', interval '10 days'),
  (7, 'f14', 'read',    interval '11 days'), (7, 'f19', 'read',    interval '5 days'),  (7, 'f17', 'want', interval '2 days'),
  (8, 'f20', 'reading', interval '3 days'),  (8, 'f1',  'want',    interval '2 days')
) as s(n, book_key, shelf, ago)
on conflict do nothing;

-- ========== بلاغات ==========
insert into kitabi_reports (id, created_at, reporter, kind, target_id, reason, status)
overriding system value
select r.id, now() - r.ago, pg_temp.u(r.reporter), r.kind, r.target_id, r.reason, r.status
from (values
  (1, 2, 'post',    15, 'إعلان ترويجي ملوش علاقة بالكتب.', 'open', interval '2 days'),
  (2, 5, 'comment', 30, 'أسلوب غير لائق في التعليق.',      'done', interval '3 days')
) as r(id, reporter, kind, target_id, reason, status, ago)
on conflict (id) do nothing;

-- ========== إشعارات تغيّر حالة الطلب ==========
insert into kitabi_notifications (id, user_id, kind, title, body, data, read_at, created_at)
overriding system value
select n.id, pg_temp.u(n.u), 'order_status', 'طلب رقم #' || n.order_id, n.body,
       jsonb_build_object('order_id', n.order_id, 'status', n.status, 'previous_status', n.prev),
       case when n.is_read then now() - n.ago + interval '1 hour' end,
       now() - n.ago
from (values
  (1, 5, 2, 'تم تأكيد طلبك',      'confirmed', 'new',       false, interval '3 days'),
  (2, 3, 3, 'تم تسليم طلبك',      'delivered', 'shipped',   true,  interval '16 days'),
  (3, 4, 4, 'تم تسليم طلبك',      'delivered', 'shipped',   true,  interval '10 days'),
  (4, 8, 5, 'طلبك خرج للتوصيل',   'shipped',   'confirmed', false, interval '2 days'),
  (5, 7, 7, 'تم تأكيد طلبك',      'confirmed', 'new',       false, interval '5 days')
) as n(id, u, order_id, body, status, prev, is_read, ago)
on conflict (id) do nothing;

-- ========== سجل النشاط ==========
insert into kitabi_audit (id, at, actor, actor_email, action, target, meta)
overriding system value
select a.id, now() - a.ago, pg_temp.u(a.actor), s.email, a.action, a.target, a.meta
from (values
  (1, 1, 'order_status',   '3',  '{"status":"delivered"}'::jsonb, interval '16 days'),
  (2, 1, 'listing_status', '11', '{"status":"rejected"}'::jsonb,  interval '15 days'),
  (3, 2, 'post_status',    '15', '{"status":"hidden"}'::jsonb,    interval '2 days')
) as a(id, actor, action, target, meta, ago)
join seed_people s on s.n = a.actor
on conflict (id) do nothing;

-- ========== إعادة ضبط عدّادات الـ identity بعد الإدخال بمعرّفات ثابتة ==========
do $seq$
declare t text;
begin
  foreach t in array array['kitabi_listings','kitabi_orders','kitabi_posts','kitabi_comments','kitabi_reviews',
                           'kitabi_reports','kitabi_notifications','kitabi_audit'] loop
    execute format(
      'select setval(pg_get_serial_sequence(%L, ''id''), coalesce((select max(id) from %I), 1), (select max(id) is not null from %I))',
      t, t, t);
  end loop;
end
$seq$;

drop table seed_people;
