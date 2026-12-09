/* كتابي: اختبارات حدود الـ rate limiter اللي في الذاكرة (الموثّقة في تعليق src/middleware/rateLimit.js).
   كل اختبار بيثبّت جملة من التعليق: لو السلوك اتغيّر (مثلًا اتحط store مشترك) الاختبار يفشل وينبّه إن التعليق لازم يتحدّث. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { createApp } from "../src/app.js";

const silent = { error() {} };
const servers = [];
const apps = [];
after(async () => {
  for (const a of apps) await a.hub.close();
  for (const s of servers) s.close();
});

async function listen(rateLimit) {
  const cfg = { isDevelopment: false, corsOrigins: [], supabaseUrl: "https://proj.supabase.co", supabaseServiceRoleKey: "sb_secret_x", rateLimit };
  const app = createApp(cfg, { logger: silent });
  const server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  app.hub.attach(server);
  servers.push(server); apps.push(app);
  return `http://127.0.0.1:${server.address().port}`;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hit = async (url, path = "/api/v1/x") => (await fetch(url + path)).status;

test("حد (1) per-process: نسختين من التطبيق = عدّادين مستقلين (الحد الفعلي × عدد النسخ)", async () => {
  const limits = { windowMs: 60_000, max: 3, writeMax: 100 };
  const a = await listen(limits), b = await listen(limits);
  for (let i = 0; i < 3; i++) assert.equal(await hit(a), 404);
  assert.equal(await hit(a), 429); // النسخة A خلصت حدها
  for (let i = 0; i < 3; i++) assert.equal(await hit(b), 404); // نفس الـ IP ولسه B بتعدّي
  assert.equal(await hit(b), 429);
});

test("حد (3) نافذة ثابتة: العدّاد بيتصفّر كله بعد windowMs (فممكن 2× الحد حوالين التصفير)", async () => {
  const url = await listen({ windowMs: 500, max: 2, writeMax: 100 });
  assert.equal(await hit(url), 404);
  assert.equal(await hit(url), 404);
  assert.equal(await hit(url), 429);
  await sleep(800);
  assert.equal(await hit(url), 404); // نافذة جديدة والحد كله رجع
  assert.equal(await hit(url), 404);
  assert.equal(await hit(url), 429);
});

test("حد (5) العام بيتحسب قبل requireAuth: طلب 401 بيستهلك من الحد", async () => {
  const url = await listen({ windowMs: 60_000, max: 2, writeMax: 100 });
  assert.equal(await hit(url, "/api/v1/orders"), 401);
  assert.equal(await hit(url, "/api/v1/orders"), 401);
  assert.equal(await hit(url, "/api/v1/orders"), 429); // الطلب التالت اترفض بالحد مش بالتوكن
});

test("حد (6) /api/health مش محسوب، و/ws مش محدود بالـ rate limiter (محاولات اتصال كتير من نفس IP بتعدّي)", async () => {
  const url = await listen({ windowMs: 60_000, max: 1, writeMax: 1 });
  for (let i = 0; i < 5; i++) assert.equal(await hit(url, "/api/health"), 200);
  const wsUrl = url.replace(/^http/, "ws") + "/ws";
  const socks = await Promise.all(Array.from({ length: 6 }, () => new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    ws.on("open", () => resolve(ws));
    ws.on("unexpected-response", (req, res) => { resolve(res.statusCode); });
    ws.on("error", () => resolve("error"));
  })));
  for (const s of socks) { assert.ok(typeof s === "object", "الاتصال اترفض: " + s); s.terminate(); }
  assert.equal(await hit(url), 404); // وحد الـ HTTP لسه شغّال (أول طلب عدّى)
  assert.equal(await hit(url), 429);
});
