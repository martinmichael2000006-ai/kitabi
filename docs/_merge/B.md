# شات B: أداء قاعدة البيانات (Postgres + EXPLAIN + 0006)

## اللي اتغيّر (ملفات جديدة بس، مفيش ملف موجود اتعدّل)
- `supabase/migrations/0006_perf_indexes.sql`: فهرسين جزئيين (`kitabi_listings_sold_cover_idx`, `kitabi_listings_approved_cat_idx`)، idempotent.
- `supabase/test/perf/seed_big.sql`: بيانات ضخمة (30k طلب، 30k عرض، 5k بوست، 15k تعليق، 4.8k تقييم، 300 بلاغ، 300 مستخدم).
- `supabase/test/perf/explain.sql`: استعلامات EXPLAIN (ANALYZE, BUFFERS).
- `supabase/test/perf/run_perf.sh`: بيجمع before/after وبيفحص التكرار.
- `docs/PERFORMANCE.md`.

## أرقام الاختبارات (بصراحة)
- **Postgres ماتركّبش ومفيش شبكة في البيئة**، فمفيش SQL ولا migration ولا seed اتنفّذ. صفر `EXPLAIN ANALYZE`، صفر زمن، صفر تأكيد إن 0001-0006 + seed بيشتغلوا من الصفر ومرتين.
- اللي اتجرّب فعلًا: `bash -n` على `run_perf.sh`، وتشغيله بـ `psql` وهمي (stub) للتأكد من ترتيب الخطوات وأسماء الملفات (ترتيب: shim، 0001-0005، seed، seed_big، explain، 0006، explain، 0006+seed+seed_big). ده فحص للسكريبت مش للـ SQL.
- اللي قراءة بس: كل SQL في seed_big/explain/0006 اتراجع بالعين على قيود 0001-0005 (CHECKs، FK، regex روابط Cloudinary، unique)، **لكن لازم يتجرّب عندك**.
- الأول عندك: `DATABASE_URL=... supabase/test/perf/run_perf.sh perf-out` على قاعدة فاضية، وبعدين مرة تانية على قاعدة فاضية جديدة. لو فشل، ابعتلي أول رسالة خطأ.

## محتاجه من شات تاني / منك
- **`supabase/test/run.sh`** (مش ملفي): بيطبّق `000{1,2,3,4,5}` بس. عشان CI يغطّي 0006 غيّر السطر:
  `for f in test/00_supabase_shim.sql migrations/000{1,2,3,4,5,6}_*.sql seed.sql; do`
  وعدّل رسالة `.sh`/التعليق من 0001..0005 لـ 0001..0006.
- **`seed.sql` (سطرين تعليق)**: بيقول "migrations 0001..0005"، ما عدّلتوش.
- **صاحب `server/src/controllers/listings.js`**: `stats?include=sales` بيسحب الصفوف بدفعات offset لحد 20,000. الأنضف دالة SQL `group by category`. تعديل خارج ملفاتي.
- **`docs/ERD.md`** (فقرة الـ Indexes، مش ملفي): ضيف الفهرسين لو اتثبّتوا بعد القياس.
- قرار: pg_trgm لبحث `q` (extension): ماضفتوش.

## سطور جاهزة لـ CHANGES.md
- جديد: `supabase/migrations/0006_perf_indexes.sql` (فهرسين جزئيين على kitabi_listings لتجميع المبيعات وفلتر الفئة في السوق العام). محتاج قياس عندك قبل الاعتماد عليه.
- جديد: `supabase/test/perf/` (seed_big.sql، explain.sql، run_perf.sh) لقياس خطط الاستعلامات على Postgres عادي.
- جديد: `docs/PERFORMANCE.md` (الاستعلامات والحدود؛ جداول الخطط قبل/بعد فاضية لحد ما تشغّل run_perf.sh).
