/* كتابي: مجدول أسبوعي بسيط (من غير node-cron). بيتحقق كل tickMs: لو دلوقتي (بتوقيت tz) يوم `day` وساعة `hour` ولسه مشتغلش النهارده → run().
   - الفشل: بيعيد بعد retryMs لحد maxTries مرات في نفس اليوم.
   - لو العملية اتعمل لها restart في نفس الساعة، الـ run بيتكرر؛ التكرار بيتمنع بمفتاح idempotency وقت الإرسال (شوف emailJobs).
   - مهم: على Render المجاني الخدمة بتنام بعد خمول، فالمجدول ده مش مضمون. استخدم POST /api/v1/jobs/weekly-report من cron خارجي (شوف CONTRACT.md). */

const DAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function localParts(date, tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(date).map((p) => [p.type, p.value]),
  );
  return { weekday: DAYS[parts.weekday], hour: Number(parts.hour), date: `${parts.year}-${parts.month}-${parts.day}` };
}

export function createScheduler({ run, day, hour, tz, logger = console, now = () => new Date(), tickMs = 30_000, maxTries = 3, retryMs = 5 * 60_000 }) {
  let timer = null;
  let slot = null; // { date, done, tries, nextAt }
  let busy = false;

  async function tick() {
    if (busy) return;
    const d = now();
    const p = localParts(d, tz);
    if (p.weekday !== day || p.hour !== hour) return;
    if (!slot || slot.date !== p.date) slot = { date: p.date, done: false, tries: 0, nextAt: 0 };
    if (slot.done || slot.tries >= maxTries || d.getTime() < slot.nextAt) return;
    busy = true;
    slot.tries++;
    try {
      await run(d);
      slot.done = true;
    } catch (err) {
      slot.nextAt = d.getTime() + retryMs;
      logger.error(`[scheduler] فشل التقرير الأسبوعي (محاولة ${slot.tries}/${maxTries}): ${err?.message ?? err}`);
    } finally {
      busy = false;
    }
  }

  return {
    tick, // للاختبارات
    start() {
      if (timer) return;
      timer = setInterval(() => { tick().catch(() => {}); }, tickMs);
      timer.unref?.();
    },
    stop() { clearInterval(timer); timer = null; },
  };
}
