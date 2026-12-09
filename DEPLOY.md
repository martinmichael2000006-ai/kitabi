# كتابي: git + النشر (Cloudflare Pages للواجهة + Render للـ API)

> خطوات التنفيذ بالترتيب (أوامر وتحققات) في [`docs/DEPLOYMENT_CHECKLIST.md`](docs/DEPLOYMENT_CHECKLIST.md). الملف ده بيشرح **إزاي الحاجات شغّالة وليه الترتيب مهم**.

## 0) اللي بيحصل لما تعمل push على `main`

| | الواجهة (Cloudflare Pages) | الـ API (Render) |
|---|---|---|
| بيتنشر من | فولدر `frontend/` (Root directory = `frontend`، البناء `npm ci && npm run build`، الإخراج `dist`). فيه تطبيق Vue + الواجهة القديمة (legacy) منسوخة جواه بنفس البايتات (شوف 8) | فولدر `server/` (`rootDir` في `render.yaml`) |
| الـ trigger | أي push على `main` = نشر إنتاج، وعلى باقي الفروع (زي `develop`) = معاينة | `autoDeployTrigger: checksPass` في `render.yaml` |
| مستني CI؟ | **لأ.** Pages بيبني على الـ push مباشرة. مفيش إعداد "After CI checks pass" في Pages Git integration (مش لاقيه في وثائقها). اللي بيحميك هنا هو حماية فرع `main` (PR + CI أخضر قبل الدمج) | **أيوه** (After CI Checks Pass، تفاصيله في 3). لازم كل الـ checks اللي Render بيكتشفها تعدّي |
| بعد النشر | `https://kitabi.pages.dev` (الاسم الفعلي بيظهر في لوحة Pages) | `https://<service>.onrender.com`، وبيوجّه الترافيك للنسخة الجديدة بعد ما `/api/health` يرد |

يعني ترتيب الأحداث على merge لـ `main`: الواجهة بتنزل فورًا، والـ API بينزل بعد ما CI يخلص أخضر. لو الواجهة والـ API اتغيّروا مع بعض (مثلًا endpoint جديد)، الواجهة ممكن تسبق الـ API بدقايق: خلّي التغييرات متوافقة للخلف أو ادمج الـ API الأول.

## 1) أوامر git (ريبو جديد، فرعين main وdevelop)

من جذر المشروع (فيه `index.html` القديم وفولدر `frontend/`):

```bash
git init -b main
git add .
git status                       # تأكد إن مفيش .env ولا node_modules في القايمة
git commit -m "chore: initial commit"

git branch develop               # develop بيبدأ من نفس نقطة main

# أنشئ ريبو فاضي على GitHub (من غير README/.gitignore) وبعدين:
git remote add origin git@github.com:<user>/kitabi.git
git push -u origin main
git push -u origin develop
```

بالـ GitHub CLI بدل الريموت اليدوي:

```bash
gh repo create kitabi --private --source=. --remote=origin --push   # بيرفع main
git push -u origin develop
```

الشغل اليومي: `git switch develop` ← شغّل وcommit ← PR من `develop` لـ `main`. الدمج في `main` = نشر على الإنتاج.

**حماية `main`** (GitHub ← Settings ← Branches ← Add branch protection rule لـ `main`): فعّل *Require a pull request before merging* و*Require status checks to pass before merging*، واختار الـ checks من `ci.yml`: `Backend (node:test + Vitest/supertest)` و`Frontend unit (Vitest + jsdom)` و`Frontend Vue (node:test + vite build)` و`E2E (Playwright / Chromium)`. (الـ checks بتظهر في القايمة بعد ما تتشغّل مرة على الأقل.) ده البديل لـ "After CI checks pass" على جانب الواجهة.

## 2) ربط Cloudflare Pages بـ GitHub (نشر تلقائي على main)

