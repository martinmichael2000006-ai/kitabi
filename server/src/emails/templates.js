/* كتابي: قوالب الإيميل بالعربي (RTL). HTML بجداول و inline styles عشان تشتغل في Gmail/Outlook، ونسخة نصية جنبها.
   كل نص جاي من مستخدم (عناوين الكتب، الاسم، العنوان) بيعدّي على esc() قبل ما يدخل الـ HTML. */

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const oneLine = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
export const money = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-US')} ج.م`;
const num = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

export const STATUS_AR = { new: 'جديد', confirmed: 'مؤكد', shipped: 'في التوصيل', delivered: 'تم التسليم', cancelled: 'ملغي' };
export const KIND_AR = { market: 'من السوق', request: 'طلب كتاب' };

const BRAND = '#1f5f5b';

function layout({ title, preheader, body, footer, siteUrl }) {
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f3f1ec;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ec;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;direction:rtl;text-align:right;font-family:Tahoma,Arial,'Segoe UI',sans-serif;color:#222;">
<tr><td style="background:${BRAND};padding:18px 24px;color:#fff;font-size:22px;font-weight:bold;">${siteUrl ? `<a href="${esc(siteUrl)}" style="color:#fff;text-decoration:none;">كتابي</a>` : 'كتابي'}</td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.8;">${body}</td></tr>
<tr><td style="padding:16px 24px;background:#faf9f6;color:#777;font-size:12px;line-height:1.7;">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

const row = (label, value, strong = false) =>
  `<tr><td style="padding:6px 0;color:#666;">${esc(label)}</td><td style="padding:6px 0;text-align:left;${strong ? 'font-weight:bold;font-size:17px;' : ''}">${value}</td></tr>`;

const button = (href, label) =>
  `<p style="margin:24px 0 0;"><a href="${esc(href)}" style="background:${BRAND};color:#fff;text-decoration:none;padding:10px 22px;border-radius:8px;display:inline-block;">${esc(label)}</a></p>`;

/* order = { id, kind, name, gov, address, items:[{title,author,price}], subtotal, ship_fee, total } */
export function orderConfirmation(order, { siteUrl = null } = {}) {
  const items = Array.isArray(order.items) ? order.items : [];
  const priceTbd = items.some((i) => i.price == null); // طلب كتاب لسه متسعّرش
  const name = oneLine(order.name) || 'عميلنا العزيز';
  const subject = `تم استلام طلبك رقم #${order.id} - كتابي`;

  const itemsHtml = items
    .map((i) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;"><strong>${esc(oneLine(i.title))}</strong>${i.author ? `<br><span style="color:#777;font-size:13px;">${esc(oneLine(i.author))}</span>` : ''}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:left;white-space:nowrap;">${i.price == null ? 'السعر بعد المراجعة' : esc(money(i.price))}</td></tr>`)
    .join('');

  const totals = priceTbd
    ? row('الشحن', esc(money(order.ship_fee))) + row('الإجمالي', 'هيتحدد بعد تأكيد سعر الكتاب', true)
    : row('إجمالي الكتب', esc(money(order.subtotal))) + row('الشحن', esc(money(order.ship_fee))) + row('الإجمالي', esc(money(order.total)), true);

  const body = `
<h1 style="margin:0 0 8px;font-size:20px;color:${BRAND};">شكرًا يا ${esc(name)}، استلمنا طلبك ✔</h1>
<p style="margin:0 0 16px;">رقم طلبك <strong>#${esc(order.id)}</strong> (${esc(KIND_AR[order.kind] ?? '')}). هنتواصل معاك لتأكيده، وهتوصلك إشعارات لما حالته تتغيّر.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;">${itemsHtml}</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${totals}</table>
<hr style="border:none;border-top:1px solid #eee;margin:16px 0;">
<p style="margin:0;color:#444;"><strong>عنوان التوصيل</strong><br>${esc(oneLine(order.gov))}، ${esc(oneLine(order.address))}</p>
<p style="margin:12px 0 0;color:#444;">الدفع عند الاستلام.</p>
${siteUrl ? button(siteUrl, 'تابع طلباتك على كتابي') : ''}`;

  const footer = 'الإيميل ده اتبعت لأنك عملت طلب على كتابي. لو مش إنت، تجاهله. الرد على الإيميل ده مش بيوصلنا.';
  const html = layout({ title: subject, preheader: `طلب #${order.id} اتسجّل بنجاح`, body, footer, siteUrl });

  const text = [
    `شكرًا يا ${name}، استلمنا طلبك رقم #${order.id} (${KIND_AR[order.kind] ?? ''}).`,
    '',
    ...items.map((i) => `- ${oneLine(i.title)}${i.author ? ` (${oneLine(i.author)})` : ''}: ${i.price == null ? 'السعر بعد المراجعة' : money(i.price)}`),
    '',
    ...(priceTbd ? [`الشحن: ${money(order.ship_fee)}`, 'الإجمالي: هيتحدد بعد تأكيد سعر الكتاب'] : [`إجمالي الكتب: ${money(order.subtotal)}`, `الشحن: ${money(order.ship_fee)}`, `الإجمالي: ${money(order.total)}`]),
    '',
    `عنوان التوصيل: ${oneLine(order.gov)}، ${oneLine(order.address)}`,
    'الدفع عند الاستلام.',
    ...(siteUrl ? ['', siteUrl] : []),
    '',
    footer,
  ].join('\n');
  return { subject, html, text };
}

const fmtDate = (iso, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));

/* stats = { from, to (ISO), tz, orders:{count,revenue,delivered_revenue,by_status,by_kind,top_govs:[[gov,n]]}, backlog:{new_orders,pending_listings}, truncated } */
export function weeklyReport(stats, { siteUrl = null } = {}) {
  const o = stats.orders;
  const from = fmtDate(stats.from, stats.tz);
  const to = fmtDate(stats.to, stats.tz);
  const subject = `تقرير كتابي الأسبوعي: ${from} - ${to}`;
  const statusRows = Object.keys(STATUS_AR).map((k) => [STATUS_AR[k], o.by_status[k] ?? 0]);
  const kindRows = Object.keys(KIND_AR).map((k) => [KIND_AR[k], o.by_kind[k] ?? 0]);

  const table = (rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;">${rows.map(([l, v]) => row(l, esc(num(v)))).join('')}</table>`;
  const h = (t) => `<h2 style="margin:20px 0 6px;font-size:16px;color:${BRAND};">${esc(t)}</h2>`;
  const alert = stats.backlog.new_orders > 0 || stats.backlog.pending_listings > 0;

  const body = `
<h1 style="margin:0 0 4px;font-size:20px;color:${BRAND};">ملخص الأسبوع</h1>
<p style="margin:0 0 16px;color:#666;">من ${esc(from)} إلى ${esc(to)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${row('طلبات جديدة في الأسبوع', esc(num(o.count)), true)}
${row('قيمة الطلبات (من غير الملغي)', esc(money(o.revenue)))}
${row('قيمة اللي اتسلّم', esc(money(o.delivered_revenue)))}
</table>
${alert ? `<div style="margin:16px 0;padding:12px 14px;background:#fff6e0;border-radius:8px;">محتاج تصرّف دلوقتي: <strong>${esc(num(stats.backlog.new_orders))}</strong> طلب جديد مستني، و<strong>${esc(num(stats.backlog.pending_listings))}</strong> إعلان مستني مراجعة.</div>` : ''}
${h('حسب الحالة')}${table(statusRows)}
${h('حسب النوع')}${table(kindRows)}
${o.top_govs.length ? h('أكتر المحافظات طلبًا') + table(o.top_govs) : ''}
${stats.truncated ? '<p style="color:#a33;">تنبيه: عدد الطلبات كبير والأرقام فوق مقطوعة عند الحد الأقصى للتقرير.</p>' : ''}
${siteUrl ? button(siteUrl, 'افتح لوحة كتابي') : ''}`;

  const footer = 'تقرير أوتوماتيكي بيوصل كل أسبوع للأدمن. الأرقام من قاعدة البيانات وقت الإرسال.';
  const html = layout({ title: subject, preheader: `${num(o.count)} طلب جديد الأسبوع ده`, body, footer, siteUrl });

  const lines = (rows) => rows.map(([l, v]) => `  ${l}: ${num(v)}`);
  const text = [
    `ملخص الأسبوع (${from} - ${to})`,
    '',
    `طلبات جديدة: ${num(o.count)}`,
    `قيمة الطلبات (من غير الملغي): ${money(o.revenue)}`,
    `قيمة اللي اتسلّم: ${money(o.delivered_revenue)}`,
    '',
    `محتاج تصرّف: ${num(stats.backlog.new_orders)} طلب جديد، ${num(stats.backlog.pending_listings)} إعلان مستني مراجعة`,
    '',
    'حسب الحالة:', ...lines(statusRows),
    'حسب النوع:', ...lines(kindRows),
    ...(o.top_govs.length ? ['أكتر المحافظات:', ...lines(o.top_govs)] : []),
    ...(stats.truncated ? ['', 'تنبيه: الأرقام مقطوعة عند الحد الأقصى للتقرير.'] : []),
    '',
    footer,
  ].join('\n');
  return { subject, html, text };
}
