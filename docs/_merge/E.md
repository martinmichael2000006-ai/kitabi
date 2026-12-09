# Merge notes: chat E (wireframes, README, roles, CONTRIBUTING)

## ما اتغيّر
- **جديد:** `docs/WIREFRAMES.md` + 12 ملف SVG في `docs/wireframes/` (login, library, store, cart, orders, admin × 375 و1440).
- **جديد:** `CONTRIBUTING.md` و`.github/pull_request_template.md`.
- **معدّل:** `README.md` (نسخة كاملة): Stack (+Vue غير منشور، + أدوات الجودة)، جدول Live URLs فاضي بأعمدة جاهزة، قسم Test credentials (Admin/Staff/User) مع SQL لإنشائهم على مشروع حقيقي، تحديث قسم Tests وجدول CI (lint، Vue، سكربت الداتابيز)، Repository layout، أمر البناء على Pages، وقسم Contributing.
- **مفيش تعديل في `seed.sql`**: الحسابات موجودة أصلًا (u1 = owner، u2 = moderator بصلاحيات `community`,`reviews`، والباقي users). Admin=`ahmed.hassan@kitabi.test`، Staff=`sara.mahmoud@kitabi.test`، User=`youssef.elsherif@kitabi.test`، كلمة السر `Kitabi@123`.
- diagram الـ Architecture راجعته على `render.yaml` و`functions/` و`hub.js` (`/ws`) وماغيّرتوش.

## الاختبارات: إيه اللي جرّبته وإيه لأ
| البند | الحالة |
|---|---|
| 12 SVG | **جرّبته:** كلهم XML سليم (lxml) واترندروا في Chromium headless وبصّيت على الصور وصلحت تداخل وقص نصوص. ما اتفتحوش في Figma/Safari/Firefox. |
| مقاسات الأعمدة في الـ wireframes | **قراءة بس:** محسوبة من الـ CSS، مش مقيسة من الموقع الشغال. |
| أعداد `seed.sql` | **قراءة بس:** عدّيت صفوف الـ VALUES في النص: 8 مستخدمين · 14 عرض · 10 طلبات · 15 بوست · 30 تعليق (+5 إشعارات و4 كتب متجر) = مطابق للترويسة. |
| تطبيق seed على Postgres | **ماتعملش.** الـ sandbox مفيهوش Postgres (apt مالقاش الحزمة) ومفيش إنترنت. **لازم يتجرّب عندك.** |
| أي اختبارات npm (server/tests/frontend) | **ماتشغّلتش:** مفيش `node_modules` ولا إنترنت لـ `npm ci`، وأنا ماغيّرتش كود يتختبر. أرقام README (107/10/6/4/33) منقولة من `CHANGES.md` مش من تشغيلي. |
| SQL إنشاء Admin/Staff في README | **قراءة بس:** متطابق مع أعمدة وconstraint الجدول في `0002` (role الافتراضي `owner`، والصلاحيات من القائمة المسموحة). |
| Staff بيتاخد 403 على `/orders?scope=all` | **قراءة بس** من `requireRole('orders')`. |

للتحقق عندك (على قاعدة فاضية):
```bash
DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_test supabase/test/run.sh
```
```sql
select (select count(*) from auth.users where email like '%@kitabi.test') users,
       (select count(*) from kitabi_listings) listings, (select count(*) from kitabi_orders) orders,
       (select count(*) from kitabi_posts) posts, (select count(*) from kitabi_comments) comments;
-- المتوقع: 8 14 10 15 30
select u.email, a.role, a.perms from kitabi_admins a join auth.users u on u.id = a.user_id order by 1;
-- المتوقع: ahmed.hassan owner {} ، sara.mahmoud moderator {community,reviews}
```

## محتاجه من شات تاني / صاحب الملف
1. **DEPLOY.md** (أمر البناء ناقصه ملفات هتتنشر: `CHANGES.md` و`CONTRIBUTING.md` و`اقرأني_خطوات_التشغيل.md` اللي فيه الباسورد). الأمر المقترح (نفس اللي في README):
   `rm -rf server supabase tests docs frontend render.yaml CONTRACT.md README.md DEPLOY.md CHANGES.md CONTRIBUTING.md اقرأني_خطوات_التشغيل.md`
2. **ci.yml** (اختياري، ماجرّبتوش): job يطبّق الـ migrations والـ seed. `psql` على runner ubuntu مفترض موجود لكن ما اتأكدتش.
```yaml
  database:
    name: Database (migrations + seed)
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env: { POSTGRES_PASSWORD: postgres, POSTGRES_DB: kitabi_test }
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U postgres" --health-interval 5s --health-timeout 5s --health-retries 10
    steps:
      - uses: actions/checkout@v4
      - run: supabase/test/run.sh
        env:
          DATABASE_URL: postgres://postgres:postgres@localhost:5432/kitabi_test
```
3. لو شات تاني غيّر `seed.sql` أو الأدوار أو ضاف `0006`، قولي أحدّث جدول الـ credentials في README.
4. لو غيّر شات تاني هيكل شاشة من الستة، الـ wireframes هتحتاج تحديث.
5. أنت: املا جدول Live URLs وجدول credentials الحيّ بعد النشر (سبتهم فاضيين).

## سطور جاهزة لـ CHANGES.md
- docs: إضافة `docs/WIREFRAMES.md` و12 wireframe بصيغة SVG (دخول، مكتبة، متجر، سلة، طلبات، أدمن) بمقاسين 375 و1440، مرسومة من قراءة `index.html` والـ JS والـ CSS (مش مقيسة من المتصفح).
- docs: تحديث `README.md`: Stack، جدول Live URLs فاضي، جدول credentials لـ Admin/Staff/User (مطابق لحسابات `seed.sql` بدون تعديله)، قسم Tests وCI بعد إضافة lint وسكربت قاعدة البيانات.
- docs: إضافة `CONTRIBUTING.md` (فروع `feature/*`، قالب commits، PR لكل عضو) و`.github/pull_request_template.md`.
