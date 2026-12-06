import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setup, closeAll, U1, U2 } from "../testing/harness.js";
import { login, sleep } from "../testing/wsutil.js";

after(closeAll);

test("GET /notifications: إشعاراتي بس، الأحدث أول، مع unread_count وpagination", async () => {
  const { api } = await setup();
  assert.equal((await api("GET", "/notifications")).status, 401);
  const r = await api("GET", "/notifications", { as: U1 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((n) => n.id), [3, 2, 1]);
  assert.deepEqual(r.body.meta, { page: 1, limit: 20, total: 3, pages: 1, unread_count: 2 });
  assert.deepEqual(Object.keys(r.body.data[0]).sort(), ["body", "created_at", "data", "id", "kind", "read_at", "title"]); // من غير user_id

  const other = await api("GET", "/notifications", { as: U2 });
  assert.deepEqual(other.body.data.map((n) => n.id), [4]);
  assert.equal(other.body.meta.unread_count, 1);

  const p = await api("GET", "/notifications?limit=2&page=2", { as: U1 });
  assert.deepEqual(p.body.data.map((n) => n.id), [1]);
  assert.deepEqual(p.body.meta, { page: 2, limit: 2, total: 3, pages: 2, unread_count: 2 });
});

test("GET /notifications: فلتر unread + تحقق", async () => {
  const { api } = await setup();
  const unread = await api("GET", "/notifications?unread=true", { as: U1 });
  assert.deepEqual(unread.body.data.map((n) => n.id), [3, 1]);
  assert.equal(unread.body.meta.total, 2);
  const read = await api("GET", "/notifications?unread=false", { as: U1 });
  assert.deepEqual(read.body.data.map((n) => n.id), [2]);
  for (const qs of ["limit=51", "limit=0", "page=0", "unread=maybe", "unread=1"]) {
    const r = await api("GET", "/notifications?" + qs, { as: U1 });
    assert.equal(r.status, 400, qs); assert.equal(r.body.error.code, "VALIDATION_ERROR");
  }
});

test("PATCH /notifications/:id/read: بيعلّم مقروء، idempotent، وبيبلّغ باقي اتصالات المستخدم", async () => {
  const h = await setup();
  const tab = await login(h.wsUrl, U1), other = await login(h.wsUrl, U2);
  const r = await h.api("PATCH", "/notifications/1/read", { as: U1 });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, 1);
  assert.ok(Date.parse(r.body.data.read_at) > 0);
  assert.equal(r.body.meta.unread_count, 1);
  assert.deepEqual(await tab.next("read"), { type: "read", id: 1 });

  const firstReadAt = r.body.data.read_at;
  const again = await h.api("PATCH", "/notifications/1/read", { as: U1 });
  assert.equal(again.status, 200); assert.equal(again.body.data.read_at, firstReadAt); // متغيّرش
  await sleep(100);
  assert.equal(tab.messages.filter((m) => m.type === "read").length, 1); // مفيش push تاني
  assert.equal(other.messages.some((m) => m.type === "read"), false);

  const old = await h.api("PATCH", "/notifications/2/read", { as: U1 }); // كان مقروء أصلًا
  assert.equal(old.body.data.read_at, "2026-12-01T10:00:00Z");
});

test("PATCH /notifications/:id/read: إشعار حد تاني أو مش موجود = 404، id غلط = 400", async () => {
  const { api, tables } = await setup();
  assert.equal((await api("PATCH", "/notifications/1/read")).status, 401);
  const theirs = await api("PATCH", "/notifications/4/read", { as: U1 });
  assert.equal(theirs.status, 404); assert.equal(theirs.body.error.code, "NOTIFICATION_NOT_FOUND");
  assert.equal(tables.kitabi_notifications.find((n) => n.id === 4).read_at, null); // متغيّرش
  assert.equal((await api("PATCH", "/notifications/999/read", { as: U1 })).status, 404);
  for (const id of ["abc", "0", "-1"]) assert.equal((await api("PATCH", `/notifications/${id}/read`, { as: U1 })).status, 400, id);
});

test("PATCH /notifications/read-all: بتاعتي بس، وبيبلّغ التابات", async () => {
  const h = await setup();
  const tab = await login(h.wsUrl, U1);
  const r = await h.api("PATCH", "/notifications/read-all", { as: U1 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { data: { updated: 2 }, meta: { unread_count: 0 } });
  assert.deepEqual(await tab.next("read"), { type: "read", all: true });
  assert.equal(h.tables.kitabi_notifications.find((n) => n.id === 4).read_at, null); // إشعار U2 زي ما هو
  assert.equal(h.tables.kitabi_notifications.find((n) => n.id === 2).read_at, "2026-12-01T10:00:00Z"); // المقروء قبل كده متغيّرش
  const none = await h.api("PATCH", "/notifications/read-all", { as: U1 });
  assert.equal(none.body.data.updated, 0);
  await sleep(100);
  assert.equal(tab.messages.filter((m) => m.type === "read").length, 1); // مفيش push لما مفيش جديد
  assert.equal((await h.api("PATCH", "/notifications/read-all")).status, 401);
});
