# شات D: النشر التلقائي + smoke test (ملاحظات الدمج)

مفيش نشر اتعمل فعليًا. كل ده تجهيز. الملفات المسلّمة (بمسارات نسبية من جذر `kitabi-site`):

| الملف | حالة |
|---|---|
| `scripts/smoke.sh` | جديد |
| `.github/workflows/keepalive.yml` | جديد |
| `docs/DEPLOYMENT_CHECKLIST.md` | جديد |
| `docs/_merge/D.md` | جديد (الملف ده) |
| `DEPLOY.md` | معدّل (اتكتب من جديد، وفيه أقسام git وPages القديمة بعد تحديثها) |
| `render.yaml` | معدّل (3 أسطر، تحت) |

ماتلمستش: `frontend/` · `README.md` · `CHANGES.md` · `README_FIRST.md` · `CONTRACT.md` · `ci.yml` · `docs/TECHNICAL_REPORT.md` · أي كود في `server/` أو `functions/` أو الواجهة.

## اللي اتغيّر

**`render.yaml`**
1. `autoDeploy: true` ← `autoDeployTrigger: checksPass` ("After CI checks pass"). **ده تغيير سلوك:** Render مبقاش بينشر على كل commit، لازم كل الـ checks تعدّي، ولو مفيش checks ولا واحد مبينشرش. للرجوع للقديم: `autoDeployTrigger: commit`.
2. `buildCommand: npm install` ← `npm ci` (الـ `package-lock.json` موجود، و`npm ci` عدّى عليه عندي).
3. `NODE_VERSION: "20"` ← `"22"` عشان يطابق الـ CI (`ci.yml` على Node 22). كان الإنتاج على نسخة مش متجرّبة في الـ CI. الحد الأدنى للمشروع `>=20.6` زي ما هو. وأضفت `branch: main` صريح.

**`DEPLOY.md`**: جدول "إيه اللي بيحصل لما تعمل push على main" · حماية `main` · خطوات Pages (أمر البناء بقى بيشيل `scripts` و`.github` كمان) · قسم Render و"After CI checks pass" · جدول ترتيب `CORS_ORIGINS` / `connect-src` / `API_URL` / `SITE_URL` / Supabase Redirects · حدود Render المجاني والـ keep-alive · الفرق بين `/api/health` في الواجهة والـ API · جدول أعراض الـ smoke.

**`/api/health` (المطلوب 3)**: القراءة (من `functions/api/health.js` و`server/src/app.js` و`CONTRACT.md:206,212` و`docs/openapi.yaml`) والتشغيل المحلي بيقولوا إنهم متّسقين: كلاهما `200` + JSON + `Cache-Control: no-store` + `status` و`timestamp`. الاختلاف مقصود وموثّق: دالة الواجهة بتفحص Supabase (`checks.supabase`، و503 لو واقع)، والـ API فحص حياة بس (`uptime`). ماغيّرتش كود. **ملاحظة:** `_headers` مبيتطبّقش على ردود Pages Functions (وثيقة Cloudflare)، فـ `/api/health` بتاع الواجهة مش هيرجع CSP/HSTS. فالـ smoke بيفحص ترويسات الواجهة على `/`.

**`render.yaml` صح؟** بعد التعديل: الـ YAML بيتقرا، وكل متغيرات البيئة اللي `config.js` بيحتاجها موجودة (اللي ناقص منها اختياري)، `healthCheckPath` مطابق للـ route، والحقول `autoDeployTrigger` و`branch` متأكدة منها من وثائق Render. ما قدرتش أفحصه على الـ JSON schema الرسمي لأن `render.com` مش متاح من الـ sandbox.

## حالة كل حاجة