1. Cloudflare Dashboard ← **Workers & Pages** ← **Create** ← **Pages** ← **Connect to Git**.
2. اعمل Authorize لـ GitHub واختار ريبو `kitabi` (أو "All repositories" لو الريبو مش ظاهر).
3. الإعدادات:
   - **Project name**: `kitabi` (الدومين المتوقّع `kitabi.pages.dev`. لو الاسم مأخوذ Cloudflare بيدّيك اسم تاني: **الدومين الفعلي هو اللي بيظهر في اللوحة**، وهو اللي بيتحط في `CORS_ORIGINS`).
   - **Production branch**: `main`.
   - **Framework preset**: None.
   - **Root directory (advanced)**: `frontend`.
   - **Build command**: `npm ci && npm run build` (الـ `postbuild` بيشغّل `build/checkDist.js` تلقائي: لو ملف legacy اتغيّر أو الـ CSP مش متسقة أو دومين الـ API ناقص من `connect-src` الـ build بيفشل والنشر بيقف).
   - **Build output directory**: `dist`.
   - **Environment variable** (Production وPreview): `NODE_VERSION` = `22` (Vite 7 محتاج Node 20.19 أو أحدث. فولدر `frontend/` فيه كمان `.node-version`).
   (مفيش أمر `rm -rf ...` تاني: بيتنشر `frontend/dist` بس، فـ `server/` و`supabase/` والتوثيق ما بيتنشروش أصلًا. ريبو Git بيتعمله clone كامل، فالـ build بيقرا الواجهة القديمة من `../` عادي.)
4. قبل **Save and Deploy** افتح **Environment variables** وضيف (لـ Production وPreview) لو عايز تغيّر القيم الافتراضية بتاعة `functions/api/health.js` (الدوال بتتاخد من `frontend/functions/`):
   - `SUPABASE_URL` = `https://<ref>.supabase.co`
   - `SUPABASE_KEY` = المفتاح الـ publishable (نفس اللي في `config.js`)
   (اختياريين: من غيرهم الدالة بتستخدم قيم `config.js`. أي تغيير فيهم محتاج Retry deployment.)
5. اضغط **Save and Deploy**.
6. **فرع develop**: Settings ← Builds ← **Branch control** ← خلي Preview deployments على "All non-production branches" (أو اختار `develop` بس). كل push على `develop` بيطلع على `https://develop.<project>.pages.dev`.

