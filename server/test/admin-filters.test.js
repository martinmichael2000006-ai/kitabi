import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setup, closeAll, seed, U1, U2, ADMIN, MOD } from "../testing/harness.js";

after(closeAll);

const order = (id, over) => ({
  id, user_id: U2, kind: "market", status: "new", name: `عميل ${id}`, phone: "01000000000", whatsapp: "01000000000", gov: "القاهرة",
  address: "شارع التحرير 12", notes: null, admin_note: null, subtotal: 0, ship_fee: 40, total: 40, items: [],
  created_at: "2026-11-01T10:00:00.000Z", updated_at: "2026-11-01T10:00:00.000Z", ...over,
});

// 4 طلبات بتنويع النوع والمحافظة والحالة والمبلغ والتاريخ
function data() {
  const t = seed();
  t.kitabi_orders = [
    order(1, { user_id: U1, subtotal: 300, total: 340, created_at: "2026-11-01T10:00:00.000Z" }),
    order(2, { kind: "request", status: "confirmed", gov: "أسوان", subtotal: 100, ship_fee: 75, total: 175, created_at: "2026-11-10T10:00:00.000Z" }),
    order(3, { user_id: U1, status: "delivered", subtotal: 500, total: 540, created_at: "2026-11-20T10:00:00.000Z" }),
    order(4, { kind: "request", subtotal: 100, total: 140, created_at: "2026-12-01T10:00:00.000Z" }),
  ];
  // العروض: 6 sold (nov 600). نضيف sold تانيين بفئات مختلفة، ونحط عرض 1 قديم
  const l6 = t.kitabi_listings.find((l) => l.id === 6);
  t.kitabi_listings.push({ ...l6, id: 9, category: "sci", price: 250 }, { ...l6, id: 10, category: "kids", price: 90, cond: "new" });
  t.kitabi_listings.find((l) => l.id === 1).created_at = "2020-01-01T00:00:00.000Z";
  t.kitabi_listings.find((l) => l.id === 2).category = "hist";
  return t;
}
const ids = (r) => r.body.data.map((x) => x.id);

test("GET /orders?scope=all: فلاتر kind/gov/status/total بتتجمّع مع بعض", async () => {
  const { api } = await setup(data());
  assert.deepEqual(ids(await api("GET", "/orders?scope=all&kind=request", { as: ADMIN })), [4, 2]);
  assert.deepEqual(ids(await api("GET", "/orders?scope=all&gov=" + encodeURIComponent("أسوان"), { as: ADMIN })), [2]);
  assert.deepEqual(ids(await api("GET", "/orders?scope=all&kind=request&status=new", { as: ADMIN })), [4]);
  assert.deepEqual(ids(await api("GET", "/orders?scope=all&min_total=175&max_total=340", { as: ADMIN })), [2, 1]); // الحدين شاملين
  assert.deepEqual(ids(await api("GET", "/orders?scope=all&min_total=541", { as: ADMIN })), []);
  const w = await api("GET", "/orders?scope=all&q=" + encodeURIComponent("عميل 3"), { as: ADMIN });
  assert.deepEqual(ids(w), [3]); // البحث بالاسم لسه شغال مع الفلاتر الجديدة
});

test("GET /orders: فترة التاريخ (from شاملة، before مش شاملة) والترتيب", async () => {
  const { api } = await setup(data());
  const q = (s) => api("GET", "/orders?scope=all&" + s, { as: ADMIN });
  assert.deepEqual(ids(await q("created_from=2026-11-10T10:00:00.000Z")), [4, 3, 2]); // شاملة
  assert.deepEqual(ids(await q("created_before=2026-11-10T10:00:00.000Z")), [1]); // مش شاملة
  assert.deepEqual(ids(await q("created_from=2026-11-05T00:00:00.000Z&created_before=2026-11-25T00:00:00.000Z")), [3, 2]);
  assert.deepEqual(ids(await q("sort=oldest")), [1, 2, 3, 4]);
  assert.deepEqual(ids(await q("sort=total_desc")), [3, 1, 2, 4]);
  assert.deepEqual(ids(await q("sort=total_asc")), [4, 2, 1, 3]);
  assert.deepEqual(ids(await q("")), [4, 3, 2, 1]); // الافتراضي زي ما كان: الأحدث (id تنازلي)
});

test("GET /orders: الفلاتر مع ترقيم الصفحات (total/pages من النتيجة المفلترة، والصفحات ثابتة)", async () => {
  const { api } = await setup(data());
  const p1 = await api("GET", "/orders?scope=all&sort=total_desc&limit=3&page=1", { as: ADMIN });
  const p2 = await api("GET", "/orders?scope=all&sort=total_desc&limit=3&page=2", { as: ADMIN });
  assert.deepEqual(p1.body.meta, { page: 1, limit: 3, total: 4, pages: 2 });
  assert.deepEqual([...ids(p1), ...ids(p2)], [3, 1, 2, 4]);
  const f = await api("GET", "/orders?scope=all&kind=request&limit=1&page=2", { as: ADMIN });
  assert.deepEqual(f.body.meta, { page: 2, limit: 1, total: 2, pages: 2 });
  assert.deepEqual(ids(f), [2]);
});

