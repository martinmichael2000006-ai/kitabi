import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setup, closeAll, orderBody, U1, U2, U3, ADMIN, MOD } from "../testing/harness.js";

after(closeAll);

test("POST /orders (market): يحسب السعر والشحن من الـ DB ويحجز العروض", async () => {
  const { api, tables } = await setup();
  const r = await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [2, 1, 2] }) });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.data, { order_id: 1, subtotal: 300, ship_fee: 40, total: 340 });
  const o = tables.kitabi_orders[0];
  assert.equal(o.user_id, U1);
  assert.equal(o.phone, "01000000001"); // المسافات اتشالت
  assert.deepEqual(o.items.map((i) => i.id), [1, 2]);
  assert.equal(o.items[0].seller_phone, "01000000000"); // بيانات البائع محفوظة في الطلب (زي SQL)
  for (const id of [1, 2]) {
    const l = tables.kitabi_listings.find((x) => x.id === id);
    assert.equal(l.status, "reserved"); assert.equal(l.order_id, 1);
  }
});

test("POST /orders: عرض مش متاح = 409 وبيفك حجز اللي اتحجز، والسعر مش بيتاخد من العميل", async () => {
  const { api, tables } = await setup();
  for (const ids of [[3, 4], [3, 7], [3, 6], [3, 5], [3, 999]]) {
    const r = await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: ids }) });
    assert.equal(r.status, 409, JSON.stringify(ids));
    assert.equal(r.body.error.code, "LISTING_UNAVAILABLE");
    assert.equal(tables.kitabi_listings.find((x) => x.id === 3).status, "approved");
  }
  assert.equal(tables.kitabi_orders.length, 0);
  const r = await api("POST", "/orders", { as: U1, body: orderBody({ price: 1, total: 1 }) });
  assert.equal(r.status, 400); // حقول غريبة مرفوضة (strict)
});

test("POST /orders: تحقق المدخلات + حظر + مصادقة", async () => {
  const { api } = await setup();
  assert.equal((await api("POST", "/orders", { body: orderBody() })).status, 401);
  const bad = [
    { phone: "abc" }, { whatsapp: undefined }, { name: "ا" }, { address: "قصير" }, { listing_ids: [] },
    { listing_ids: Array.from({ length: 21 }, (_, i) => i + 1) }, { listing_ids: [0] }, { kind: "x" }, { notes: "ن".repeat(301) },
  ];
  for (const over of bad) {
    const r = await api("POST", "/orders", { as: U1, body: orderBody(over) });
    assert.equal(r.status, 400, JSON.stringify(over));
    assert.equal(r.body.error.code, "VALIDATION_ERROR");
    assert.ok(Array.isArray(r.body.error.details) && r.body.error.details.length);
  }
  const gov = await api("POST", "/orders", { as: U1, body: orderBody({ gov: "المريخ" }) });
  assert.equal(gov.status, 400); assert.equal(gov.body.error.code, "INVALID_GOV");
  const banned = await api("POST", "/orders", { as: U3, body: orderBody() });
  assert.equal(banned.status, 403); assert.equal(banned.body.error.code, "BANNED");
});

test("POST /orders (request): السعر من kitabi_store، ونفاد المخزون، وحد 8 طلبات/ساعة", async () => {
  const { api, tables } = await setup();
  const base = { kind: "request", name: "أحمد علي", phone: "01000000001", whatsapp: "01000000001", gov: "أسوان", address: "شارع النيل 10 أسوان", title: "كتاب ما" };
  let r = await api("POST", "/orders", { as: U1, body: { ...base, isbn: "123" } });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.data, { order_id: 1, ship_fee: 75, price: 90, total: 165 });
  r = await api("POST", "/orders", { as: U1, body: base });
  assert.deepEqual(r.body.data, { order_id: 2, ship_fee: 75, price: null, total: 75 });
  assert.equal(tables.kitabi_orders[1].subtotal, 0);
  r = await api("POST", "/orders", { as: U1, body: { ...base, isbn: "999" } });
  assert.equal(r.status, 409); assert.equal(r.body.error.code, "UNAVAILABLE");
  r = await api("POST", "/orders", { as: U1, body: { ...base, isbn: "777" } }); // مخفي = زي مش موجود
  assert.equal(r.status, 201); assert.equal(r.body.data.price, null);
  for (let i = 0; i < 5; i++) assert.equal((await api("POST", "/orders", { as: U1, body: base })).status, 201);
  r = await api("POST", "/orders", { as: U1, body: base }); // التاسع
  assert.equal(r.status, 429); assert.equal(r.body.error.code, "TOO_MANY_ORDERS");
  assert.equal((await api("POST", "/orders", { as: U2, body: base })).status, 201); // مستخدم تاني مش متأثر
});