**جرّبته** (على الـ sandbox):
- `server`: `npm run lint` rc=0 · `npm test` **107/107** · `npm run test:vitest` **10/10** (نفس أرقام `CHANGES.md`، مفيش تغيير لأني ماغيّرتش كود).
- `scripts/smoke.sh` على الـ API الحقيقي (`NODE_ENV=test`، `CORS_ORIGINS` متحدد) + نسخة محلية من الواجهة بـ `wrangler pages dev` (محاكاة Cloudflare Pages بـ workerd، بتطبّق `_headers` وبتشغّل `functions/`) + Supabase مزيّف بيرد 200 على `kitabi_shipping`: **16 PASS / 0 FAIL / 0 SKIP، exit 0**.
- حالات فشل متعمّدة (عشان أتأكد إن الـ PASS مش وهمي): (أ) API بـ `CORS_ORIGINS` مش فيه الواجهة وحد كتابة 500 ← 5 FAIL (CORS وWS وrate limit و2 connect-src) و**exit 1** · (ب) API واقع ← 11 FAIL و exit 1 · (ج) من غير متغيرات ← exit 2 · (د) `SKIP_RATE_LIMIT=1` ← SKIP مش PASS. وفي أول تشغيل لقيت bug عندي في فحص الـ 429 (`-o /dev/null` كان بيتطبّق على أول URL بس) واتصلّح.
- `keepalive.yml`: YAML صحيح، و`actionlint 1.7.7` من غير ملاحظات. سكريبتات الخطوتين اتشغّلت فعليًا (بـ `bash`) على الـ API والواجهة المحليين: URL فاضي ← warning و exit 0 · `http://evil.com` ← error و exit 1 · API شغّال ← 200 · API واقع ← exit 1 بعد 3 محاولات · ping الواجهة ← 200 / فشل.
- أوامر `sed` في الـ checklist (استبدال دومين الـ API في `_headers` و`index.html` و`config.js`) على نسخة مؤقتة: اشتغلت، ومفيش ولا مكان فضل فيه الدومين القديم.
- أمر البناء بتاع Pages: اتنفّذ `rm -rf ...` بنفس القايمة على نسخة، والباقي (`functions/` و`_headers` و`index.html`) فضل وخدمه wrangler.

**قراءة بس** (من وثائق قريتها دلوقتي، مش مجرّبة): `autoDeployTrigger` وسلوك "بدون checks = بدون deploy" (Render) · الخطة المجانية في Render: نوم بعد 15 دقيقة، ~دقيقة للصحيان، 750 ساعة للـ workspace (docs.render.com/free) · Cloudflare: `_headers` مش على Functions، حد 500 build/شهر، مفيش gate على CI في Pages · GitHub Actions: أقل فاصل 5 دقايق، التأخير/الإسقاط، إيقاف الـ schedule بعد 60 يوم في ريبو public · Supabase: إيقاف المشاريع المجانية لقلة النشاط خلال أسبوع · حصة 2000 دقيقة/شهر لـ GitHub Free private (من معلوماتي ومن مصدر ثانوي، راجعها في Settings ← Billing).

**لازم يتجرّب عندك** (ماقدرتش أجرّبه هنا):
- **Cloudflare Pages الحقيقي** (مش محاكاته): إن `_headers` بيتطبّق فعلًا، وأمر البناء، والدومين الفعلي.
- **Render الحقيقي**: الـ Blueprint نفسه، `checksPass` فعلًا بيستنى الـ CI، الدومين الفعلي للخدمة (ممكن مايبقاش `kitabi-api.onrender.com`)، وأول طلب بعد النوم (الـ smoke مهلته 90 ثانية لأول طلب، ماجرّبتش الـ cold start الحقيقي).
- `smoke.sh` على **https/wss** حقيقي (أنا جرّبته على http/ws على localhost). ومن Windows/macOS (على Linux بس هنا).
- بند الـ HSTS في الـ smoke بيفحص وجود الترويسة بـ `max-age >= سنة` بس (المتصفح بيتجاهلها على http).
- `keepalive.yml` على GitHub فعلًا (الـ schedule نفسه): التأخير، والدقايق المستهلكة.
- اختبار المتصفح اليدوي (Console CSP / WebSocket بعد تسجيل الدخول): في الـ checklist خطوة 9.

## سطور جاهزة

### `CHANGES.md`