test("GET /orders: الفلاتر الجديدة مبتفتحش صلاحيات (scope=all أدمن بس، والمستخدم بيشوف طلباته بس)", async () => {
  const { api } = await setup(data());
  assert.equal((await api("GET", "/orders?scope=all&kind=request", { as: U1 })).status, 403);
  assert.equal((await api("GET", "/orders?scope=all&kind=request", { as: MOD })).status, 403);
  const mine = await api("GET", "/orders?kind=market&sort=total_desc", { as: U1 });
  assert.deepEqual(ids(mine), [3, 1]); // طلبات U1 بس
  assert.equal("phone" in mine.body.data[0], false); // وأعمدة المستخدم زي ما هي
});

test("GET /orders: قيم فلاتر غلط = 400 VALIDATION_ERROR", async () => {
  const { api } = await setup(data());
  for (const qs of ["kind=gift", "sort=cheapest", "min_total=-1", "min_total=abc", "min_total=50&max_total=10", "created_from=2026-11-01", "created_from=2026-12-01T00:00:00.000Z&created_before=2026-11-01T00:00:00.000Z"]) {
    const r = await api("GET", "/orders?scope=all&" + qs, { as: ADMIN });
    assert.equal(r.status, 400, qs);
    assert.equal(r.body.error.code, "VALIDATION_ERROR");
  }
});

test("GET /listings: فلاتر الفئة/الحالة/السعر/التاريخ والترتيب (scope=all)", async () => {
  const { api } = await setup(data());
  const q = (s) => api("GET", "/listings?scope=all&" + s, { as: ADMIN });
  assert.deepEqual(ids(await q("category=sci")), [9]);
  assert.deepEqual(ids(await q("status=sold&cond=new")), [10]);
  assert.deepEqual(ids(await q("status=sold&min_price=100&max_price=300")), [9]);
  assert.deepEqual(ids(await q("created_before=2021-01-01T00:00:00.000Z")), [1]);
  assert.deepEqual(ids(await q("status=approved&sort=price_desc")), [8, 3, 2, 1]);
  assert.deepEqual(ids(await q("status=approved&sort=price_asc&limit=2&page=2")), [3, 8]);
  assert.deepEqual(ids(await q("status=approved&sort=oldest")), [1, 2, 3, 8]);
  assert.deepEqual((await q("status=approved&limit=2")).body.meta, { page: 1, limit: 2, total: 4, pages: 2 });
});

test("GET /listings (public): الفلاتر شغّالة والعام لسه approved بس", async () => {
  const { api } = await setup(data());
  assert.deepEqual(ids(await api("GET", "/listings?category=hist", { as: U1 })), [2]);
  assert.deepEqual(ids(await api("GET", "/listings?sort=price_desc&min_price=200", { as: U1 })), [8, 3, 2]);
  assert.equal((await api("GET", "/listings?category=sci", { as: U1 })).body.data.length, 0); // sci الوحيد sold، مش public
  assert.equal((await api("GET", "/listings?status=pending", { as: U1 })).status, 400); // القيد القديم لسه
  assert.equal((await api("GET", "/listings?scope=all&category=poetry", { as: ADMIN })).status, 400);
  assert.equal((await api("GET", "/listings?scope=all&min_price=500&max_price=100", { as: ADMIN })).status, 400);
});

test("GET /listings/stats: صلاحية listings، عدّاد الحالات، والمبيعات حسب الفئة بـ include=sales", async () => {
  const { api } = await setup(data());
  assert.equal((await api("GET", "/listings/stats")).status, 401);
  assert.equal((await api("GET", "/listings/stats", { as: U1 })).status, 403);
  assert.equal((await api("GET", "/listings/stats", { as: MOD })).status, 403);

  const base = await api("GET", "/listings/stats", { as: ADMIN });
  assert.equal(base.status, 200);
  assert.deepEqual(base.body.data.by_status, { pending: 1, approved: 4, reserved: 1, sold: 3, rejected: 1 });
  assert.equal("sales_by_category" in base.body.data, false); // من غير include مفيش تجميع تقيل

  const s = await api("GET", "/listings/stats?include=sales", { as: ADMIN });
  assert.deepEqual(s.body.data.sales_by_category, [
    { category: "nov", count: 1, total: 600 },
    { category: "sci", count: 1, total: 250 },
    { category: "kids", count: 1, total: 90 },
  ]);
  assert.equal(s.body.data.sales_truncated, false);
  assert.equal((await api("GET", "/listings/stats?include=everything", { as: ADMIN })).status, 400);
});
