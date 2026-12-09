# patch-A: دمج شات A

## اللي اتغيّر
- `server/src/ws/hub.js`: خيارات `isBanned` / `bannedAmong` / `banCheckMs` (30s، 0 = مقفول)، كود إغلاق جديد `4423 banned`، `hub.checkBans()`.
- `server/src/services/adminAccess.js`: دالة جديدة `bannedAmong(uids)` (إضافة بس، `cached` اتقسمت لـ `store` + `cached` بنفس السلوك). **ملف مشترك: راجع تعارض لو شات تاني عدّله.**
- `server/src/app.js`: سطر واحد (توصيل `isBanned` / `bannedAmong` في `createHub`).
- `server/src/middleware/rateLimit.js`: تعليق بس (حدود الـ limiter في الذاكرة). صفر تغيير في السلوك.
- `supabase/migrations/0007_banned_cannot_write.sql`: `kitabi_submit_listing` / `kitabi_place_order` / `kitabi_add_review` بقت بتنادي `kitabi_assert_ok()`.
- `supabase/test/0007_ban_enforcement.test.sql` + `supabase/test/run-migration-tests.sh` (بيطبّق كل `migrations/*.sql` بالترتيب + seed + `test/*.test.sql`).
- `.gitignore`: ضفت `*.p12` `*.pfx` `service-account*.json` `credentials*.json`.
- `docs/RLS_AND_RBAC.md` (جديد).
- اختبارات جديدة: `server/test/ws-ban.test.js` · `ws-ban-app.test.js` · `ratelimit-limits.test.js`.

## أرقام الاختبارات (الحقيقية)
| الاختبار | النتيجة |
|---|---|
| `npm ci` | **فشل** (لا إنترنت للـ registry: ENOTFOUND). `node_modules` ما اتنصّبتش. |
| `server/test/ws-ban.test.js` | **17/17 نجحوا** (3 مرات متتالية). اتشغّلوا بـ `ws` 8.21.3 (مش 8.23.1 المطلوبة). على `hub.js` القديم الملف بيعلّق (exit 124). |
| باقي `node --test` (قديم) و`vitest` | **ما اتشغّلوش**: مش عارف لو التعديل كسر حاجة. |
| `ws-ban-app.test.js` · `ratelimit-limits.test.js` | اتكتبوا و`node --check` بس. **لازم يتجرّبوا عندك.** |
| migrations 0001-0007 + seed على Postgres | **ما اتطبّقوش** (مفيش Postgres). |
| `0007_ban_enforcement.test.sql` | **ما اتشغّل.** بـ `DATABASE_URL=... supabase/test/run-migration-tests.sh` على قاعدة فاضية. |
| `run-migration-tests.sh` | اتجرّب بـ psql وهمي (منطق التوقف عند الفشل بس). |

الأمر عندك: `cd server && npm ci && npm run test:all` ثم `supabase/test/run-migration-tests.sh`.

## محتاج من شات تاني
1. **شات الواجهة (`realtime.js`)**: التعامل مع `4423` زي `4409`: ما يعيدش الاتصال تلقائيًا (وممكن حالة `banned`). حاليًا بيعيد الاتصال بـ backoff.
   ```js
   if (code === 4409 || code === 4423) return setState(code === 4423 ? 'banned' : 'replaced', ev);
   ```
2. **شات 0006**: أي migration فيها دوال كتابة جديدة لازم تنادي `kitabi_assert_ok()`.

## snippets للملفات الممنوعة
**CONTRACT.md** (سطر أكواد الإغلاق): ضيف `· 4423 المستخدم محظور (reason=banned؛ الفحص عند المصادقة والتجديد وكل 30 ثانية)`.

**docs/openapi.yaml** (وصف أكواد الـ WebSocket، حوالي السطر 32): ضيف `4423` user is banned.

**.github/workflows/ci.yml**: job اختياري لـ SQL:
```yaml
  sql-migrations:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env: { POSTGRES_PASSWORD: pg, POSTGRES_DB: kitabi_test }
        ports: ['5432:5432']
        options: --health-cmd "pg_isready" --health-interval 5s --health-retries 10
    steps:
      - uses: actions/checkout@v4
      - run: sudo apt-get update && sudo apt-get install -y postgresql-client
      - run: supabase/test/run-migration-tests.sh
        env: { DATABASE_URL: postgres://postgres:pg@localhost:5432/kitabi_test }
```
(ما اتجرّبش. ولو الـ checkout عندك في `kitabi-site/` ظبط المسار.)

**supabase/test/run.sh**: القايمة ثابتة `000{1,2,3,4,5}`؛ استبدلها بـ `migrations/*.sql` أو استخدم `run-migration-tests.sh`.

**README.md**: جدول الأمان: "Banned users are also disconnected from WebSocket (close code 4423)."

## سطور جاهزة لـ CHANGES.md
- الأمان: اتصالات WebSocket بتتقفل (4423) لما المستخدم يتحظر (عند المصادقة، وفحص دوري كل 30 ثانية).
- الأمان (SQL، migration 0007): المحظور مينفعش ينشر عرض ولا يطلب ولا يقيّم عن طريق RPC مباشر.
- توثيق: حدود الـ rate limiter في الذاكرة (per-process، بيتصفّر مع إعادة التشغيل، نافذة ثابتة) في `rateLimit.js`.
- توثيق: `docs/RLS_AND_RBAC.md` (RLS/RBAC لكل جدول، مطابقة الأدوار، الثغرات).
- `.gitignore`: مفاتيح وملفات credentials إضافية.

## نتيجة فحص الـ secrets (للتقرير، من غير تعديل برا ملفاتي)
182 ملف نصي: مفيش `service_role` ولا JWT ولا مفتاح خاص ولا tokens. فقط `sb_publishable_…` (عام بطبيعته) في `config.js` و`functions/api/health.js` (قيمة افتراضية مكتوبة) و`patches/`، وقيم وهمية في الاختبارات.
