# Deployment checklist: كتابي (Cloudflare Pages + Render)

خطوات بتنفّذها بإيدك **بالترتيب**. الشرح والأسباب في [`DEPLOY.md`](../DEPLOY.md). الترتيب مهم لأن الـ API محتاج دومين الواجهة (CORS) والواجهة محتاجة دومين الـ API (CSP و`API_URL`).

على Windows استخدم Git Bash أو WSL للأوامر دي. على macOS: `sed -i ''` بدل `sed -i`.

قيمتين هتدوّنهم أثناء الشغل وبتستخدمهم في الأوامر:

```bash
PAGES_URL=https://<من لوحة Cloudflare>.pages.dev     # خطوة 3
API_URL=https://<من لوحة Render>.onrender.com        # خطوة 4
```

## 0) قبل ما تبدأ

- [ ] حسابات جاهزة: GitHub · Cloudflare · Render · Supabase (مشروع شغّال والـ migrations متطبّقة) · Cloudinary · Resend (للإيميلات، اختياري).
- [ ] القيم السرية جاهزة (هتدخلها في Render بس، مش في Git): `SUPABASE_SERVICE_ROLE_KEY` · `CLOUDINARY_API_SECRET` · `RESEND_API_KEY` · `CRON_SECRET` (24 حرف+).
- [ ] على جهازك: `git` و`curl` و`bash` (و`gh` اختياري).

## 1) اختبار محلي قبل الرفع

```bash
cd server && npm ci && npm run lint && npm test && npm run test:vitest && cd ..
cd tests && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci && npm test && cd ..
cd frontend && npm install && npm run lint && npm test && npm run build && cd ..
```

- [ ] كلهم أخضر (لو حاجة فشلت، CI هيفشل وRender مش هينشر الـ API).

## 2) git وGitHub

```bash
git init -b main
git add .
git status                      # تأكد: مفيش .env ولا node_modules
git commit -m "chore: initial commit"
git branch develop
gh repo create kitabi --private --source=. --remote=origin --push    # أو: git remote add origin ... && git push -u origin main
git push -u origin develop
```

- [ ] الريبو على GitHub وفيه `main` و`develop`.
- [ ] الـ CI (Actions ← CI) اشتغل على `main` وكل الـ jobs خضر (مرة واحدة على الأقل، عشان أسماء الـ checks تظهر في الخطوة بعدها).
- [ ] Settings ← Branches ← Add branch protection rule لـ `main`: *Require a pull request before merging* + *Require status checks to pass before merging* (اختار الأربع jobs بتاعة `ci.yml`).
- [ ] ريبو private على خطة Free؟ اقرأ حدود الـ keep-alive في `DEPLOY.md` (القسم 5) قبل الخطوة 7.

## 3) Cloudflare Pages (الواجهة)

لوحة Cloudflare ← Workers & Pages ← Create ← Pages ← Connect to Git ← ريبو `kitabi`:

- [ ] Production branch: `main` · Framework preset: None · Build output directory: `/`
- [ ] Build command (بالظبط):

```
rm -rf server supabase tests docs frontend scripts .github render.yaml CONTRACT.md README.md DEPLOY.md CHANGES.md CONTRIBUTING.md اقرأني_خطوات_التشغيل.md supabase_*.sql
```

- [ ] (اختياري) Environment variables لـ Production وPreview: `SUPABASE_URL` و`SUPABASE_KEY` (من غيرهم بيستخدم قيم `config.js`).
- [ ] Save and Deploy، ودوّن الدومين الفعلي من اللوحة في `PAGES_URL`.
- [ ] Settings ← Builds ← Branch control: Preview على `develop` (أو All non-production branches).

```bash
curl -i "$PAGES_URL/api/health"
# متوقّع: HTTP 200 و {"status":"ok",...,"checks":{"supabase":{"ok":true,...}}}
# 503 = Supabase مش متاح: شوف checks.supabase.error في الرد

curl -sI "$PAGES_URL/" | grep -i -E 'content-security-policy|strict-transport-security|x-content-type-options'
# متوقّع: التلات ترويسات ظاهرين (من _headers)
```

- [ ] الاتنين تمام.

## 4) Render (الـ API)

Render Dashboard ← New ← Blueprint ← ريبو `kitabi`. (`render.yaml` فيه: `rootDir: server`، `npm ci`، `healthCheckPath: /api/health`، `branch: main`، `autoDeployTrigger: checksPass`، `NODE_VERSION=22`.)

املأ القيم اللي `sync: false`:

- [ ] `CORS_ORIGINS` = `PAGES_URL` ودومين develop، مفصولين بفاصلة، **أصول بس** (من غير `/` في الآخر ولا مسار ولا `*`)، مثال: `https://kitabi.pages.dev,https://develop.kitabi.pages.dev`
- [ ] `SITE_URL` = `PAGES_URL`
- [ ] `SUPABASE_URL` = `https://<ref>.supabase.co` · `SUPABASE_SERVICE_ROLE_KEY`
- [ ] `CLOUDINARY_CLOUD_NAME` و`CLOUDINARY_API_KEY` و`CLOUDINARY_API_SECRET` (التلاتة مع بعض)
- [ ] `RESEND_API_KEY` و`MAIL_FROM` (الاتنين مع بعض، أو سيبهم فاضيين) · `ADMIN_REPORT_EMAILS` · `CRON_SECRET`
- [ ] أول deploy خلص (Logs فيها `[kitabi-api] شغّال (production)`). لو الـ deploy فشل، افتح Logs: أغلب الأسباب `إعدادات غلط:` وتحتها اسم المتغير.
- [ ] لو الـ deploy مستني CI: شغّل CI مرة (push أو Re-run في Actions)، أو اعمل **Manual Deploy** من Render.
- [ ] دوّن الدومين الفعلي من اللوحة في `API_URL`.

