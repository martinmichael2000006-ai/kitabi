/* كتابي: اختبارات قفل اتصالات WebSocket عند الحظر (hub + adminAccess.bannedAmong).
   بتبني createHub مباشرة بـ verifyToken وهمي (من غير express/jose/Supabase)، فبتتشغّل لوحدها بـ: node --test test/ws-ban.test.js
   اختبار التوصيل الكامل في createApp (Supabase وهمي + JWT حقيقي) في test/ws-ban-app.test.js. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import WebSocket from "ws";
import { createHub } from "../src/ws/hub.js";
import { createAdminAccess } from "../src/services/adminAccess.js";
import { AppError } from "../src/utils/AppError.js";

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const U1 = uuid(1), U2 = uuid(2), U3 = uuid(3);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// توكن وهمي: "uid:<uuid>" أو أي حاجة تانية = غلط
async function verifyToken(token) {
  const m = /^uid:([0-9a-f-]{36})$/.exec(String(token));
  if (!m) throw AppError.unauthorized("Invalid token", "INVALID_TOKEN");
  return { id: m[1], exp: Math.floor(Date.now() / 1000) + 600 };
}

const live = [];
const clients = new Set();
after(async () => {
  for (const c of clients) { try { c.ws.terminate(); } catch { /* ok */ } }
  for (const l of live) { await l.hub.close(); l.server.close(); }
});

async function start(hubOpts = {}) {
  const hub = createHub({ verifyToken, logger: { error() {} }, ...hubOpts });
  const server = http.createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  hub.attach(server);
  live.push({ hub, server });
  return { hub, url: `ws://127.0.0.1:${server.address().port}/ws` };
}

function connect(url) {
  const ws = new WebSocket(url);
  const c = { ws, messages: [], closeInfo: null };
  c.closed = new Promise((res) => ws.on("close", (code, reason) => { c.closeInfo = { code, reason: reason.toString() }; res(c.closeInfo); }));
  c.opened = new Promise((res, rej) => { ws.on("open", () => res(c)); ws.on("error", rej); });
  c.opened.catch(() => {});
  ws.on("message", (d) => c.messages.push(JSON.parse(d.toString())));
  c.send = (o) => ws.send(JSON.stringify(o));
  c.waitFor = async (pred, ms = 2000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const hit = c.messages.find(pred); if (hit) return hit; await sleep(10); }
    throw new Error("waitFor timeout; got " + JSON.stringify(c.messages));
  };
  clients.add(c);
  return c;
}
async function login(url, uid) {
  const c = connect(url);
  await c.opened;
  c.send({ type: "auth", token: "uid:" + uid });
  await c.waitFor((m) => m.type === "ready");
  return c;
}
const bannedSet = (...ids) => new Set(ids);

test("ban: محظور وقت المصادقة = 4423 banned، من غير ready، ومبيدخلش غرفة", async () => {
  const banned = bannedSet(U3);
  const { hub, url } = await start({ isBanned: async (uid) => banned.has(uid) });
  const c = connect(url); await c.opened;
  c.send({ type: "auth", token: "uid:" + U3 });
  assert.deepEqual(await c.closed, { code: 4423, reason: "banned" });
  assert.equal(c.messages.some((m) => m.type === "ready"), false);
  assert.equal(hub.push(U3, { type: "notification" }), 0);
  await sleep(50);
  assert.deepEqual(hub.stats(), { connections: 0, users: 0 });
  // مستخدم عادي لسه بيدخل
  const ok = await login(url, U1);
  assert.equal(ok.ws.readyState, 1);
});

test("ban: التوكن بالـ query ?token= بيتفحص برضه", async () => {
  const { url } = await start({ isBanned: async (uid) => uid === U3 });
  const c = connect(url + "?token=uid:" + U3);
  assert.deepEqual(await c.closed, { code: 4423, reason: "banned" });
});

test("ban: اتحظر وهو متصل → الفحص الدوري يقفل كل اتصالاته (4423) والباقي يفضلوا", async () => {
  const banned = new Set();
  const { hub, url } = await start({ isBanned: async (uid) => banned.has(uid), banCheckMs: 0 });
  const a1 = await login(url, U1), a2 = await login(url, U1), b = await login(url, U2);
  assert.equal(await hub.checkBans(), 0); // مفيش محظور
  assert.equal(a1.ws.readyState, 1);

  banned.add(U1);
  assert.equal(await hub.checkBans(), 1); // مستخدم واحد
  assert.deepEqual(await a1.closed, { code: 4423, reason: "banned" });
  assert.deepEqual(await a2.closed, { code: 4423, reason: "banned" });
  await sleep(30);
  assert.equal(hub.push(U1, { type: "notification" }), 0);
  assert.equal(b.ws.readyState, 1);
  b.send({ type: "ping" });
  await b.waitFor((m) => m.type === "pong");
  assert.deepEqual(hub.stats(), { connections: 1, users: 1 });
});