test("GET /orders: طلباتي بس، من غير بيانات البائعين، مع pagination وفلاتر", async () => {
  const { api } = await setup();
  await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [1] }) });
  await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [2], gov: "أسوان" }) });
  await api("POST", "/orders", { as: U2, body: orderBody({ listing_ids: [3] }) });

  let r = await api("GET", "/orders", { as: U1 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.meta, { page: 1, limit: 20, total: 2, pages: 1 });
  assert.deepEqual(r.body.data.map((o) => o.id), [2, 1]); // الأحدث الأول
  const o = r.body.data[0];
  assert.equal("phone" in o, false); assert.equal("admin_note" in o, false); assert.equal("user_id" in o, false);
  assert.deepEqual(Object.keys(o.items[0]).sort(), ["author", "price", "title"]);

  r = await api("GET", "/orders?limit=1&page=2", { as: U1 });
  assert.deepEqual(r.body.data.map((x) => x.id), [1]);
  assert.deepEqual(r.body.meta, { page: 2, limit: 1, total: 2, pages: 2 });
  r = await api("GET", "/orders?page=9", { as: U1 });
  assert.deepEqual(r.body.data, []); assert.equal(r.body.meta.total, 2);

  assert.equal((await api("GET", "/orders?status=new", { as: U1 })).body.meta.total, 2);
  assert.equal((await api("GET", "/orders?status=shipped", { as: U1 })).body.meta.total, 0);
  assert.deepEqual((await api("GET", "/orders?q=أسوان", { as: U1 })).body.data.map((x) => x.id), [2]);
  assert.deepEqual((await api("GET", "/orders?q=1", { as: U1 })).body.data.map((x) => x.id), [1]); // id=1
  assert.equal((await api("GET", "/orders?q=%25_*,()", { as: U1 })).status, 200); // رموز خاصة مبتكسرش

  for (const qs of ["page=0", "limit=101", "limit=x", "status=bogus", "scope=x", "q=" + "a".repeat(101), "q=a&q=b"]) {
    const bad = await api("GET", "/orders?" + qs, { as: U1 });
    assert.equal(bad.status, 400, qs); assert.equal(bad.body.error.code, "VALIDATION_ERROR");
  }
  assert.equal((await api("GET", "/orders")).status, 401);
});

test("GET /orders?scope=all: للأدمن بصلاحية orders بس", async () => {
  const { api } = await setup();
  await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [1] }) });
  await api("POST", "/orders", { as: U2, body: orderBody({ listing_ids: [2], name: "سارة محمود" }) });
  assert.equal((await api("GET", "/orders?scope=all", { as: U1 })).status, 403);
  assert.equal((await api("GET", "/orders?scope=all", { as: MOD })).status, 403);
  const r = await api("GET", "/orders?scope=all", { as: ADMIN });
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 2);
  assert.equal(r.body.data[0].phone, "01000000001"); // الأدمن بيشوف كل الأعمدة
  assert.deepEqual((await api("GET", "/orders?scope=all&q=سارة", { as: ADMIN })).body.data.map((o) => o.id), [2]);
  assert.equal((await api("GET", "/orders?scope=all&q=01000000001", { as: ADMIN })).body.meta.total, 2);
});

test("GET /orders/:id: صاحب الطلب أو أدمن فقط، وغير كده 404", async () => {
  const { api } = await setup();
  await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [1] }) });
  let r = await api("GET", "/orders/1", { as: U1 });
  assert.equal(r.status, 200); assert.equal(r.body.data.id, 1);
  for (const k of ["phone", "user_id", "admin_note", "name", "whatsapp"]) assert.equal(k in r.body.data, false, k);
  assert.equal(r.body.data.items[0].seller_phone, undefined);
  assert.equal((await api("GET", "/orders/1", { as: U2 })).status, 404);
  assert.equal((await api("GET", "/orders/1", { as: MOD })).status, 404);
  r = await api("GET", "/orders/1", { as: ADMIN });
  assert.equal(r.status, 200); assert.equal(r.body.data.phone, "01000000001"); assert.equal(r.body.data.items[0].seller_phone, "01000000000");
  assert.equal((await api("GET", "/orders/55", { as: ADMIN })).status, 404);
  for (const id of ["abc", "0", "-1", "1.5", "99999999999999999"]) assert.equal((await api("GET", "/orders/" + id, { as: U1 })).status, 400, id);
});

