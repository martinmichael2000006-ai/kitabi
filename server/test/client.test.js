/* اختبار realtime.js (عميل الواجهة) على سيرفر حقيقي + WebSocket الجاهز في Node 22. */
import { test, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import KRT from "../../realtime.js";
import { setup, closeAll, orderBody, U1, ADMIN } from "../testing/harness.js";
import { tokenFor } from "../testing/auth.js";
import { sleep } from "../testing/wsutil.js";

afterEach(() => KRT.stop());
after(closeAll);

const until = async (fn, ms = 3000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = await fn(); if (v) return v; await sleep(15); }
  throw new Error("until timeout");
};
const fast = { backoffMin: 20, backoffMax: 60, pingMs: 5000 };

test("العميل: بيتصل وبيجيب غير المقروء، وبيستقبل إشعار فوري وبيعدّ", async () => {
  const h = await setup();
  const got = { notes: [], unread: [], sync: null, states: [] };
  KRT.start({
    ...fast, apiBase: h.url, getToken: () => tokenFor(U1),
    onNotification: (n) => got.notes.push(n), onUnread: (c) => got.unread.push(c), onSync: (items, c) => { got.sync = { items, c }; }, onState: (s) => got.states.push(s),
  });
  await until(() => KRT.state() === "open");
  await until(() => got.sync);
  assert.deepEqual(got.sync.items.map((n) => n.id), [3, 1]);
  assert.equal(got.sync.c, 2);
  assert.equal(KRT.unread(), 2);
  assert.deepEqual(got.states.slice(0, 2), ["connecting", "open"]);

  await h.api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [1] }) });
  await h.api("PATCH", "/orders/1/status", { as: ADMIN, body: { status: "shipped" } });
  await until(() => got.notes.length === 1);
  assert.equal(got.notes[0].body, "طلبك خرج للتوصيل");
  assert.equal(KRT.unread(), 3);

  // تعليم مقروء من REST: العدّاد بيتحدّث
  await KRT.markRead(got.notes[0].id);
  assert.equal(KRT.unread(), 2);
  const all = await KRT.markAllRead();
  assert.equal(all.updated, 2); assert.equal(KRT.unread(), 0);
  const page = await KRT.list({ limit: 2 });
  assert.equal(page.data.length, 2); assert.equal(page.meta.total, 4);
});

test("العميل: إعادة اتصال تلقائي بعد قطع السيرفر، بتوكن جديد، وبيعمل sync تاني", async () => {
  const h = await setup();
  let tokens = 0, syncs = 0;
  const states = []; // بنعتمد على تسلسل الحالات مش على polling (إعادة الاتصال أسرع من الـ polling)
  KRT.start({ ...fast, apiBase: h.url, getToken: () => { tokens++; return tokenFor(U1); }, onSync: () => { syncs++; }, onState: (s) => states.push(s) });
  const opens = () => states.filter((s) => s === "open").length;
  await until(() => opens() === 1 && syncs === 1);
  h.hub.disconnectUser(U1, 1013, "try_later");
  await until(() => opens() === 2 && syncs === 2);
  assert.ok(states.slice(states.indexOf("open") + 1).includes("closed")); // اتقطع فعلًا ثم رجع
  assert.ok(tokens >= 3); // اتصال + sync REST + اتصال تاني بتوكن جديد
  assert.deepEqual(h.hub.stats(), { connections: 1, users: 1 });
  // قطع بسبب انتهاء التوكن (4401) برضه بيرجع
  h.hub.disconnectUser(U1, 4401, "token_expired");
  await until(() => opens() === 3);
  assert.equal(KRT.state(), "open");
});

test("العميل: بيجدّد التوكن على نفس الاتصال قبل الانتهاء من غير ما ينقطع", async () => {
  const h = await setup();
  const states = [];
  let n = 0;
  KRT.start({ ...fast, refreshRatio: 0.3, apiBase: h.url, onState: (s) => states.push(s), getToken: () => tokenFor(U1, "u@x.com", n++ === 0 ? "2s" : "10m") });
  await until(() => KRT.state() === "open");
  await sleep(2600); // أكتر من عمر التوكن الأولاني
  assert.equal(KRT.state(), "open");
  assert.equal(states.filter((s) => s === "open").length, 1); // اتصال واحد طول الوقت
  assert.equal(h.hub.stats().connections, 1);
});

test("العميل: من غير توكن بيستنّى (waiting) وبيتصل أول ما التوكن يتوفر", async () => {
  const h = await setup();
  let token = null;
  KRT.start({ ...fast, apiBase: h.url, getToken: () => token });
  await until(() => KRT.state() === "waiting");
  assert.equal(h.hub.stats().connections, 0);
  token = await tokenFor(U1);
  await until(() => KRT.state() === "open");
});

test("العميل: stop بيقفل ومبيعيدش الاتصال", async () => {
  const h = await setup();
  KRT.start({ ...fast, apiBase: h.url, getToken: () => tokenFor(U1) });
  await until(() => KRT.state() === "open");
  KRT.stop();
  assert.equal(KRT.state(), "idle");
  await until(() => h.hub.stats().connections === 0);
  await sleep(200);
  assert.equal(h.hub.stats().connections, 0);
});

test("العميل: 4409 (اتفتح اتصال أحدث) = replaced ومبيعيدش لوحده", async () => {
  const h = await setup(undefined, { ws: { maxConnectionsPerUser: 1 } });
  KRT.start({ ...fast, apiBase: h.url, getToken: () => tokenFor(U1) });
  await until(() => KRT.state() === "open");
  const { login } = await import("../testing/wsutil.js");
  await login(h.wsUrl, U1); // اتصال تاني لنفس المستخدم بيطرد التاب
  await until(() => KRT.state() === "replaced");
  await sleep(250);
  assert.equal(KRT.state(), "replaced");
  assert.deepEqual(h.hub.stats(), { connections: 1, users: 1 });
});

test("العميل: ping/pong ميت بيتكشف ويعيد الاتصال (WebSocket وهمي من غير pong)", async () => {
  const instances = [];
  class FakeWS {
    constructor(url) { this.url = url; this.sent = []; instances.push(this); queueMicrotask(() => this.onopen?.()); }
    send(d) { this.sent.push(JSON.parse(d)); if (this.sent.at(-1).type === "auth") queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: "ready", user_id: "u", exp: Math.floor(Date.now() / 1000) + 3600 }) })); }
    close() { this.closed = true; }
  }
  KRT.start({ apiBase: "http://x.test", getToken: () => "tok", WebSocketImpl: FakeWS, fetchImpl: async () => new Response(JSON.stringify({ data: [], meta: { unread_count: 0 } })),
    backoffMin: 10, backoffMax: 20, pingMs: 40, pongTimeoutMs: 40 });
  await until(() => KRT.state() === "open");
  assert.equal(instances[0].url, "ws://x.test/ws");
  assert.deepEqual(instances[0].sent[0], { type: "auth", token: "tok" }); // التوكن في أول رسالة مش في الـ URL
  await until(() => instances[0].sent.some((m) => m.type === "ping"));
  await until(() => instances.length === 2, 1500); // مفيش pong ← قفل وإعادة اتصال
  assert.equal(instances[0].closed, true);
  await until(() => KRT.state() === "open");
});
