import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setup, closeAll, orderBody, U1, U2, ADMIN } from "../testing/harness.js";
import { tokenFor } from "../testing/auth.js";
import { connect, login, sleep } from "../testing/wsutil.js";

after(closeAll);

test("WS: مصادقة بأول رسالة → ready، وping/pong", async () => {
  const h = await setup();
  const c = await login(h.wsUrl, U1);
  assert.equal(c.ready.user_id, U1);
  assert.ok(c.ready.exp > Date.now() / 1000);
  c.send({ type: "ping" });
  await c.next("pong");
  assert.deepEqual(h.hub.stats(), { connections: 1, users: 1 });
});

test("WS: مصادقة بالـ query ?token=", async () => {
  const h = await setup();
  const c = connect(h.wsUrl, { query: "?token=" + (await tokenFor(U1)) });
  const ready = await c.next("ready");
  assert.equal(ready.user_id, U1);
});

test("WS: توكن غلط/منتهي/مفيش auth = إغلاق بكود واضح", async () => {
  const h = await setup(undefined, { ws: { authTimeoutMs: 150 } });
  const bad = connect(h.wsUrl); await bad.opened; bad.send({ type: "auth", token: "not.a.jwt" });
  assert.deepEqual(await bad.closed, { code: 4401, reason: "invalid_token" });

  const expired = connect(h.wsUrl); await expired.opened; expired.send({ type: "auth", token: await tokenFor(U1, "u@x.com", "-30s") });
  assert.deepEqual(await expired.closed, { code: 4401, reason: "token_expired" });

  const first = connect(h.wsUrl); await first.opened; first.send({ type: "ping" }); // أي حاجة غير auth قبل المصادقة
  assert.deepEqual(await first.closed, { code: 4401, reason: "auth_required" });

  const silent = connect(h.wsUrl); await silent.opened;
  assert.deepEqual(await silent.closed, { code: 4408, reason: "auth_timeout" });

  const q = connect(h.wsUrl, { query: "?token=garbage" });
  assert.equal((await q.closed).code, 4401);
  await sleep(100); // السيرفر بينضّف بعد ما العميل يشوف الإغلاق بلحظة
  assert.equal(h.hub.stats().connections, 0);
});

test("WS: مسار غلط 404، وOrigin بيتفحص مقابل CORS_ORIGINS", async () => {
  const h = await setup(undefined, { cfgOver: { corsOrigins: ["https://app.example"] } });
  const wrong = connect(h.wsUrl.replace("/ws", "/nope"));
  await assert.rejects(wrong.opened, (e) => e.status === 404);
  const evil = connect(h.wsUrl, { headers: { Origin: "https://evil.example" } });
  await assert.rejects(evil.opened, (e) => e.status === 403);
  const none = connect(h.wsUrl, { headers: { Origin: "null" } });
  await assert.rejects(none.opened, (e) => e.status === 403);
  const ok = connect(h.wsUrl, { headers: { Origin: "https://app.example" } });
  await ok.opened;
  const noOrigin = connect(h.wsUrl); // عميل مش متصفح
  await noOrigin.opened;
  assert.equal(h.hub.stats().connections, 2);
});

test("WS: غرف حسب user_id، والـ push بيوصل لكل اتصالات المستخدم بس", async () => {
  const h = await setup();
  const a1 = await login(h.wsUrl, U1), a2 = await login(h.wsUrl, U1), b = await login(h.wsUrl, U2);
  assert.deepEqual(h.hub.stats(), { connections: 3, users: 2 });
  assert.equal(h.hub.push(U1, { type: "notification", data: { hello: 1 } }), 2);
  await a1.next("notification"); await a2.next("notification");
  await sleep(100);
  assert.equal(b.messages.some((m) => m.type === "notification"), false);
  assert.equal(h.hub.push("00000000-0000-4000-8000-0000000000ff", { type: "x" }), 0); // مفيش اتصال
  a1.close(); await a1.closed; await sleep(30);
  assert.equal(h.hub.push(U1, { type: "notification" }), 1); // الغرفة اتنضّفت من المقفول
  b.close(); await b.closed; await sleep(30);
  assert.deepEqual(h.hub.stats(), { connections: 1, users: 1 });
});

