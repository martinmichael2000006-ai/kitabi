# كتابي: الفولدر المجمّع

```
kitabi/
├─ kitabi-site/     المشروع كامل (v14) = جذر الريبو. ارفعه/اعمله git init من هنا
│  ├─ README.md DEPLOY.md CONTRACT.md اقرأني_خطوات_التشغيل.md
│  ├─ docs/         ERD · SRS · TECHNICAL_REPORT · openapi.yaml
│  ├─ frontend/     الواجهة الجديدة Vue 3 + Vite + Pinia (المرحلة 1) — بتقرا ../lang و../config.js
│  └─ ...           الواجهة + server/ + supabase/ + tests/ + functions/ + .github/
├─ patches/         تاريخ التعديلات بالترتيب (1 → 6)، كلها متطبّقة فعلًا جوّه kitabi-site
├─ CHANGES.md       ملخص v14
└─ README_FIRST.md  الملف ده
```

## اللي اتعمل في الدمج
- أساس الدمج: `kitabi-v14.zip` (فيه كل الباتشات من 1 لـ 6 متطبّقة).
- اتضاف من `kitabi__3_.zip`: `README.md` و`DEPLOY.md` و`docs/` (نفس نسخ `files.zip` بالظبط).
- `.gitignore`: دمجت النسختين. نسخة v14 كانت بتتجاهل `.env.*` ومفيهاش `!.env.example` فـ `server/.env.example` كان هيتشال من git.
- `DEPLOY.md`: عدّلت فقرة فحص `/api/health` تطابق `functions/api/health.js` الحالي (أكواد الخطأ و`SUPABASE_URL/KEY` اختياريين).
- اتسابوا بقصد: `CONTRACT.md` و`functions/api/health.js` القديمين في `kitabi__3_.zip` (v14 أحدث ومتّسق مع العقد)، و`kitabi-docs.zip` الجوّاني في `files.zip` (نسخة مكررة).
- مفيش `node_modules` (متتشغّلتش الاختبارات): `cd kitabi-site/server && npm ci && npm test`.

## دمج الواجهة الجديدة (frontend.zip)
- `frontend/` اتحط جوه `kitabi-site/` (مش جنبه) لأن الـ build بيقرا `../lang/*.js` و`../config.js` و`../theme-init.js`.
- `DEPLOY.md` و`README.md`: أمر البناء على Cloudflare Pages بقى بيشيل `frontend` كمان (مصدر الـ Vue مش المفروض يتنشر كملفات ثابتة).
- `.github/workflows/ci.yml`: اتضاف job اسمه `frontend-vue` (`npm test` + `npm run build`).
- اتجرّب: `cd kitabi-site/frontend && npm install && npm test && npm run build` → 33/33 نجحوا والـ build نجح.
- تشغيل: `cd kitabi-site/frontend && npm install && npm run dev`