test("ban: الفحص الدوري بيستخدم bannedAmong (استدعاء واحد بكل المتصلين) وإلا isBanned لكل مستخدم", async () => {
  const calls = [];
  const withBatch = await start({ bannedAmong: async (uids) => { calls.push([...uids].sort()); return new Set([U2]); }, banCheckMs: 0 });
  const x1 = await login(withBatch.url, U1), x2 = await login(withBatch.url, U2);
  assert.equal(await withBatch.hub.checkBans(), 1);
  assert.deepEqual(calls, [[U1, U2]]);
  assert.equal((await x2.closed).code, 4423);
  assert.equal(x1.ws.readyState, 1);

  const asked = [];
  const nowBanned = new Set(); // الحظر بيتفعّل بعد الدخول
  const perUser = await start({ isBanned: async (uid) => { asked.push(uid); return nowBanned.has(uid); }, banCheckMs: 0 });
  const y1 = await login(perUser.url, U1), y2 = await login(perUser.url, U2);
  nowBanned.add(U1);
  asked.length = 0;
  assert.equal(await perUser.hub.checkBans(), 1);
  assert.deepEqual(asked.sort(), [U1, U2]);
  assert.equal((await y1.closed).code, 4423);
  assert.equal(y2.ws.readyState, 1);
});

test("ban: المؤقّت الدوري بيقفل المحظور من غير ما حد ينادي checkBans", async () => {
  const banned = new Set();
  const { url } = await start({ isBanned: async (uid) => banned.has(uid), banCheckMs: 40 });
  const c = await login(url, U1);
  await sleep(120);
  assert.equal(c.ws.readyState, 1); // لسه مش محظور
  banned.add(U1);
  assert.deepEqual(await c.closed, { code: 4423, reason: "banned" });
});

test("ban: banCheckMs=0 يعني مفيش مؤقّت (المحظور بيفضل لحد checkBans أو التجديد)", async () => {
  const banned = new Set();
  const { hub, url } = await start({ isBanned: async (uid) => banned.has(uid), banCheckMs: 0 });
  const c = await login(url, U1);
  banned.add(U1);
  await sleep(150);
  assert.equal(c.ws.readyState, 1);
  await hub.checkBans();
  assert.equal((await c.closed).code, 4423);
});

test("ban: لو الفحص الدوري فشل الاتصالات بتفضل (والخطأ بيتسجّل)، والدورة الجاية بتقفل", async () => {
  let down = true;
  const errors = [];
  const banned = new Set([U1]);
  const { hub, url } = await start({
    isBanned: async () => false, // وقت المصادقة مش محظور
    bannedAmong: async () => { if (down) throw new AppError(503, "UPSTREAM_UNAVAILABLE", "x"); return banned; },
    logger: { error: (...a) => errors.push(a.join(" ")) },
    banCheckMs: 0,
  });
  const c = await login(url, U1);
  assert.equal(await hub.checkBans(), 0); // مبيرميش
  assert.equal(c.ws.readyState, 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /ban sweep failed/);
  assert.match(errors[0], /UPSTREAM_UNAVAILABLE/);

  down = false;
  assert.equal(await hub.checkBans(), 1);
  assert.equal((await c.closed).code, 4423);
});

test("ban: لو فحص الحظر وقت المصادقة فشل (503) → 1013 auth_unavailable (بيقفل مش بيفتح)", async () => {
  const { hub, url } = await start({ isBanned: async () => { throw new AppError(503, "UPSTREAM_UNAVAILABLE", "x"); } });
  const c = connect(url); await c.opened;
  c.send({ type: "auth", token: "uid:" + U1 });
  assert.deepEqual(await c.closed, { code: 1013, reason: "auth_unavailable" });
  await sleep(30);
  assert.deepEqual(hub.stats(), { connections: 0, users: 0 });
});

test("ban: تجديد التوكن على اتصال مفتوح لمستخدم اتحظر = 4423", async () => {
  const banned = new Set();
  const { url } = await start({ isBanned: async (uid) => banned.has(uid), banCheckMs: 0 });
  const c = await login(url, U1);
  banned.add(U1);
  c.send({ type: "auth", token: "uid:" + U1 });
  assert.deepEqual(await c.closed, { code: 4423, reason: "banned" });
});

test("ban: بعد رفع الحظر المستخدم يقدر يتصل تاني", async () => {
  const banned = new Set([U1]);
  const { url } = await start({ isBanned: async (uid) => banned.has(uid), banCheckMs: 0 });
  const first = connect(url); await first.opened; first.send({ type: "auth", token: "uid:" + U1 });
  assert.equal((await first.closed).code, 4423);
  banned.delete(U1);
  const again = await login(url, U1);
  assert.equal(again.ws.readyState, 1);
});

test("ban: من غير isBanned/bannedAmong الـ hub مبيفحصش حظر (التوافق مع الشكل القديم)", async () => {
  const { hub, url } = await start({ banCheckMs: 10 });
  const c = await login(url, U3);
  assert.equal(await hub.checkBans(), 0);
  await sleep(60);
  assert.equal(c.ws.readyState, 1);
});