```md
## النشر التلقائي + smoke test (شات D)
- `scripts/smoke.sh`: بيفحص بعد النشر `/api/health` للواجهة والـ API، CORS preflight (أصل مسموح/غريب)، CSP/HSTS/nosniff، `connect-src` فيها دومين الـ API (في `_headers` وفي `<meta>`)، WebSocket (أصل غلط ← 403)، و429 على الـ rate limit. PASS/FAIL لكل بند وexit 1 لو في FAIL. جُرّب محليًا: 16/16 (+ حالات فشل متعمّدة).
- `.github/workflows/keepalive.yml`: ping لـ `/api/health` كل ~10 دقايق لتخفيف cold start على Render المجاني (الـ URL من secret/variable `KEEPALIVE_API_URL`). حدوده في رأس الملف و`DEPLOY.md` (best-effort، ومش مناسب لريبو private على Free).
- `render.yaml`: `autoDeployTrigger: checksPass` (بدل `autoDeploy: true`)، `npm ci`، `NODE_VERSION=22` (نفس الـ CI)، `branch: main`.
- `DEPLOY.md` اتكتب من جديد (ترتيب CORS_ORIGINS وconnect-src وAPI_URL، After CI checks pass، حدود الخطة المجانية) + `docs/DEPLOYMENT_CHECKLIST.md` (خطوات التنفيذ اليدوي بالترتيب).
- أمر البناء على Pages بقى `rm -rf server supabase tests docs frontend scripts .github render.yaml CONTRACT.md README.md DEPLOY.md supabase_*.sql`.
```

### `README.md` (3 تعديلات صغيرة، الملف مش ملكي)

1. سطر الـ build command في قسم "5. Deploy" (حوالي السطر 258): بدّل `rm -rf server supabase tests docs frontend render.yaml CONTRACT.md README.md CHANGES.md` بـ
   `rm -rf server supabase tests docs frontend scripts .github render.yaml CONTRACT.md README.md DEPLOY.md supabase_*.sql`
2. سطر Render في نفس القسم (حوالي 266): `... health check `/api/health`, auto-deploy)` ← `... health check `/api/health`, auto-deploy after CI checks pass via `autoDeployTrigger: checksPass`). See DEPLOY.md and docs/DEPLOYMENT_CHECKLIST.md; verify with scripts/smoke.sh.`
3. الـ diagram (حوالي السطر 78) `Render["Render (Node 20 + Express)"]` ← `Node 22`. وفي شجرة "Repository layout" ضيف سطر: `scripts/                    smoke.sh (post-deploy checks)` وتحت `ci.yml`: `.github/workflows/keepalive.yml   Render free-tier keep-alive ping`.

### `docs/TECHNICAL_REPORT.md` (القسم 11)

الجملة "Deployments are not yet gated on CI results" ← "The API deploy on Render is gated on CI (`autoDeployTrigger: checksPass`); the Cloudflare Pages deploy is not gated by CI, so branch protection on `main` (PR + required checks) is the gate there." وفي آخر الفقرة: "A scheduled keep-alive workflow pings `/api/health` to soften free-tier cold starts (best-effort)."

### `.github/workflows/ci.yml`

مفيش تعديل مطلوب. تنبيه بس: مع `checksPass` أي job بيفشل (حتى E2E لأسباب بيئة) بيمنع نشر الـ API، حتى لو الـ API نفسه سليم.

## محتاجه من شات تاني / تنبيهات للدمج

- **أي شات بيغيّر `_headers` أو `<meta>` CSP في `index.html`**: الـ smoke بيتوقّع في `connect-src` توكنات كاملة منفصلة `https://<api>` و`wss://<api>` (زي الموجود)، في الملفين. وأي تغيير في دومين الـ API لازم يتعمل في `_headers` و`index.html` و`config.js` مع بعض.
- **شات الـ server (لو بيغيّر الـ middleware)**: الـ smoke معتمد على: `/api/health` بيرد 200 + `status:"ok"` + `timestamp` + `no-store` · CORS بيرجّع `Access-Control-Allow-Origin` للأصل المسموح بس وبيحذفه للغريب · `/ws` بيرد 403 لأصل غلط و101 لأصل مسموح · الـ rate limit بيرجّع 429 وجسم فيه `RATE_LIMITED` وحد الكتابة الافتراضي (60) أقل من `RL_REQUESTS` (80) · ترويسات helmet (CSP وHSTS وnosniff) على `/api/health`.
- **اسم الخدمة على Render**: الدومين الفعلي لازم يتأكد بعد أول deploy. أي شات تاني بيكتب `kitabi-api.onrender.com` في نصوص لازم يتصحّح لو اختلف.
- **اللي لاحظته وماغيّرتوش (مش بتاعي)**: `config.js` فيه `API_URL: ""` يعني الواجهة المنشورة دلوقتي Supabase-only لحد خطوة 5 في الـ checklist · معاينة `develop` بتستخدم نفس `config.js` يعني نفس Supabase ونفس الـ API (مفيش staging) · `docs/TECHNICAL_REPORT.md` بيقول إن الـ CI "لسه ماشتغلش على GitHub"، يتحدّث بعد أول run.
