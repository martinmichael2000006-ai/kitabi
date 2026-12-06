/* كتابي: قطع zod مشتركة مطابقة لقيود الـ SQL. */
import { z } from 'zod';

export const idSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const idParams = z.object({ id: z.string().regex(/^[0-9]{1,15}$/, 'id لازم رقم موجب').transform(Number).pipe(z.number().int().positive('id لازم رقم موجب')) });

// SQL: regexp_replace(phone,'\s','','g') ~ '^[0-9+]{8,15}$'
export const phoneSchema = z
  .string()
  .transform((s) => s.replace(/\s/g, ''))
  .pipe(z.string().regex(/^[0-9+]{8,15}$/, 'رقم تليفون غير صحيح'));

export const nameSchema = z.string().trim().min(2).max(80);
export const addressSchema = z.string().trim().min(8).max(300);
export const govSchema = z.string().trim().min(1).max(60); // وجوده في kitabi_shipping بيتفحص في الـ controller

// نص اختياري: فاضي = غير موجود
export const optionalText = (max) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

export const pagination = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
export const searchQuery = z.string().trim().max(100).optional().transform((v) => v || undefined);

// ---- فلاتر القوائم (إضافات غير كاسرة: كلها اختيارية) ----
// رقم صحيح >= 0 (الواجهة بتشيل القيم الفاضية من الـ query فمفيش "" هنا)
export const intFilter = (max) => z.coerce.number().int().min(0).max(max).optional();
// لحظة ISO بـ UTC (مثال 2026-12-05T00:00:00.000Z). الواجهة بتحوّل حدود اليوم المحلي (توقيت القاهرة) لـ ISO.
const instant = z.iso.datetime().optional();
export const dateRange = { created_from: instant, created_before: instant }; // from شاملة، before مش شاملة

// refine مشتركة: الحد الأدنى <= الأقصى، وبداية الفترة قبل نهايتها
export const rangeIssues = (minKey, maxKey) => (v, ctx) => {
  if (v[minKey] !== undefined && v[maxKey] !== undefined && v[minKey] > v[maxKey]) {
    ctx.addIssue({ code: 'custom', path: [maxKey], message: `${maxKey} لازم يكون أكبر من أو يساوي ${minKey}` });
  }
  if (v.created_from && v.created_before && Date.parse(v.created_from) >= Date.parse(v.created_before)) {
    ctx.addIssue({ code: 'custom', path: ['created_before'], message: 'created_before لازم يكون بعد created_from' });
  }
};
