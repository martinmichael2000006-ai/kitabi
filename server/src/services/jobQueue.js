/* كتابي: queue بسيطة في الذاكرة لشغل الخلفية (إيميلات). enqueue بيرجع فورًا ومبيستناش التنفيذ، فمفيش حاجة بتأخّر رد الـ API.
   - concurrency محدود، وحد أقصى لطول الطابور (لو اتملى enqueue بيرجّع false بدل ما الذاكرة تكبر).
   - retry لحد maxAttempts محاولات بـ backoff أُسّي (2ث ثم 8ث) مع jitter. الخطأ اللي عليه retryable === false بيقف فورًا.
   - الطابور في الذاكرة: لو العملية وقفت (نشر جديد / كراش) اللي لسه مخلصش بيضيع. stop() بيستنى اللي شغّال دلوقتي ويرجّع أسماء اللي اتلغى. */

export function createJobQueue({ concurrency = 2, maxAttempts = 3, baseDelayMs = 2000, maxQueue = 200, logger = console, random = Math.random } = {}) {
  const waiting = []; // جاهز للتنفيذ
  const timers = new Set(); // retries مستنية
  let running = 0;
  let stopped = false;
  let idleWaiters = [];
  const stats = { done: 0, failed: 0, retried: 0, dropped: 0 };
  const warn = (...a) => (logger.warn ?? logger.error)?.call(logger, ...a);

  const isIdle = () => !waiting.length && !running && !timers.size;
  const notifyIdle = () => {
    if (!isIdle()) return;
    const ws = idleWaiters;
    idleWaiters = [];
    ws.forEach((r) => r());
  };

  function pump() {
    while (!stopped && running < concurrency && waiting.length) {
      const job = waiting.shift();
      running++;
      job.attempt++;
      Promise.resolve()
        .then(() => job.handler({ attempt: job.attempt }))
        .then(() => { stats.done++; })
        .catch((err) => {
          const retryable = err?.retryable !== false;
          if (retryable && job.attempt < maxAttempts && !stopped) {
            stats.retried++;
            const delay = Math.round(baseDelayMs * 4 ** (job.attempt - 1) * (0.8 + random() * 0.4));
            warn(`[queue] ${job.name}: فشلت المحاولة ${job.attempt}/${maxAttempts} (${err?.message ?? err})، إعادة بعد ${delay}ms`);
            const t = setTimeout(() => {
              timers.delete(t);
              if (stopped) { stats.dropped++; notifyIdle(); return; }
              waiting.push(job);
              pump();
            }, delay);
            t.unref?.();
            timers.add(t);
          } else {
            stats.failed++;
            logger.error(`[queue] ${job.name}: فشل نهائيًا بعد ${job.attempt} محاولة (${err?.message ?? err})`);
          }
        })
        .finally(() => { running--; pump(); notifyIdle(); });
    }
  }

  return {
    // بيرجّع true لو اتقبل. مبيرميش أبدًا.
    enqueue(name, handler) {
      if (stopped) return false;
      if (waiting.length + timers.size >= maxQueue) {
        stats.dropped++;
        logger.error(`[queue] الطابور ممتلئ (${maxQueue})، اتجاهل: ${name}`);
        return false;
      }
      waiting.push({ name, handler, attempt: 0 });
      pump();
      return true;
    },
    // بيخلص لما مفيش شغل شغّال ولا مستني ولا retry جاي. للاختبارات والإيقاف.
    idle() {
      return isIdle() ? Promise.resolve() : new Promise((r) => idleWaiters.push(r));
    },
    size: () => ({ queued: waiting.length, running, retrying: timers.size }),
    stats: () => ({ ...stats }),
    // إيقاف: بيرفض أي شغل جديد، بيلغي الطابور والـ retries، وبيستنى اللي شغّال (لحد timeoutMs). بيرجّع عدد اللي اتلغى.
    async stop(timeoutMs = 5000) {
      stopped = true;
      const dropped = waiting.length + timers.size;
      waiting.length = 0;
      timers.forEach(clearTimeout);
      timers.clear();
      stats.dropped += dropped;
      if (dropped) warn(`[queue] اتلغى ${dropped} شغل لسه مخلصش بسبب الإيقاف`);
      if (running) {
        let t;
        await Promise.race([this.idle(), new Promise((r) => { t = setTimeout(r, timeoutMs); t.unref?.(); })]);
        clearTimeout(t);
      }
      return dropped;
    },
  };
}
