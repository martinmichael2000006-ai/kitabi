/* كتابي: controllers الإشعارات. كل مستخدم بيشوف إشعاراته هو بس (user_id من التوكن، مش من العميل). */
import { AppError } from '../utils/AppError.js';
import { unwrap } from '../db/supabase.js';
import { NOTIFICATION_COLS } from '../services/notifications.js';
import { pageRange, pageMeta, firstRow } from '../utils/query.js';

export function createNotificationsController({ db, hub }) {
  async function unreadCount(uid) {
    const { count } = unwrap(await db().from('kitabi_notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null));
    return count ?? 0;
  }

  return {
    async list(req, res) {
      const q = req.valid.query;
      let query = db().from('kitabi_notifications').select(NOTIFICATION_COLS, { count: 'exact' }).eq('user_id', req.user.id);
      if (q.unread === true) query = query.is('read_at', null);
      if (q.unread === false) query = query.not('read_at', 'is', null);
      const { from, to } = pageRange(q);
      const { data, count } = unwrap(await query.order('id', { ascending: false }).range(from, to));
      res.json({ data, meta: { ...pageMeta(q, count ?? 0), unread_count: await unreadCount(req.user.id) } });
    },

    async markRead(req, res) {
      const { id } = req.valid.params;
      const uid = req.user.id;
      const n = firstRow(unwrap(await db().from('kitabi_notifications').select(NOTIFICATION_COLS).eq('id', id).eq('user_id', uid).limit(1)).data);
      if (!n) throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found'); // مش بتاعك = زي مش موجود
      let row = n;
      if (n.read_at === null) {
        row = firstRow(unwrap(
          await db().from('kitabi_notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('user_id', uid).is('read_at', null).select(NOTIFICATION_COLS),
        ).data) ?? n; // لو اتقرا بالتوازي بنرجّع الحالة الحالية
        hub?.push(uid, { type: 'read', id }); // باقي تابات/أجهزة المستخدم تحدّث العدّاد
      }
      res.json({ data: row, meta: { unread_count: await unreadCount(uid) } });
    },

    async markAllRead(req, res) {
      const uid = req.user.id;
      const rows = unwrap(
        await db().from('kitabi_notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null).select('id'),
      ).data;
      if (rows.length) hub?.push(uid, { type: 'read', all: true });
      res.json({ data: { updated: rows.length }, meta: { unread_count: 0 } });
    },
  };
}
