/* كتابي: schemas العروض (سوق القرّاء). مطابقة لـ kitabi_listings و kitabi_submit_listing و kitabi_admin_listing_update. */
import { z } from 'zod';
import { idParams, phoneSchema, nameSchema, addressSchema, govSchema, optionalText, pagination, searchQuery, intFilter, dateRange, rangeIssues } from './common.js';

export const LISTING_STATUSES = ['pending', 'approved', 'reserved', 'sold', 'rejected'];
export const ADMIN_SETTABLE_STATUSES = ['pending', 'approved', 'rejected']; // reserved/sold بيتغيّروا بالطلبات بس
export const LISTING_SORTS = ['newest', 'oldest', 'price_asc', 'price_desc'];
export const CATEGORIES = ['nov', 'self', 'sci', 'study', 'kids', 'hist', 'faith', 'other'];

export const listListingsQuery = z
  .object({
    ...pagination,
    limit: z.coerce.number().int().min(1).max(50).default(20), // أقل من الباقي: العروض القديمة فيها thumb (base64) لحد 120KB
    status: z.enum(LISTING_STATUSES).optional(),
    q: searchQuery,
    scope: z.enum(['public', 'mine', 'all']).default('public'), // all = أدمن بصلاحية listings
    category: z.enum(CATEGORIES).optional(),
    cond: z.enum(['new', 'used']).optional(),
    min_price: intFilter(100000),
    max_price: intFilter(100000),
    ...dateRange,
    sort: z.enum(LISTING_SORTS).default('newest'),
  })
  .superRefine(rangeIssues('min_price', 'max_price'))
  .refine((v) => v.scope !== 'public' || v.status === undefined || v.status === 'approved', {
    path: ['status'],
    message: 'العرض العام بيرجّع المعتمد (approved) بس',
  });

// رابط صورة اتعملها رفع عن طريق POST /uploads/image. هنا فحص الشكل بس (https + res.cloudinary.com)،
// وفحص إن الصورة تخص نفس المستخدم وإنها من حسابنا في الـ controller.
const photoUrl = z.url({ protocol: /^https$/, hostname: /^res\.cloudinary\.com$/ }).max(500);

export const createListingBody = z
  .object({
    title: z.string().trim().min(1).max(200),
    author: optionalText(200),
    category: z.enum(CATEGORIES).default('other'),
    cond: z.enum(['new', 'used']),
    price: z.number().int().min(1).max(100000),
    descr: optionalText(1000),
    photo_url: photoUrl,
    photo2_url: photoUrl.optional(),
    seller_name: nameSchema,
    seller_phone: phoneSchema,
    seller_gov: govSchema,
    seller_address: addressSchema,
  })
  .strict();

export const listingIdParams = idParams;

export const updateListingStatusBody = z
  .object({
    status: z.enum(ADMIN_SETTABLE_STATUSES),
    picked_up: z.boolean().optional(),
  })
  .strict();

// include=sales بيضيف مبيعات (عروض sold) حسب الفئة. من غيره بيرجّع عدّاد الحالات بس (رخيص، بيستخدمه badge القايمة).
export const listingStatsQuery = z.object({ include: z.enum(['sales']).optional() });
