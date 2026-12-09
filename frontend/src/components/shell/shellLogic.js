/* كتابي: منطق صافي للـ shell (من غير Vue ولا DOM) عشان يتختبر بـ node:test.
   كل حاجة هنا منقولة من ../../../../index.html و ../../../../app.js و ../../../../core.js بنفس السلوك. */
import { legacyHashToPath } from '../../router/legacy.js';

/* ترتيب وعناوين الـ nav بالظبط زي index.html (data-nav + مفتاح الترجمة) */
export const NAV_ITEMS = [
  { id: 'library', key: 'nav.library' },
  { id: 'store', key: 'nav.store' },
  { id: 'market', key: 'nav.market' },
  { id: 'community', key: 'nav.community' },
  { id: 'sell', key: 'nav.sell' }
];
/* روابط الفوتر (نفس أول 4 روابط في الـ nav، من غير "بيع كتاب") */
export const FOOT_NAV = NAV_ITEMS.filter((n) => n.id !== 'sell');

/* HOME_NAV من ../../../../app.js: التبويب اللي يتعلّم عليه لكل صفحة. بنقرأ meta.nav من الراوتر الأول وده احتياطي */
export const HOME_NAV = { '': '', library: 'library', book: 'library', read: 'library', store: 'store', request: 'store', market: 'market', shop: 'market', item: 'market', cart: 'market', done: 'market', community: 'community', u: 'community', sell: 'sell' };

export function navOf(route) {
  const m = (route && route.meta) || {};
  if (m.nav != null) return m.nav;
  return HOME_NAV[(route && route.name) || ''] || '';
}

/* ---------- روابط #hash القديمة → مسار الراوتر ---------- */
/* '#library' → { name:'library', arg:'', path:'/library' } ، '#' أو '' → الرئيسية ، أي حاجة مش اسم صفحة → null */
export function hashTarget(hash) {
  if (hash === '' || hash === '#') return { name: '', arg: '', path: '/' };
  const p = legacyHashToPath(hash, '/');
  if (!p) return null;
  const rest = p.slice(1), i = rest.indexOf('/');
  return { name: i < 0 ? rest : rest.slice(0, i), arg: i < 0 ? '' : rest.slice(i + 1), path: p };
}

/* ---------- الصفحات اللي لسه legacy (reader / community / profile / sell / home) ---------- */
/* اشطب اسم من هنا لما صفحته الجديدة تتبني. 'u' هي صفحة المستخدم في المجتمع (profile.js القديم) */
export const LEGACY_PAGES = ['', 'book', 'read', 'request', 'market', 'item', 'done', 'community', 'u', 'profile', 'sell'];
export const isLegacyPage = (name) => LEGACY_PAGES.includes(name);

/* مكان الواجهة القديمة: VITE_LEGACY_URL لو متحدد. لو Vue متنشر تحت /app/ مثلًا فالقديم في جذر الدومين. وإلا مفيش */
export function legacyBaseOf(envUrl, appBase) {
  const e = String(envUrl || '').trim();
  if (e) return e;
  return appBase && appBase !== '/' ? '/' : '';
}

/* رابط الصفحة في الواجهة القديمة (#name/arg). بيرجّع null لو مفيش مكان قديم معروف، أو لو هو نفس مكان تطبيق Vue (عشان ما نلفّش في دايرة) */
export function legacyHref(name, arg, { legacyBase = '', appBase = '/', origin = 'http://localhost' } = {}) {
  if (!legacyBase) return null;
  let u;
  try { u = new URL(legacyBase, origin); } catch (e) { return null; }
  const strip = (p) => String(p || '/').replace(/\/+$/, '');
  if (u.origin === origin && strip(u.pathname) === strip(appBase)) return null;
  const hash = name ? '#' + name + (arg ? '/' + arg : '') : '';
  return u.origin + u.pathname + u.search + hash;
}

/* ---------- عداد السلة (زي KShop.badge: عدد عناصر kc) ---------- */
export function cartCountOf(raw) {
  try { const a = JSON.parse(raw || '[]'); return Array.isArray(a) ? a.length : 0; } catch (e) { return 0; }
}
/* aria-label زي القديم: الاسم المقروء لازم يحتوي الرقم الظاهر */
export const cartLabel = (name, n) => name + (n ? ' ' + n : '');

/* ---------- الإعلان العلوي (announce() في app.js) ---------- */
/* settings = { announcement: { active, kind, text: {ar,en,fr} } } → { text, kind } أو null لو مفيش/اتقفل */
export function announcementOf(settings, lang, dismissedText) {
  const a = settings && settings.announcement;
  const txt = a && a.active && ((a.text || {})[lang] || (a.text || {}).ar || '');
  if (!txt || dismissedText === txt) return null;
  return { text: txt, kind: a.kind === 'warn' ? 'warn' : 'info' };
}
/* صفوف kitabi_settings (k, v) → كائن */
export function settingsFromRows(rows) {
  const o = {};
  (Array.isArray(rows) ? rows : []).forEach((r) => { if (r && r.k != null) o[r.k] = r.v; });
  return o;
}

/* ---------- الأفاتار (KU.avatar في core.js): نفس الـ HTML بنفس الألوان والـ hash ---------- */
export const AVCOL = ['#1f4a4d', '#6e3640', '#a9792f', '#4a6a58', '#3f5670', '#7b5a8a', '#8a5a3c'];
const IMG_RE = /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+|https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_/.,:%-]{1,400})$/;
export const safeImg = (u) => (IMG_RE.test(u || '') ? u : '');
export function initialsOf(n) {
  const p = String(n || '?').trim().split(/\s+/);
  return ((p[0] || '?').charAt(0) + (p[1] ? p[1].charAt(0) : '')).toUpperCase();
}
/* بيرجّع كل اللي الـ template محتاجه: style الأساسي، الصورة (أو ''), لون الخلفية، الحروف، وهل نعرض أيقونة user */
export function avatarModel(p, size) {
  p = p || {}; size = size || 40;
  const n = p.name || p.display_name || '', img = safeImg(p.avatar);
  let h = 0; for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  const base = 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.38) + 'px';
  return { img, base, style: img ? base : base + ';background:' + AVCOL[h % AVCOL.length] + ';color:#fff;border-color:transparent', initials: n ? initialsOf(n) : '', icon: !n };
}

/* ---------- مزامنة الإعدادات بين KSet القديم و store الجديد ---------- */
/* المفاتيح اللي قيمتها مختلفة (legacy → store) */
export function settingsDiff(from, to) {
  const d = {};
  for (const k in from) if (to[k] !== from[k]) d[k] = from[k];
  return d;
}
