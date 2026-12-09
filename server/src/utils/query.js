/* كتابي: أدوات استعلام مشتركة: ترقيم الصفحات + نمط البحث الآمن + شكل الرد. */

export function pageRange({ page, limit }) {
  const from = (page - 1) * limit;
  return { from, to: from + limit - 1 };
}

export function pageMeta({ page, limit }, total) {
  return { page, limit, total, pages: Math.ceil(total / limit) };
}

// بيشيل الرموز اللي ليها معنى في or() بتاع PostgREST وفي ILIKE (, ( ) " \ % _ * :) عشان البحث ميتحوّلش لحقن/wildcards
export function searchPattern(q) {
  if (!q) return null;
  const clean = q.replace(/[,()"\\%_*:]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean ? `*${clean}*` : null;
}

// ترتيب من خريطة جاهزة (القيمة المجهولة = newest). كل ترتيب بيخلص بـ id عشان الصفحات تفضل ثابتة.
export function applySort(query, sort, map) {
  const spec = map[sort] ?? map.newest;
  return spec.reduce((qb, [col, asc]) => qb.order(col, { ascending: asc }), query);
}

// فلتر فترة زمنية على عمود تاريخ: from شاملة و before مش شاملة
export function applyInstantRange(query, col, { created_from: from, created_before: before }) {
  if (from) query = query.gte(col, from);
  if (before) query = query.lt(col, before);
  return query;
}

// فلتر مدى رقمي شامل الطرفين
export function applyNumRange(query, col, min, max) {
  if (min !== undefined) query = query.gte(col, min);
  if (max !== undefined) query = query.lte(col, max);
  return query;
}

export const firstRow = (rows) => (Array.isArray(rows) && rows.length ? rows[0] : null);
