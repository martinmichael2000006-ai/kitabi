# كتابي: الواجهة الجديدة (Vue 3 + Vite + Vue Router + Pinia)

**المرحلة 1: الأساس بس. مفيش صفحات لسه.** الواجهة القديمة (Vanilla JS) في الفولدر اللي فوق شغّالة زي ما هي ومحدّش لمسها، ولا الـ `server/` ولا `supabase/`.

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm run build    # → dist/
npm test         # 33 اختبار، node:test من غير أي تبعيات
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
```

## قواعد الحماية (router/guards.js)
| الحالة | النتيجة |
|---|---|
| من غير حساب ولا زائر | `/login?redirect=<الصفحة>` |
| زائر ← `/orders` `/sell` `/profile` | `/login?redirect=...` |
| مسجّل غير أدمن ← `/admin` | `/forbidden` |
| أدمن ← `/admin/<قسم>` من غير صلاحيته (أو قسم مش معروف) | `/admin` (نظرة عامة) |
| على `/login` وفيه جلسة أو زائر | الصفحة المحفوظة في `redirect` (مسار داخلي بس) |

## ملاحظات سلوك
- **الروابط القديمة** `#library` `#book/12` `#admin/orders` بتتحوّل تلقائيًا لمسارات نظيفة عند أول فتح، و`/books` `/catalog` `/shop` `/mine` بتتحوّل زي `LEGACY` القديم.
- **مفاتيح التخزين نفسها** (`kat` `kusers` `kguest` `kpend` `klang` `kset` `kt`): المستخدم الحالي جلسته ولغته وثيمه بيكملوا.
- **جوجل**: `redirect_to` = جذر الموقع (زي القديم عمليًا)، والمسار المطلوب بيتحفظ في `kpend` وبيرجع له الراوتر.
- **الـ CSP** بتتحط في الـ build بس (نفس سياسة `../index.html`)، في dev بتتشال عشان Vite بيحقن styles.
- `public/_redirects` للـ SPA fallback على Cloudflare Pages. لو النشر هيفضل من جذر المشروع، `frontend/` لازم يتبني وينتشر لوحده (Build root = `frontend`, output = `dist`).
