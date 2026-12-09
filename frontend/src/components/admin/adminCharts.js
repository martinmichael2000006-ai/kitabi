/* كتابي: حسابات الرسومات (SVG) — نفس الأرقام والمعادلات بتاعة spark / statusChart / salesChart في ../admin.js.
   الدوال دي بترجّع إحداثيات بس (من غير HTML)، والـ Vue template هو اللي بيرسم الـ <svg> بنفس الأصناف (spark / chart / cbar / b-*). */
import { ST_KEYS } from './adminQuery.js';

/* خط الطلبات آخر 14 يوم. daily = [{d:'2026-01-05', n:3}, ...] */
export function sparkGeom(daily) {
  const n = daily.length;
  if (!n) return null;
  const w = 560, h = 120, p = 18;
  const max = Math.max(1, Math.max.apply(null, daily.map((d) => d.n)));
  const pts = daily.map((d, i) => [p + i * (w - 2 * p) / (n - 1 || 1), h - p - (d.n / max) * (h - 2 * p)]);
  const line = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
  return {
    w, h, line,
    area: line + ' L' + pts[n - 1][0] + ',' + (h - p) + ' L' + pts[0][0] + ',' + (h - p) + 'Z',
    dots: pts.map((q, i) => (daily[i].n ? { cx: q[0], cy: q[1] } : null)).filter(Boolean),
    x1: p, x2: w - p, ty: h - 3, first: daily[0].d.slice(5), last: daily[n - 1].d.slice(5)
  };
}

/* أعمدة الطلبات حسب الحالة. rtl بيعكس ترتيب الأعمدة. label(k) = اسم الحالة، num = تنسيق الرقم */
export function statusGeom(by, { rtl, label, num }) {
  const vals = ST_KEYS.map((k) => +by[k] || 0);
  const total = vals.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const w = 440, h = 176, p = 16, top = 24, base = h - 30, n = ST_KEYS.length;
  const slot = (w - 2 * p) / n, bw = Math.min(54, slot * 0.6), max = Math.max.apply(null, vals);
  const bars = ST_KEYS.map((k, i) => {
    const cx = p + slot * (rtl ? n - 1 - i : i) + slot / 2;
    const bh = vals[i] ? Math.max(3, vals[i] / max * (base - top)) : 0;
    const name = label(k), tip = name + ': ' + vals[i];
    return {
      k, tip, name, value: num(vals[i]),
      x: (cx - bw / 2).toFixed(1), y: (base - bh).toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1),
      cx: cx.toFixed(1), vy: (base - bh - 6).toFixed(1), ly: base + 17
    };
  });
  const aria = ST_KEYS.map((k, i) => label(k) + ' ' + vals[i]).join('، ');
  return { w, h, p, base, bars, aria };
}

/* أشرطة المبيعات حسب الفئة (الأعلى أول، لحد 8). rows = [{category, count, total}] */
export function salesGeom(rows, { rtl, catName, money, num, tip }) {
  rows = (rows || []).slice(0, 8);
  if (!rows.length) return null;
  const w = 440, rh = 30, lbl = 118, vw = 100, p = 6;
  const h = rows.length * rh + 2 * p, span = w - lbl - vw - p, ox = rtl ? w - lbl : lbl;
  const max = Math.max.apply(null, rows.map((r) => r.total)) || 1;
  const bars = rows.map((c, i) => {
    const name = catName(c.category), short = name.length > 19 ? name.slice(0, 18) + '…' : name;
    const len = Math.max(3, c.total / max * span), cy = p + i * rh + rh / 2;
    const x = rtl ? ox - len : ox, tx = rtl ? x - 6 : ox + len + 6;
    return {
      name, short, tip: tip({ c: name, total: money(c.total), n: num(c.count) }), money: money(c.total),
      lx: rtl ? w - 6 : lbl - 8, ly: cy + 4, x: x.toFixed(1), y: cy - 8, width: len.toFixed(1), tx: tx.toFixed(1), anchor: rtl ? 'end' : 'start'
    };
  });
  return { w, h, bars, rowsText: rows.map((c) => catName(c.category) + ' ' + money(c.total)).join('، ') };
}