ملاحظات:
- **الحصة**: الخطة المجانية 500 build في الشهر ([Limits](https://developers.cloudflare.com/pages/platform/limits/)). كل push على أي فرع بيحسب build.
- **`functions/`**: لما Root directory = `frontend`، Pages بيدوّر على `frontend/functions/`، فيه نسخة طبق الأصل من `functions/` اللي في الجذر (اختبارات `frontend/tests` بتفشل لو اختلفوا). عدّل الاتنين مع بعض.
- **`_headers` و`_redirects`** بييجوا من `frontend/public/` وبيتنسخوا في `dist/`. `frontend/public/_headers` لازم يفضل نفس `_headers` اللي في الجذر (مصدر واحد للـ CSP، والاختبار بيفحص ده).
- **`_headers` ما بيتطبّقش على ردود Pages Functions** ([وثيقة Headers](https://developers.cloudflare.com/pages/configuration/headers/)). يعني `/api/health` بتاع الواجهة مش هيرجع CSP/HSTS. الترويسات بتتفحص على الصفحات الثابتة (`/`) وده اللي `scripts/smoke.sh` بيعمله.
- **`develop` بيستخدم نفس `config.js`**: يعني نفس Supabase ونفس `API_URL`. معاينة `develop` بتكتب على بيانات الإنتاج. مفيش staging منفصل في الإعداد ده.
- لو عايز توقّف النشر التلقائي مؤقتًا: [Disable automatic deployments](https://developers.cloudflare.com/pages/configuration/git-integration/#disable-automatic-deployments).

## 3) ربط Render بـ GitHub (نشر تلقائي لـ API)

الإعدادات كلها في `render.yaml` (Blueprint)، الخدمة `kitabi-api`، خطة `free`، `rootDir: server`، `branch: main`.

1. Render Dashboard ← **New** ← **Blueprint** ← اختار ريبو `kitabi` (Render GitHub App لازم يكون له صلاحية على الريبو).
2. Render هيطلب القيم اللي `sync: false` (أسرار ومتغيرات بتدخلها بإيدك): راجع جدول 4 تحت. **`CORS_ORIGINS` لازم يتملّى صح قبل أول deploy** (غلط فيه = السيرفر يرفض يقلّع، شوف 4).
3. بعد أول deploy افتح `https://<service>.onrender.com/api/health` (لازم يرد `{"status":"ok",...}`).

### "After CI checks pass"

- في `render.yaml`: `autoDeployTrigger: checksPass` (بديل الحقل القديم `autoDeploy`، ومعناه "Render بينشر بس لو كل الـ CI checks على الـ branch عدّت"). الخيارات: `commit` (نشر فوري على كل commit، زي `autoDeploy: true` القديم) · `checksPass` · `off` ([Blueprint spec](https://render.com/docs/blueprint-spec)).
- من اللوحة (لو الخدمة اتعملت بدون Blueprint): Service ← **Settings** ← **Auto-Deploy** ← **After CI Checks Pass**.
- Render بيكتشف الـ checks من GitHub Actions. **لو مكتشفش ولا check، أو أي check فشل، مبينشرش** ([وثيقة CI/CD](https://render.com/articles/how-to-implement-continuous-deployment-in-your-development-workflow)). `ci.yml` بيشتغل على كل push لـ `main`، فالـ checks هتكون موجودة. ومعنى "أي check" إن E2E أو أي job تاني لو فشل (حتى لأسباب بيئة) الـ API مش هيتنشر: افتح الـ Actions وأعد التشغيل، أو من Render اعمل **Manual Deploy**.
- لو عايز نشر فوري من غير انتظار CI: غيّر السطر لـ `autoDeployTrigger: commit`.

## 4) ترتيب الإعداد: CORS_ORIGINS وconnect-src والمتغيرات

الاعتماديات بتدور في دايرة صغيرة (الـ API محتاج يعرف دومين الواجهة، والواجهة محتاجة تعرف دومين الـ API)، فالترتيب ده بيكسرها:

1. **Pages الأول** (`API_URL` فاضي في `config.js` = الواجهة بتشتغل Supabase-only، آمن). من اللوحة دوّن الدومين الفعلي: `https://<pages>.pages.dev`.
2. **Render ثانيًا** بـ `CORS_ORIGINS` = دومينات الواجهة، وبعد أول deploy دوّن الدومين الفعلي للـ API.
3. **الواجهة ترجع للـ API** (commit واحد): `connect-src` في `frontend/public/_headers` (ونفس السطر في `_headers` الجذر) **و**`<meta>` في `index.html` القديم **و**ثابت `CSP` في `frontend/build/legacyPlugin.js` + `API_URL` في `config.js`. الـ build بيتأكد إنهم متسقين.
4. Supabase Redirect URLs.
5. `scripts/smoke.sh`.

| المتغير / الإعداد | فين | القيمة | بيتقرا من | لو غلط |
|---|---|---|---|---|
| `CORS_ORIGINS` | Render (Environment) | أصول مفصولة بفاصلة، **أصل بس** (`https://kitabi.pages.dev`، من غير `/` في الآخر ولا مسار ولا `*`). حط دومين الإنتاج ودومين `develop` (`https://develop.kitabi.pages.dev`) ودومينك الخاص لو عندك. مفيش wildcards: دومينات المعاينة الفردية (`https://<hash>.kitabi.pages.dev`) مش هتتسمح | `server/src/config.js`، وبيتفحص على CORS **وعلى WebSocket** (`/ws`) | قيمة مش أصل صحيح = السيرفر **مبيقلّعش** (`ConfigError`) وdeploy Render بيفشل. أصل ناقص = المتصفح بيحجب الطلبات (CORS) والـ WebSocket بيترفض 403 |
| `SITE_URL` | Render | أصل الواجهة (`https://kitabi.pages.dev`) | زر الإيميل | الإيميل بيطلع من غير رابط صح |
| `NODE_ENV` | Render | `production` (موجود في `render.yaml`) | `config.js` | تحذيرات الإقلاع الخاصة بالإنتاج مش هتظهر |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | Render | من Supabase (المفتاح سر، يتدخل في لوحة Render بس) | `requireAuth`/`requireRole` | `500` على الـ routes المحمية |
| `CLOUDINARY_*` (التلاتة) | Render | من Cloudinary (التلاتة مع بعض أو ولا واحد) | رفع الصور | `500` على الرفع و`POST /api/v1/listings` |
| `RESEND_API_KEY` + `MAIL_FROM` (الاتنين مع بعض) | Render | دومين متحقَّق في Resend | الإيميلات | الإيميلات متوقّفة (الطلبات بتشتغل) |
| `ADMIN_REPORT_EMAILS` / `CRON_SECRET` | Render | إيميلات الأدمن / سر 24 حرف+ | التقرير الأسبوعي | التقرير متوقّف. على الخطة المجانية الخدمة بتنام فالمجدول الداخلي مش مضمون، استخدم cron خارجي بـ `POST /api/v1/jobs/weekly-report` |
| `connect-src` | **`frontend/public/_headers` (+ `_headers` الجذر) و`<meta>` في `index.html` القديم (بيتنشر كـ `legacy.html`) و`CSP` في `build/legacyPlugin.js` (الـ `<meta>` بتاع Vue)** | `https://<api-domain> wss://<api-domain>` (الموجود دلوقتي `kitabi-api.onrender.com`) | المتصفح (كلهم بيتطبّقوا مع بعض، فالأضيق هو اللي بيحكم) | المتصفح بيحجب الطلبات والـ WebSocket (Console: "violates the Content Security Policy") |
| `API_URL` | `config.js` (⚠️ فاضي لحد ما تملاه إنت) | `https://<api-domain>` من غير `/` في الآخر | `api.js` و`realtime.js` + Vue (`src/config.js`) | فاضي = الواجهة بتتجاهل الـ API. مضبوط والـ API واقع = إنشاء الطلب/الإعلان بيفشل (مفيش رجوع تلقائي لـ RPC عن قصد، شوف `CONTRACT.md`) |
| Supabase ← Authentication ← URL Configuration | لوحة Supabase | `https://<pages>.pages.dev` و`https://<pages>.pages.dev/**` (وكمان دومين develop) في Site URL / Redirect URLs (لازم الـ `/**` موجود: تسجيل الدخول بجوجل من صفحات legacy بيرجع لـ `/legacy` مش للجذر) | تسجيل الدخول | روابط تأكيد الإيميل/إعادة تعيين كلمة السر بتروح لدومين غلط |

> **اسم الخدمة ≠ الدومين دايمًا.** الدومين الفعلي لخدمة Render بيظهر في لوحتها بعد أول deploy. لو مش `kitabi-api.onrender.com` بدّله في `frontend/public/_headers` (و`_headers` الجذر) و`index.html` القديم و`build/legacyPlugin.js` و`config.js` (4 أماكن) وإلا الـ CSP هيحجب الاتصال.

`scripts/smoke.sh` بيفحص كل التطابقات دي (CORS للأصل المسموح والغريب، WebSocket، `connect-src` في الترويسة والـ `<meta>`)، فاستخدمه بعد أي تغيير في الدومينات.

## 5) Render المجاني: cold start والحدود

حسب [وثيقة Render](https://render.com/docs/free):

- الخدمة المجانية **بتنام بعد 15 دقيقة من غير ترافيك وارد** (HTTP أو رسائل WebSocket على اتصال مفتوح) وبتصحى في حوالي دقيقة عند أول طلب. Render ممكن كمان يعيد تشغيلها في أي وقت.
- **750 ساعة مجانية في الشهر للـ workspace كله** (مش لكل خدمة). خدمة واحدة شغّالة طول الشهر بتاخد حوالي 720–744 ساعة؛ لو خلصت الساعات Render بيوقّف كل الخدمات المجانية لحد أول الشهر اللي بعده.
- **الـ filesystem مؤقت**، وكل حالة الـ API في الذاكرة (عدّادات الـ rate limit، غرف الـ WebSocket، طابور الإيميلات): بتتصفّر مع كل نوم أو restart أو deploy. والـ rate limit مصمّم لنسخة واحدة بس.

**حل cold start**: `.github/workflows/keepalive.yml` بيبعت `GET /api/health` كل ~10 دقايق. الإعداد: GitHub ← Settings ← Secrets and variables ← Actions ← `KEEPALIVE_API_URL` (Secret أو Variable)، وبشكل اختياري `KEEPALIVE_FRONT_URL` (Variable) و`KEEPALIVE_ENABLED=false` للإيقاف. حدوده (مكتوبة بالتفصيل في رأس الملف):

- GitHub بيأجّل أو يسقّط الـ scheduled runs أحيانًا (best-effort، وأقل فاصل 5 دقايق)، فده تخفيف مش ضمان.
- ريبو public: الـ schedule بيتوقّف بعد 60 يوم من غير نشاط. ريبو private على خطة Free: حصة 2000 دقيقة/شهر مش هتكفي (ping كل 10 دقايق ≈ 4320 run في الشهر، كل run دقيقة على الأقل). الحل: ريبو public أو pinger خارجي (cron-job.org أو UptimeRobot) بدل الـ workflow.
- بيصحّي الـ API بس. ping الواجهة الاختياري بيعمل طلب على Supabase REST، وده ممكن يساعد إن مشروع Supabase المجاني ما يتوقّفش لقلة النشاط ([Project pausing](https://supabase.com/docs/guides/platform/pausing-projects)) بس مش مضمون.

## 6) `/api/health`: فيه اتنين، وبيفحصوا حاجات مختلفة عن قصد

| | الواجهة `functions/api/health.js` | الـ API `server/src/app.js` |
|---|---|---|
| الرد | `{status:"ok"\|"degraded", timestamp, checks:{supabase:{ok,http,ms,error}}}` | `{status:"ok", timestamp, uptime}` |
| الكود | 200 لو Supabase REST شغّال، 503 لو لأ | 200 طول ما العملية شغّالة |
| بيفحص Supabase؟ | أيوه (`kitabi_shipping?limit=1`) | لأ (فحص حياة بس، عشان Render ميعتبرش الخدمة واقعة بسبب Supabase) |
| ترويسات | `Content-Type: application/json`، `Cache-Control: no-store` | نفس الاتنين + ترويسات helmet |

المشترك: JSON، `no-store`، حقلا `status` و`timestamp`. `smoke.sh` بيفحص الاتنين.

## 7) تحقق وأعراض

```bash
FRONT_URL=https://kitabi.pages.dev API_URL=https://kitabi-api.onrender.com scripts/smoke.sh
```

(على Windows: Git Bash أو WSL.) بيطبع PASS/FAIL لكل بند وبيرجّع كود خروج 1 لو في FAIL. **تنبيه**: آخر بند (rate limit) بيبعت ~80 `POST` لمسار مش موجود لحد ما الـ API يرد 429، وبعدها أي كتابة من نفس الـ IP هتتردّ 429 لحد ما نافذة الـ rate limit تخلص (الافتراضي 15 دقيقة). `SKIP_RATE_LIMIT=1` بيتخطّاه.

| العرض | السبب المحتمل |
|---|---|
| `front: /api/health` = 503 | `supabase_http_<كود>` Supabase رفض (مفتاح/جدول/RLS) · `supabase_timeout`/`supabase_unreachable` مش واصل (أو المشروع Paused) |
| `api: /api/health` أول مرة بطيء (30–60ث) | cold start (الخدمة كانت نايمة). وبعدها المفروض يبقى سريع |
| `cors: preflight من origin مسموح` فشل | الأصل مش في `CORS_ORIGINS` (أصل بس، من غير `/`) |
| `ws: ... origin مسموح = 101` فشل | نفس سبب CORS، أو الـ API مش واصل، أو المسار مش `/ws` |
| `connect-src` فشل | دومين الـ API مش متحط (https **و**wss) في `_headers` أو في `<meta>` بتاع `index.html` القديم أو في `build/legacyPlugin.js` (وكمان `npm run build` بيقولك أنهي واحد) |
| `rate limit` ما رجّعش 429 | `RATE_LIMIT_WRITE_MAX` أكبر من عدد الطلبات (`RL_REQUESTS`)، أو الخدمة بتتعمل restart بين الطلبات |

## 8) الواجهة القديمة (legacy) جوه نفس النشر

`build/legacyStatic.js` (بلجن Vite) بينسخ في `dist/` من غير أي تعديل (نفس البايتات، `build/checkDist.js` بيقارن sha256): `app.css` `ui.css` `shop.css` `lib/page-flip.css` وكل سكريبتات legacy (`app.js` `reader.js` `community.js` `profile.js` `shop.js` `admin.js`...) و`lang/` و`lib/` و`covers/` و`books/` و`config.js` و`theme-init.js` و`privacy.html` `terms.html` `legal.css` `check.html` `check.js`. الاسم الوحيد اللي بيتغيّر: `index.html` القديم بيتنشر كـ `legacy.html`، فرابطه `/legacy` (Pages بيشيل `.html`). `dist/index.html` هو بتاع Vue.

| الرابط | بيفتح |
|---|---|
| `/` وباقي مسارات Vue (`/library` `/store` `/cart` `/orders` `/admin`...) | تطبيق Vue (أي مسار مش ملف بيرجع `index.html` تلقائي من Pages، من غير قاعدة `/* ... 200`) |
| `/legacy` | الرئيسية القديمة |
| `/legacy#community` `#sell` `#profile` `#read/<id>` `#u/<id>` | صفحات legacy. `/community` `/sell` `/profile` `/read/..` `/u/..` بتتحوّل ليها من `_redirects` (302) |

**لازم حد يعمله جوه Vue (مش في الملفات دي):** لينكات الـ nav لصفحات legacy تبقى `<a href="/legacy#community">` عادية (تحميل كامل)، مش `<router-link>`. وكمان `src/router/legacy.js` بيحوّل `/#community` القديمة لـ `/community` جوه الراوتر (من غير ما يعدّي على `_redirects`)، فمسارات legacy في `routes.js` (`community` `sell` `profile` `read` `u`) لازم تعمل `window.location.replace('/legacy#...')`.

**حدود معروفة:** لينكات هيدر legacy نفسه (المكتبة، المتجر، السوق) بتفضل جوه legacy. تسجيل الدخول بجوجل أو المشاركة من جوه legacy بيستخدموا `location.pathname` فبيرجعوا/بيشاركوا `/legacy`. لو مسحت ملف من legacy، الـ build بيفشل بدل ما ينزل موقع ناقص.

**تجربة محلية بنفس ترويسات وتحويلات Pages:** `cd frontend && npm ci && npm run build && npx wrangler pages dev dist --port 8788`.

**Cloudflare Web Analytics:** ما تفعّلوش (auto-injection) من غير ما تضيف الدومين بتاعه في `script-src`، لأن الـ CSP بتمنع أي سكريبت مش من الموقع نفسه.
