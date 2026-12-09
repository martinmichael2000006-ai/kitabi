/* كتابي: إرسال إيميل عبر Resend (HTTPS مباشرة من غير SDK). SMTP مقفول على خطة Render المجانية فمستخدمناش nodemailer.
   send() بيرمي MailError عليه retryable: الشبكة/408/429/5xx/409 المتزامن = true، وباقي 4xx = false. */
import { createHash } from 'node:crypto';

export const RESEND_URL = 'https://api.resend.com/emails';

export class MailError extends Error {
  constructor(message, { retryable, status = null, code = null } = {}) {
    super(message);
    this.name = 'MailError';
    this.retryable = retryable;
    this.status = status;
    this.code = code;
  }
}

const EMAIL_RE = /^[^\s@<>",;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}$/;

// للّوج بس: a***@domain.com (مبنطبعش إيميلات الناس كاملة)
export const maskEmail = (e) => String(e).replace(/^(.).*(@.*)$/, '$1***$2');
export const shortHash = (s) => createHash('sha256').update(String(s)).digest('hex').slice(0, 16);

export function createMailer(mailCfg, { fetchImpl = fetch, timeoutMs = 10_000, url = RESEND_URL } = {}) {
  if (!mailCfg) {
    return { enabled: false, async send() { throw new MailError('Mail is not configured', { retryable: false, code: 'MAIL_DISABLED' }); } };
  }
  return {
    enabled: true,
    // → { id, duplicate? }
    async send({ to, subject, html, text, idempotencyKey }) {
      const rcpt = Array.isArray(to) ? to : [to];
      if (!rcpt.length || !rcpt.every((e) => typeof e === 'string' && EMAIL_RE.test(e))) throw new MailError('Invalid recipient', { retryable: false, code: 'BAD_RECIPIENT' });
      const headers = { authorization: `Bearer ${mailCfg.apiKey}`, 'content-type': 'application/json' };
      if (idempotencyKey) headers['idempotency-key'] = String(idempotencyKey).slice(0, 256);
      const payload = { from: mailCfg.from, to: rcpt, subject: String(subject).replace(/[\r\n]+/g, ' ').slice(0, 200), html, text };
      if (mailCfg.replyTo) payload.reply_to = mailCfg.replyTo;

      let res;
      try {
        res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(timeoutMs) });
      } catch (err) {
        throw new MailError(`network error: ${err?.name === 'TimeoutError' ? 'timeout' : err?.message ?? err}`, { retryable: true, code: 'NETWORK' });
      }
      const body = await res.json().catch(() => null);
      if (res.ok) return { id: body?.id ?? null };
      const name = typeof body?.name === 'string' ? body.name : null;
      // نفس المفتاح اتبعت قبل كده بمحتوى مختلف = الإيميل الأصلي اتبعت فعلًا (مثلًا إعادة تشغيل في نفس اليوم)
      if (res.status === 409 && name === 'invalid_idempotent_request') return { id: null, duplicate: true };
      const retryable = res.status >= 500 || [408, 409, 429].includes(res.status);
      // رسالة Resend من غير أي بيانات: الحالة والاسم بس (الرد ممكن يفيه إيميل المستلم)
      throw new MailError(`Resend ${res.status}${name ? ' ' + name : ''}`, { retryable, status: res.status, code: name });
    },
  };
}