```bash
curl -i "$API_URL/api/health"          # ممكن ياخد حوالي دقيقة لو الخدمة نايمة
# متوقّع: 200 و {"status":"ok","timestamp":...,"uptime":...}

curl -si -X OPTIONS "$API_URL/api/v1/listings" \
  -H "Origin: $PAGES_URL" -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: authorization,content-type' | grep -i '^access-control-allow-origin'
# متوقّع: access-control-allow-origin: <PAGES_URL بالظبط>
```

- [ ] الاتنين تمام. (لسه متربطش بالواجهة: `API_URL` في `config.js` فاضي، فالموقع شغّال Supabase-only.)

## 5) ربط الواجهة بالـ API (commit واحد)

التلات أماكن لازم يتغيّروا مع بعض: `connect-src` في `_headers` و`index.html`، و`API_URL` في `config.js`.

```bash
git switch develop
API_HOST=kitabi-api.onrender.com        # بدّلها بالدومين الفعلي من غير https://
sed -i "s#kitabi-api.onrender.com#$API_HOST#g" _headers index.html
sed -i "s#API_URL: \"\"#API_URL: \"https://$API_HOST\"#" config.js
git diff _headers index.html config.js   # راجع: connect-src فيها https:// و wss:// لدومين الـ API
git commit -am "chore: point frontend at the API"
git push
```

- [ ] افتح PR من `develop` لـ `main`، استنى CI أخضر، وادمج.
- [ ] Cloudflare Pages: Deployments ← آخر deploy لـ `main` نجح (الواجهة بتنزل فورًا بعد الدمج).
- [ ] Render: الـ deploy اتعمل بعد ما CI خلص (لو مفيش deploy، راجع القسم 3 في `DEPLOY.md`).

## 6) Supabase

- [ ] Authentication ← URL Configuration: ضيف `PAGES_URL` و`PAGES_URL/**` (وكمان دومين develop) في Site URL / Redirect URLs.

## 7) Keep-alive (cold start على Render المجاني)

```bash
gh variable set KEEPALIVE_API_URL --body "$API_URL"        # أو: gh secret set KEEPALIVE_API_URL --body "$API_URL"
gh variable set KEEPALIVE_FRONT_URL --body "$PAGES_URL"     # اختياري
gh workflow run keepalive.yml
gh run list --workflow keepalive.yml --limit 3
```

- [ ] الـ run الأول نجح. (الـ workflow لازم يكون على `main` عشان `gh workflow run` والـ schedule يشتغلوا.)
- [ ] ريبو private على Free؟ بدّل الـ workflow بـ pinger خارجي (cron-job.org / UptimeRobot كل 10 دقايق على `$API_URL/api/health`)، أو اعمل `gh variable set KEEPALIVE_ENABLED --body false`.

## 8) Smoke test (آخر خطوة)

```bash
FRONT_URL="$PAGES_URL" API_URL="$API_URL" bash scripts/smoke.sh
echo "exit=$?"
```

- [ ] `الخلاصة: PASS=16 FAIL=0 SKIP=0` و`exit=0`. (16 بند، تحقّقت منهم محليًا. لو غيّرت `ALLOWED_ORIGIN` أو `SKIP_RATE_LIMIT` العدد بيتغيّر.)
- [ ] أي FAIL: جدول الأعراض في `DEPLOY.md` (القسم 7).

**تنبيه**: بند الـ rate limit بيبعت ~80 `POST` لمسار مش موجود لحد ما يرد 429، وبعدها أي كتابة من نفس الـ IP بتتردّ 429 لحد ما النافذة تخلص (الافتراضي 15 دقيقة). لو هتختبر الطلبات من المتصفح بعدها، استنى ربع ساعة، أو شغّل الـ smoke بـ `SKIP_RATE_LIMIT=1`.

## 9) اختبار يدوي من المتصفح (الـ smoke مبيغطّيش ده)

- [ ] افتح `PAGES_URL` وDevTools ← Console: مفيش أخطاء `Content Security Policy`.
- [ ] سجّل دخول، وتأكد في Network ← WS إن الاتصال بـ `<API>/ws` فتح (101) وجاب `ready`.
- [ ] جرّب إنشاء طلب أو إعلان (بتروح للـ API) واتأكد إنه اتسجّل.

## Rollback

- الواجهة: Cloudflare Pages ← Deployments ← اختار deploy قديم وارجع له (Rollback) ([Rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/)).
- الـ API: Render ← Deploys ← Rollback (على الخطة المجانية لآخر deploy تانيين بس، حسب [وثيقة Render](https://render.com/docs/free)). أو `git revert` + PR.
- لو الواجهة شغّالة بـ `API_URL` والـ API واقع: رجّع `API_URL: ""` في `config.js` (يرجّع Supabase-only) وادمج.
