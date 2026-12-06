/* كتابي: شغل الإيميل فوق الـ queue: تأكيد الطلب + التقرير الأسبوعي. كله بيرجع فورًا (بيحط في الطابور بس) ومبيرميش على مسار الـ API. */
import { unwrap } from '../db/supabase.js';
import { MailError, maskEmail, shortHash } from './mailer.js';
import { orderConfirmation, weeklyReport } from '../emails/templates.js';

const WEEK_MS = 7 * 24 * 3600_000;
const PAGE = 1000;
const MAX_PAGES = 20; // 20 ألف طلب بحد أقصى في التقرير

export async function collectWeeklyStats({ db, now = new Date(), tz = 'Africa/Cairo' }) {
  const to = now.toISOString();
  const from = new Date(now.getTime() - WEEK_MS).toISOString();
  const rows = [];
  let truncated = false;
  for (let p = 0; p < MAX_PAGES; p++) {
    const { data } = unwrap(
      await db().from('kitabi_orders').select('id,status,kind,gov,total').gte('created_at', from).order('id', { ascending: true }).range(p * PAGE, p * PAGE + PAGE - 1),
    );
    rows.push(...data);
    if (data.length < PAGE) break;
    if (p === MAX_PAGES - 1) truncated = true;
  }
  const by_status = {}, by_kind = {}, govs = new Map();
  let revenue = 0, delivered_revenue = 0;
  for (const r of rows) {
    by_status[r.status] = (by_status[r.status] ?? 0) + 1;
    by_kind[r.kind] = (by_kind[r.kind] ?? 0) + 1;
    if (r.gov) govs.set(r.gov, (govs.get(r.gov) ?? 0) + 1);
    if (r.status !== 'cancelled') revenue += r.total ?? 0;
    if (r.status === 'delivered') delivered_revenue += r.total ?? 0;
  }
  const top_govs = [...govs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar')).slice(0, 5);
  const [newOrders, pendingListings] = await Promise.all([
    db().from('kitabi_orders').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    db().from('kitabi_listings').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
  ]);
  return {
    from, to, tz, truncated,
    orders: { count: rows.length, revenue, delivered_revenue, by_status, by_kind, top_govs },
    backlog: { new_orders: unwrap(newOrders).count ?? 0, pending_listings: unwrap(pendingListings).count ?? 0 },
  };
}

export function createEmailJobs({ queue, mailer, db, mailCfg, jobsCfg, logger = console }) {
  const siteUrl = mailCfg?.siteUrl ?? null;
  const tz = jobsCfg?.reportTz ?? 'Africa/Cairo';

  // بيعمل send ويحوّل أي فشل نهائي لرسالة لوج من غير بيانات
  const sendJob = (name, mail, to, key) => queue.enqueue(name, async () => {
    await mailer.send({ to, ...mail, idempotencyKey: key });
  });

  return {
    enabled: mailer.enabled,

    // order: { id, kind, name, gov, address, items, subtotal, ship_fee, total }. بيرجّع true لو اتحط في الطابور.
    orderConfirmation({ to, order }) {
      try {
        if (!mailer.enabled || !to) return false;
        const mail = orderConfirmation(order, { siteUrl });
        return sendJob(`order-confirmation #${order.id} → ${maskEmail(to)}`, mail, to, `order-${order.id}-confirmation`);
      } catch (err) {
        logger.error('[email] تعذّر تجهيز إيميل تأكيد الطلب', order?.id, err?.message);
        return false;
      }
    },

    // بيجمع الأرقام ويحط إيميل لكل أدمن في الطابور (كل واحد retry لوحده). بيرمي لو قاعدة البيانات فشلت (عشان المتصل يعرف).
    async weeklyReport({ now = new Date(), force = false } = {}) {
      if (!mailer.enabled) throw new MailError('Mail is not configured', { retryable: false, code: 'MAIL_DISABLED' });
      const recipients = jobsCfg?.reportEmails ?? [];
      if (!recipients.length) throw new MailError('ADMIN_REPORT_EMAILS is empty', { retryable: false, code: 'NO_RECIPIENTS' });
      const stats = await collectWeeklyStats({ db, now, tz });
      const mail = weeklyReport(stats, { siteUrl });
      const slot = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now); // YYYY-MM-DD بتوقيت التقرير
      let queued = 0;
      for (const to of recipients) {
        // مفتاح لكل يوم+مستلم: إعادة تشغيل/نداء مكرر في نفس اليوم مبيبعتش تاني (Resend بيحفظ المفتاح 24 ساعة). force = إرسال تاني فعلًا
        const key = `weekly-report-${slot}-${shortHash(to)}${force ? '-' + now.getTime() : ''}`;
        if (sendJob(`weekly-report → ${maskEmail(to)}`, mail, to, key)) queued++;
      }
      logger.info?.(`[email] التقرير الأسبوعي: ${stats.orders.count} طلب، اتحط ${queued}/${recipients.length} في الطابور`);
      return { queued, recipients: recipients.length, orders: stats.orders.count };
    },
  };
}
