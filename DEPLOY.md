# كتابي: git + النشر على Cloudflare Pages

## 1) أوامر git (ريبو جديد، فرعين main وdevelop)

من جذر المشروع (فيه `index.html`):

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

الشغل اليومي: `git switch develop` ← شغّل وcommit ← PR من `develop` لـ `main`. الدمج في `main` = نشر على الإنتاج. في GitHub: Settings ← Branches ← حط حماية على `main` (PR + نجاح CI).

## 2) ربط Cloudflare Pages بـ GitHub (نشر تلقائي على main)

1. Cloudflare Dashboard ← **Workers & Pages** ← **Create** ← **Pages** ← **Connect to Git**.
2. اعمل Authorize لـ GitHub واختار ريبو `kitabi` (أو "All repositories" لو الريبو مش ظاهر).
3. الإعدادات:
   - **Project name**: `kitabi` (الدومين هيبقى `kitabi.pages.dev`).
   - **Production branch**: `main`.
   - **Framework preset**: None.
   - **Build command**: `rm -rf server supabase tests docs frontend render.yaml CONTRACT.md README.md DEPLOY.md supabase_*.sql`
     (عشان كود الـ API وملفات SQL والتوثيق ما يتنشروش كملفات ثابتة. فولدر `functions/` لازم يفضل.)
   - **Build output directory**: `/`
4. قبل **Save and Deploy** افتح **Environment variables** وضيف (لـ Production وPreview):
   - `SUPABASE_URL` = `https://<ref>.supabase.co`
   - `SUPABASE_KEY` = المفتاح الـ publishable (نفس اللي في `config.js`)
5. اضغط **Save and Deploy**.
6. **فرع develop**: Settings ← Builds ← **Branch control** ← خلي Preview deployments على "All non-production branches" (أو اختار `develop` بس). كل push على `develop` بيطلع على `https://develop.kitabi.pages.dev`.

بعد كده: أي push/merge على `main` = نشر إنتاج تلقائي، وعلى `develop` = معاينة.

### تحقق

```bash
curl -i https://kitabi.pages.dev/api/health          # 200 + {"status":"ok",...}
curl -i https://develop.kitabi.pages.dev/api/health
```

لو رجع `503` يبقى Supabase مش متاح: `supabase_http_<كود>` = Supabase رفض (مفتاح غلط أو الجدول/RLS)، `supabase_timeout` / `supabase_unreachable` = مش واصل. المتغيران `SUPABASE_URL` و`SUPABASE_KEY` اختياريين (لو مش موجودين الدالة بتستخدم قيم `config.js`)، وأي تغيير فيهم محتاج Retry deployment.

### بعد أول نشر

- **Supabase** ← Authentication ← URL Configuration: ضيف `https://kitabi.pages.dev` و`https://kitabi.pages.dev/**` (وكمان دومين develop) في Site URL / Redirect URLs.
- **API على Render**: ضيف دومينات Pages في `CORS_ORIGINS` (بتتفحص كمان على WebSocket)، ودومين الـ API في `connect-src` (`_headers` و`index.html`) و`API_URL` في `config.js`.