test("WS: حد الاتصالات للمستخدم (الأقدم بيتقفل 4409)", async () => {
  const h = await setup(undefined, { ws: { maxConnectionsPerUser: 2 } });
  const c1 = await login(h.wsUrl, U1), c2 = await login(h.wsUrl, U1), c3 = await login(h.wsUrl, U1);
  assert.deepEqual(await c1.closed, { code: 4409, reason: "replaced" });
  assert.equal(c2.ws.readyState, 1); assert.equal(c3.ws.readyState, 1);
  assert.equal(h.hub.push(U1, { type: "t" }), 2);
});

test("WS: رسالة كبيرة 1009، binary 1003، JSON غلط بيرد بخطأ، فلود رسائل 4429", async () => {
  const h = await setup(undefined, { ws: { maxPayload: 1024, msgMax: 6, msgWindowMs: 5000 } });
  const big = await login(h.wsUrl, U1);
  big.send("x".repeat(2000));
  assert.equal((await big.closed).code, 1009);

  const bin = await login(h.wsUrl, U1);
  bin.send(Buffer.from([1, 2, 3]));
  assert.equal((await bin.closed).code, 1003);

  const junk = await login(h.wsUrl, U1);
  junk.send("not json"); const e1 = await junk.next("error"); assert.equal(e1.code, "BAD_MESSAGE");
  junk.send({ type: "subscribe", room: "user:" + U2 }); // مفيش اشتراك في غرف حد تاني
  const e2 = await junk.waitFor((m) => m.code === "UNKNOWN_TYPE"); assert.ok(e2);
  assert.equal(junk.ws.readyState, 1);

  const flood = await login(h.wsUrl, U1);
  for (let i = 0; i < 10; i++) flood.send({ type: "ping" });
  assert.equal((await flood.closed).code, 4429);
});

test("WS: التوكن بيقفل الاتصال وقت انتهائه، والتجديد على نفس الاتصال بيمدّه", async () => {
  const h = await setup();
  const dying = await login(h.wsUrl, U1, { expiresIn: "2s" });
  const renewed = await login(h.wsUrl, U2, { expiresIn: "2s" });
  await sleep(300);
  renewed.send({ type: "auth", token: await tokenFor(U2, "u@x.com", "10m") });
  const second = await renewed.waitFor((m) => m.type === "ready" && m !== renewed.ready);
  assert.ok(second.exp > renewed.ready.exp);
  assert.deepEqual(await dying.closed, { code: 4401, reason: "token_expired" });
  await sleep(300);
  assert.equal(renewed.ws.readyState, 1); // لسه شغّال بعد ما التوكن الأولاني انتهى
  const t0 = Date.now();
  assert.ok(t0 > 0);
});

test("WS: تجديد التوكن لمستخدم تاني = 4403", async () => {
  const h = await setup();
  const c = await login(h.wsUrl, U1);
  c.send({ type: "auth", token: await tokenFor(U2) });
  assert.deepEqual(await c.closed, { code: 4403, reason: "user_mismatch" });
});

test("WS: heartbeat بيقفل الاتصال الميت (من غير pong)", async () => {
  const h = await setup(undefined, { ws: { heartbeatMs: 80 } });
  const dead = await login(h.wsUrl, U1, { autoPong: false });
  const alive = await login(h.wsUrl, U2);
  const info = await dead.closed;
  assert.equal(info.code, 1006); // terminate
  await sleep(250);
  assert.equal(alive.ws.readyState, 1);
  assert.deepEqual(h.hub.stats(), { connections: 1, users: 1 });
});

test("WS: disconnectUser وhub.close", async () => {
  const h = await setup();
  const a = await login(h.wsUrl, U1), b = await login(h.wsUrl, U2);
  h.hub.disconnectUser(U1, 4401, "kicked");
  assert.deepEqual(await a.closed, { code: 4401, reason: "kicked" });
  await h.hub.close();
  assert.equal((await b.closed).code, 1001);
  await assert.rejects(connect(h.wsUrl).opened); // بعد القفل مفيش اتصالات جديدة
});

