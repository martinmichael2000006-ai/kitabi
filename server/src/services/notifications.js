/* كتابي: إنشاء إشعار في kitabi_notifications وبعتّه فورًا لو المستخدم متصل بالـ WebSocket.
   الحفظ الأول وبعدين الـ push: لو المستخدم مش متصل بيلاقيه من GET /notifications بعدين.
   الفشل هنا بيتسجّل في اللوج بس ومبيكسرش العملية الأصلية (حالة الطلب اتغيّرت خلاص). */
const STATUS_TEXT = {
  new: 'تم استلام طلبك',
  confirmed: 'تم تأكيد طلبك',
  shipped: 'طلبك خرج للتوصيل',
  delivered: 'تم تسليم طلبك',
  cancelled: 'تم إلغاء طلبك',
};

export const NOTIFICATION_COLS = 'id,kind,title,body,data,read_at,created_at';

export function createNotifier({ db, hub, logger = console }) {
  async function create(userId, { kind, title, body = null, data = null }) {
    try {
      const { data: rows, error } = await db().from('kitabi_notifications')
        .insert({ user_id: userId, kind, title, body, data }).select(NOTIFICATION_COLS);
      if (error) throw new Error(error.message);
      const row = rows[0];
      hub?.push(userId, { type: 'notification', data: row });
      return row;
    } catch (err) {
      logger.error(`[notifications] فشل إنشاء إشعار ${kind} للمستخدم ${userId}`, err);
      return null;
    }
  }

  return {
    create,
    // بيتنادى بعد ما حالة الطلب تتغيّر فعلًا
    orderStatusChanged({ orderId, userId, status, previous }) {
      if (!userId) return null; // طلبات قديمة من غير user_id
      return create(userId, {
        kind: 'order_status',
        title: `طلب رقم #${orderId}`,
        body: STATUS_TEXT[status] ?? `تغيّرت حالة طلبك إلى ${status}`,
        data: { order_id: orderId, status, previous_status: previous },
      });
    },
  };
}
