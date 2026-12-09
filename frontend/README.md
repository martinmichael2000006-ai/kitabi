# كتابي: الواجهة الجديدة (Vue 3 + Vite + Vue Router + Pinia)

**الصفحات اللي اتبنت في Vue:** login · library · store · cart · orders · admin (نظرة عامة/الطلبات/العروض). باقي الصفحات (الرئيسية، الكتاب، القارئ، طلب كتاب، السوق، المجتمع، الملف الشخصي، البيع) بتفتح من الواجهة القديمة (Vanilla JS) في الفولدر اللي فوق، وما اتلمسوش، ولا الـ `server/` ولا `supabase/`.

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm run build    # → dist/
npm test         # 44 اختبار، node:test من غير أي تبعيات
```

## المصدر الواحد للحقيقة أثناء الانتقال
الواجهة الجديدة **بتقرا من الفولدر القديم مباشرة** (مفيش نسخ تتشعّب):
- `../lang/ar.js` `en.js` `fr.js` → `build/legacyPlugin.js` بيحوّلهم وقت الـ build لـ module (من غير eval، متوافق مع CSP). أي نص جديد بتضيفه فيهم بيظهر في الاتنين.
- `../config.js` (Supabase + `API_URL` + ...) و`../theme-init.js` → بيتقدّموا كـ `/config.js` و`/theme-init.js` وبيتنسخوا في `dist/`.
- لو الفولدر القديم مش في `../`: `KITABI_LEGACY_DIR=...`.
عند حذف القديم في آخر مرحلة: انقل الملفات الأربعة دي جوه `frontend/` واشيل البلجن.

## الهيكل
```
src/
  config.js            window.KITABI_CONFIG (+ VITE_* للخانات الفاضية)
  i18n/                core.js (نفس منطق ../i18n.js) + Vue plugin: $t / $tn / useI18n()
  services/auth.js     نقل حرفي لـ ../auth.js (Supabase Auth + وضع التجربة + زائر + جوجل)
  services/api.js      نقل حرفي لعميل API_URL في ../api.js + rest/rpc على Supabase
  services/errors.js   friendly()
  stores/              auth (Pinia) + settings (الثيم/الحركة/حجم الخط)
  router/              routes.js · guards.js (منطق صافي) · legacy.js · adminSections.js · index.js
  views/Placeholder.vue  مكان مؤقت لكل المسارات
  components/shell/    الـ shell بتاع index.html القديم (skip link، إعلان، هيدر + nav، main#view، فوتر، توست) + الجسر مع الـ legacy runtime
```

## الـ shell (App.vue)
`App.vue` بيلفّ `<RouterView/>` بنفس HTML وclasses وids بتاعة `../index.html`، ومن غير أي CSS جديد: ملفات `app.css` `shop.css` `ui.css` `lib/page-flip.css` الأصلية بتتقدّم من الجذر (`<!--LEGACY-CSS-->` في `index.html` بيتبدّل في `build/legacyPlugin.js`).
- **scripts الـ legacy** (`i18n.js` ← `lang/*.js` ← `core.js` ← `settings.js`، ومعاهم `theme-init.js`) متحمّلة بـ `<script src defer>` من الجذر قبل `main.js`، من غير inline ومن غير CDN. `components/shell/legacyBridge.js` بيربطهم بـ Vue: بيوفّر `KA`/`KAPI` اللي `settings.js` محتاجهم، وبيزامن اللغة (`I18N` ↔ `i18n`) والإعدادات (`KSet` ↔ store).
- زرار اللغة (`.js-lang`) والثيم (`.js-theme`) من غير handler في Vue: `settings.js` الأصلي بيمسكهم بالـ delegation، فالضغط على اللغة بيفتح مودال الإعدادات الأصلي (مش لف ar→en→fr).
- صفحات الـ legacy (الرئيسية، الكتاب، reader، طلب كتاب، السوق، المجتمع، الملف الشخصي، البيع): `LEGACY_PAGES` في `shellLogic.js` و`routes.js` (`LegacyPage`).
- `/login` بتتعرض لوحدها (من غير هيدر ولا فوتر).

## قواعد الحماية (router/guards.js)
| الحالة | النتيجة |
|---|---|
| من غير حساب ولا زائر | `/login?redirect=<الصفحة>` |
| زائر ← `/orders` `/sell` `/profile` | `/login?redirect=...` |
| مسجّل غير أدمن ← `/admin` | `/forbidden` |
| أدمن ← `/admin/<قسم>` من غير صلاحيته (أو قسم مش معروف) | `/admin` (نظرة عامة) |
| على `/login` وفيه جلسة حقيقية | الصفحة المحفوظة في `redirect` (مسار داخلي بس) |
| على `/login` وأنت زائر (kguest) | تفتح عادي (الزائر يقدر يسجّل). صفحة الدخول هي اللي تنقله بعد القرار |

## ملاحظات سلوك
- **الروابط القديمة** `#library` `#book/12` `#admin/orders` بتتحوّل تلقائيًا لمسارات نظيفة عند أول فتح، و`/books` `/catalog` `/shop` `/mine` بتتحوّل زي `LEGACY` القديم.
- **مفاتيح التخزين نفسها** (`kat` `kusers` `kguest` `kpend` `klang` `kset` `kt`): المستخدم الحالي جلسته ولغته وثيمه بيكملوا.
- **جوجل**: `redirect_to` = جذر الموقع (زي القديم عمليًا)، والمسار المطلوب بيتحفظ في `kpend` وبيرجع له الراوتر.
- **الـ CSP** بتتحط في الـ build بس (نفس سياسة `../index.html`)، في dev بتتشال عشان Vite بيحقن styles.
- `public/_redirects` للـ SPA fallback على Cloudflare Pages. لو النشر هيفضل من جذر المشروع، `frontend/` لازم يتبني وينتشر لوحده (Build root = `frontend`, output = `dist`).

## النشر والواجهة القديمة في dist
- Cloudflare Pages: Root directory = `frontend`، Build = `npm ci && npm run build`، Output = `dist`، `NODE_VERSION=22`. التفاصيل في `../DEPLOY.md`.
- `build/legacyStatic.js` بينسخ الواجهة القديمة (ملفاتها وCSS و`lang/` `lib/` `covers/` `books/` و`config.js` و`theme-init.js`) في `dist/` بنفس البايتات، و`../index.html` القديم بيتنشر كـ `/legacy` (روابط الصفحات القديمة: `/legacy#community` `#sell` `#profile` `#read/<id>`). في dev بيتقدّموا من نفس الأماكن.
- `build/checkDist.js` بيشتغل بعد الـ build (`postbuild`) أو يدوي `npm run check:dist`: بيقارن ملفات legacy بالبايت ويفحص الـ CSP والـ `_redirects` وإن `connect-src` فيه دومين `API_URL`.
- `public/_headers` (CSP وترويسات الأمان، نفس `../_headers`) و`public/_redirects` (تحويل `/community` `/sell` `/profile` `/read` `/u` لـ `/legacy#...`). مفيش قاعدة `/* /index.html 200`: Pages بيرجّع `index.html` تلقائي لأي مسار مش ملف.
- `functions/api/` نسخة طبق الأصل من `../functions/api/` (Pages بيدوّر عليها جوه الـ root directory).
- **لينكات Vue لصفحات legacy** لازم تبقى `<a href="/legacy#community">` عادي مش `<router-link>`.