test("PATCH /orders/:id/status: صلاحيات + حالات + مزامنة العروض + audit", async () => {
  const { api, tables } = await setup();
  await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [1, 2] }) }); // #1
  await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [3] }) }); // #2
  const st = (id, body, as = ADMIN) => api("PATCH", `/orders/${id}/status`, { as, body });

  assert.equal((await st(1, { status: "confirmed" }, U1)).status, 403); // صاحب الطلب مش أدمن
  assert.equal((await st(1, { status: "confirmed" }, MOD)).status, 403);
  assert.equal((await api("PATCH", "/orders/1/status", { body: { status: "confirmed" } })).status, 401);
  for (const body of [{}, { status: "done" }, { status: "new", extra: 1 }, { price: -1 }, { price: 1.5 }, { price: 1_000_001 }]) {
    assert.equal((await st(1, body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await st(55, { status: "confirmed" })).status, 404);

  let r = await st(1, { status: "confirmed" });
  assert.equal(r.status, 200); assert.equal(r.body.data.status, "confirmed");
  assert.equal(tables.kitabi_listings.find((l) => l.id === 1).status, "reserved"); // لسه محجوز
  assert.equal((await st(1, { status: "shipped" })).status, 200);
  assert.equal((await st(1, { status: "new" })).status, 200); // SQL بيسمح بالرجوع قبل الحالة النهائية

  assert.equal((await st(1, { price: 10 })).body.error.code, "PRICE_NOT_ALLOWED"); // market

  r = await st(1, { status: "delivered" });
  assert.equal(r.status, 200);
  assert.deepEqual(tables.kitabi_listings.filter((l) => [1, 2].includes(l.id)).map((l) => l.status), ["sold", "sold"]);
  r = await st(1, { status: "cancelled" });
  assert.equal(r.status, 409); assert.equal(r.body.error.code, "ORDER_FINAL");

  r = await st(2, { status: "cancelled" });
  assert.equal(r.status, 200);
  const l3 = tables.kitabi_listings.find((l) => l.id === 3);
  assert.equal(l3.status, "approved"); assert.equal(l3.order_id, null); // رجع للبيع
  assert.equal((await st(2, { status: "new" })).status, 409);

  const actions = tables.kitabi_audit.map((a) => `${a.action}:${a.target}`);
  assert.ok(actions.includes("order_status:1") && actions.includes("order_status:2"));
  assert.equal(tables.kitabi_audit[0].actor, ADMIN);
});

test("PATCH /orders/:id/status: تسعير طلب الكتالوج بيحسب الإجمالي ويحدّث البند", async () => {
  const { api, tables } = await setup();
  const base = { kind: "request", name: "أحمد علي", phone: "01000000001", whatsapp: "01000000001", gov: "القاهرة", address: "شارع النيل 10 القاهرة", title: "كتاب ما" };
  await api("POST", "/orders", { as: U1, body: base });
  const r = await api("PATCH", "/orders/1/status", { as: ADMIN, body: { price: 150, status: "confirmed" } });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.data.subtotal, r.body.data.ship_fee, r.body.data.total, r.body.data.status], [150, 40, 190, "confirmed"]);
  assert.equal(tables.kitabi_orders[0].items[0].price, 150);
  assert.ok(tables.kitabi_audit.some((a) => a.action === "order_price"));
  const u = await api("GET", "/orders/1", { as: U1 });
  assert.equal(u.body.data.total, 190);
});

test("خطأ قاعدة البيانات = 500 DB_ERROR من غير تسريب التفاصيل", async () => {
  const { api } = await setup(undefined, { failTable: "kitabi_orders" });
  const r = await api("GET", "/orders", { as: U1 });
  assert.equal(r.status, 500);
  assert.equal(r.body.error.code, "DB_ERROR");
  assert.equal(JSON.stringify(r.body).includes("secret"), false);
});

test("سباق: طلبين في نفس الوقت على نفس العرض = واحد ينجح والتاني 409", async () => {
  const { api, tables } = await setup();
  const rs = await Promise.all([U1, U2].map((u) => api("POST", "/orders", { as: u, body: orderBody({ listing_ids: [1] }) })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409]);
  assert.equal(tables.kitabi_orders.length, 1);
  assert.equal(tables.kitabi_listings.find((l) => l.id === 1).status, "reserved");
});