test("WS: لو التحقق من التوكن مش متظبّط = 1011 (مش 4401)", async () => {
  const h = await setup(undefined, { cfgOver: { supabaseUrl: null } });
  const c = connect(h.wsUrl); await c.opened; c.send({ type: "auth", token: "a.b.c" });
  assert.equal((await c.closed).code, 1011);
});

// ---------- تغيير حالة الطلب → إشعار فوري ----------
async function withOrder(opts) {
  const h = await setup(undefined, opts);
  assert.equal((await h.api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [1] }) })).status, 201);
  return h;
}
const patch = (h, id, body, as = ADMIN) => h.api("PATCH", `/orders/${id}/status`, { as, body });

test("إشعار فوري لصاحب الطلب لما الأدمن يغيّر الحالة (وحفظه في DB)", async () => {
  const h = await withOrder();
  const owner = await login(h.wsUrl, U1), other = await login(h.wsUrl, U2), second = await login(h.wsUrl, U1);
  const r = await patch(h, 1, { status: "confirmed" });
  assert.equal(r.status, 200);
  const n = await owner.next("notification");
  await second.next("notification"); // تاب تاني لنفس المستخدم
  assert.equal(n.data.kind, "order_status");
  assert.equal(n.data.title, "طلب رقم #1");
  assert.equal(n.data.body, "تم تأكيد طلبك");
  assert.deepEqual(n.data.data, { order_id: 1, status: "confirmed", previous_status: "new" });
  assert.equal(n.data.read_at, null);
  assert.equal("user_id" in n.data, false);
  const row = h.tables.kitabi_notifications.find((x) => x.id === n.data.id);
  assert.equal(row.user_id, U1);
  await sleep(150);
  assert.equal(other.messages.some((m) => m.type === "notification"), false); // مستخدم تاني مبيستلمش

  await patch(h, 1, { status: "shipped" });
  assert.equal((await owner.waitFor((m) => m.type === "notification" && m.data.data.status === "shipped")).data.body, "طلبك خرج للتوصيل");
});

test("مفيش إشعار لو نفس الحالة، أو تسعير بس، أو أدمن مش مصرّح له", async () => {
  const h = await withOrder();
  const owner = await login(h.wsUrl, U1);
  const before = h.tables.kitabi_notifications.length;
  assert.equal((await patch(h, 1, { status: "new" })).status, 200); // نفس الحالة
  assert.equal((await patch(h, 1, { status: "confirmed" }, U2)).status, 403);
  assert.equal((await patch(h, 1, { status: "bogus" })).status, 400);
  assert.equal((await patch(h, 55, { status: "confirmed" })).status, 404);
  await sleep(150);
  assert.equal(h.tables.kitabi_notifications.length, before);
  assert.equal(owner.messages.some((m) => m.type === "notification"), false);
});

test("المستخدم أوفلاين: الإشعار بيتحفظ ويتجاب من GET /notifications بعدين", async () => {
  const h = await withOrder();
  assert.equal((await patch(h, 1, { status: "cancelled" })).status, 200);
  const r = await h.api("GET", "/notifications?unread=true", { as: U1 });
  assert.equal(r.body.data[0].body, "تم إلغاء طلبك");
  assert.equal(r.body.data[0].data.order_id, 1);
});

test("فشل حفظ الإشعار مبيكسرش تغيير حالة الطلب ومفيش push", async () => {
  const h = await withOrder({ failTable: "kitabi_notifications" });
  const owner = await login(h.wsUrl, U1);
  const r = await patch(h, 1, { status: "confirmed" });
  assert.equal(r.status, 200); assert.equal(r.body.data.status, "confirmed");
  await sleep(150);
  assert.equal(owner.messages.some((m) => m.type === "notification"), false);
});

test("إلغاء/تسليم: إشعار بالحالة الجديدة والقديمة", async () => {
  const h = await withOrder();
  const owner = await login(h.wsUrl, U1);
  await patch(h, 1, { status: "confirmed" });
  await patch(h, 1, { status: "delivered" });
  const n = await owner.waitFor((m) => m.type === "notification" && m.data.data.status === "delivered");
  assert.equal(n.data.data.previous_status, "confirmed");
  assert.equal(n.data.body, "تم تسليم طلبك");
});