test("ban: نداءين checkBans متزامنين = دورة واحدة", async () => {
  let n = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  const { hub, url } = await start({ bannedAmong: async () => { n++; await gate; return new Set(); }, banCheckMs: 0 });
  await login(url, U1);
  const p1 = hub.checkBans(), p2 = hub.checkBans();
  release();
  await Promise.all([p1, p2]);
  assert.equal(n, 1);
  await hub.checkBans();
  assert.equal(n, 2); // بعد ما خلصت، دورة جديدة تتفتح عادي
});

// ---------- adminAccess.bannedAmong ----------
const SB = "https://proj.supabase.co";
function fakeSupabase(rows, { status = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (u, init) => {
    calls.push({ url: String(u), init });
    if (status !== 200) return new Response("{}", { status });
    const ids = (/user_id=in\.\(([^)]*)\)/.exec(String(u))?.[1] ?? "").toLowerCase().split(","); // Postgres بيقارن uuid من غير حساسية لحالة الحروف
    return new Response(JSON.stringify(rows.filter((r) => ids.includes(r.user_id.toLowerCase())).map(({ user_id, until }) => ({ user_id, until }))), { status: 200 });
  };
  return { calls, fetchImpl, rows };
}
const access = (f, extra = {}) => createAdminAccess({ supabaseUrl: SB, serviceRoleKey: "sb_secret_x", fetchImpl: f.fetchImpl, cacheTtlMs: 0, ...extra });
const future = () => new Date(Date.now() + 3600_000).toISOString();
const past = () => new Date(Date.now() - 3600_000).toISOString();

test("bannedAmong: دايم + مؤقت ساري = محظور، منتهي أو مفيش صف = لأ، بطلب واحد", async () => {
  const f = fakeSupabase([{ user_id: U1, until: null }, { user_id: U2, until: future() }, { user_id: U3, until: past() }]);
  const out = await access(f).bannedAmong([U1, U2, U3, uuid(4)]);
  assert.deepEqual([...out].sort(), [U1, U2]);
  assert.equal(f.calls.length, 1);
  assert.ok(f.calls[0].url.startsWith(SB + "/rest/v1/kitabi_bans?select=user_id,until&user_id=in.("));
  assert.equal(f.calls[0].init.headers.apikey, "sb_secret_x");
  assert.equal(f.calls[0].init.headers.Authorization, undefined); // sb_secret_ مش JWT
});

test("bannedAmong: بيقسّم لدفعات 100، وبيشيل التكرار", async () => {
  const f = fakeSupabase([{ user_id: uuid(250), until: null }]);
  const ids = Array.from({ length: 250 }, (_, i) => uuid(i + 1));
  const out = await access(f).bannedAmong([...ids, ...ids.slice(0, 10)]);
  assert.equal(f.calls.length, 3);
  assert.deepEqual([...out], [uuid(250)]);
  assert.deepEqual([...(await access(fakeSupabase([])).bannedAmong([]))], []);
});

test("bannedAmong: بيتجاهل الكاش في القراءة وبيحدّثه (isBanned بعدها من غير طلب)", async () => {
  const f = fakeSupabase([]);
  const a = access(f, { cacheTtlMs: 60_000 });
  assert.equal(await a.isBanned(U1), false); // اتخزّن false
  assert.equal(f.calls.length, 1);
  f.rows.push({ user_id: U1, until: null });
  assert.equal(await a.isBanned(U1), false); // لسه من الكاش (متوقّع)
  assert.equal(f.calls.length, 1);
  assert.deepEqual([...(await a.bannedAmong([U1]))], [U1]); // الدفعة شافت الحظر فورًا
  assert.equal(f.calls.length, 2);
  assert.equal(await a.isBanned(U1), true); // والكاش اتحدّث
  assert.equal(f.calls.length, 2);
});

test("bannedAmong: خطأ Supabase = AppError 503 UPSTREAM_UNAVAILABLE ومبيتخزّنش", async () => {
  const f = fakeSupabase([], { status: 500 });
  const a = access(f, { cacheTtlMs: 60_000 });
  await assert.rejects(a.bannedAmong([U1]), (e) => e.status === 503 && e.code === "UPSTREAM_UNAVAILABLE");
  f.calls.length = 0;
  await assert.rejects(a.isBanned(U1)); // لو اتخزّن كان رجّع false من غير طلب
  assert.equal(f.calls.length, 1);
});

test("bannedAmong: uid مش UUID بيترفض قبل أي طلب، وحروف كبيرة بتتطابق وبترجع زي ما اتبعتت", async () => {
  const f = fakeSupabase([{ user_id: U1, until: null }]);
  const a = access(f);
  await assert.rejects(a.bannedAmong([U1, "x),user_id.neq.(1"]), TypeError);
  assert.equal(f.calls.length, 0);
  const mixed = "0000000A-0000-4000-8000-000000000001";
  const f2 = fakeSupabase([{ user_id: mixed.toLowerCase(), until: null }]);
  const out = await access(f2).bannedAmong([mixed]);
  assert.deepEqual([...out], [mixed]);
});
