/* كتابي: schemas الطلبات. القيم والحالات مطابقة لـ kitabi_orders و kitabi_place_order / kitabi_request_book / kitabi_admin_order_update. */
import { z } from 'zod';
import { idSchema, idParams, phoneSchema, nameSchema, addressSchema, govSchema, optionalText, pagination, searchQuery, intFilter, dateRange, rangeIssues } from './common.js';

export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];
export const FINAL_ORDER_STATUSES = ['delivered', 'cancelled'];

export const ORDER_SORTS = ['newest', 'oldest', 'total_desc', 'total_asc'];

// فلاتر الأدمن (kind/gov/total/التاريخ/الترتيب) اختيارية وشغّالة كمان على scope=mine (بتضيّق طلبات المستخدم نفسه).
export const listOrdersQuery = z
  .object({
    ...pagination,
    status: z.enum(ORDER_STATUSES).optional(),
    q: searchQuery,
    scope: z.enum(['mine', 'all']).default('mine'), // all = أدمن بصلاحية orders
    kind: z.enum(['market', 'request']).optional(),
    gov: z.string().trim().min(1).max(60).optional(),
    min_total: intFilter(10_000_000),
    max_total: intFilter(10_000_000),
    ...dateRange,
    sort: z.enum(ORDER_SORTS).default('newest'),
  })
  .superRefine(rangeIssues('min_total', 'max_total'));

const contact = {
  name: nameSchema,
  phone: phoneSchema,
  whatsapp: phoneSchema, // إجباري زي SQL
  gov: govSchema,
  address: addressSchema,
  notes: optionalText(300),
};

const marketOrder = z
  .object({
    kind: z.literal('market'),
    ...contact,
    listing_ids: z.array(idSchema).min(1).max(20).transform((a) => [...new Set(a)]),
  })
  .strict();

const requestOrder = z
  .object({
    kind: z.literal('request'),
    ...contact,
    title: z.string().trim().min(1).max(200),
    author: optionalText(200),
    ref: optionalText(40),
    isbn: optionalText(40),
  })
  .strict();

export const createOrderBody = z.discriminatedUnion('kind', [marketOrder, requestOrder]);

export const orderIdParams = idParams;

export const updateOrderStatusBody = z
  .object({
    status: z.enum(ORDER_STATUSES).optional(),
    price: z.number().int().min(0).max(1_000_000).optional(), // لطلبات kind=request بس
  })
  .strict()
  .refine((b) => b.status !== undefined || b.price !== undefined, { message: 'لازم status أو price' });
