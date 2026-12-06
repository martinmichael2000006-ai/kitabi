/* كتابي: رفع الصور على Cloudinary بـ REST موقّع (من غير SDK). المفاتيح من env بس.
   كل صورة بتتحط في مجلد باسم المستخدم: <CLOUDINARY_FOLDER>/<uid>/<random>.<ext>،
   فنقدر نتأكد وقت إنشاء الإعلان إن الرابط بتاع نفس المستخدم. لو الإعداد ناقص: 500 SERVER_MISCONFIGURED عند الاستخدام بس. */
import { createHash } from 'node:crypto';
import { AppError } from '../utils/AppError.js';

const ALLOWED_FORMATS = 'jpg,png,webp'; // Cloudinary نفسه بيرفض غيرهم (خط دفاع تاني بعد فحص البايتات)
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

export function createCloudinary(cc, { fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = 15_000, logger = console } = {}) {
  const assertEnabled = () => {
    if (!cc) throw new AppError(500, 'SERVER_MISCONFIGURED', 'Image uploads are not configured');
  };

  // الشكل الوحيد المقبول: نفس اللي Cloudinary بيرجّعه لينا (من غير تحويلات ولا query)
  function isOwnUrl(url, uid) {
    if (!cc || typeof url !== 'string') return false;
    let u;
    try { u = new URL(url); } catch { return false; }
    if (u.protocol !== 'https:' || u.hostname !== 'res.cloudinary.com' || u.port || u.username || u.password || u.search || u.hash) return false;
    const re = new RegExp(`^/${esc(cc.cloudName)}/image/upload/(v[0-9]+/)?${esc(cc.folder)}/${esc(uid)}/[A-Za-z0-9_-]{1,100}\\.(jpg|jpeg|png|webp)$`);
    return re.test(u.pathname);
  }

  // مصغّرة بتتولّد من نفس الرابط بتحويلة في الـ URL (لازم Cloudinary يسمح بالتحويلات على الطاير، وده الافتراضي)
  function thumbUrl(url) {
    if (!cc?.thumbTransform) return url;
    return url.replace('/image/upload/', `/image/upload/${cc.thumbTransform}/`);
  }

  async function uploadImage(buffer, mime, uid) {
    assertEnabled();
    const params = { allowed_formats: ALLOWED_FORMATS, folder: `${cc.folder}/${uid}`, timestamp: String(Math.floor(now() / 1000)) };
    // التوقيع: sha1 لـ "k=v&k=v" مرتّبة أبجديًا + السر (من غير file و api_key)
    const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
    const signature = createHash('sha1').update(toSign + cc.apiSecret).digest('hex');

    const form = new FormData();
    form.set('file', new Blob([buffer], { type: mime }), 'upload'); // اسم الملف الأصلي مبيتبعتش
    for (const [k, v] of Object.entries(params)) form.set(k, v);
    form.set('api_key', cc.apiKey);
    form.set('signature', signature);

    const fail = (cause) => new AppError(502, 'UPLOAD_FAILED', 'Image upload failed', { cause });
    let res;
    try {
      res = await fetchImpl(`https://api.cloudinary.com/v1_1/${cc.cloudName}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(timeoutMs) });
    } catch (cause) {
      throw fail(cause);
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      logger.error(`[cloudinary] رفض الرفع: HTTP ${res.status} ${body?.error?.message ?? ''}`);
      throw fail(new Error('cloudinary_http_' + res.status));
    }
    if (!isOwnUrl(body?.secure_url, uid)) throw fail(new Error('cloudinary_unexpected_response'));
    return { url: body.secure_url };
  }

  return { enabled: Boolean(cc), assertEnabled, isOwnUrl, thumbUrl, uploadImage };
}
