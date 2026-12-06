/* كتابي: schemas الإشعارات. */
import { z } from 'zod';
import { idParams, pagination } from './common.js';

export const listNotificationsQuery = z.object({
  page: pagination.page,
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unread: z.enum(['true', 'false']).transform((v) => v === 'true').optional(), // true = غير المقروء بس
});

export const notificationIdParams = idParams;
