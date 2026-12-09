/* كتابي: توصيل قفل الحظر في createApp بالكامل (JWT حقيقي + PostgREST وهمي): app.js → adminAccess → hub.
   منطق الـ hub نفسه متغطّي في test/ws-ban.test.js. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setup, closeAll, recordingLogger, U1, U2, U3 } from "../testing/harness.js";
import { tokenFor } from "../testing/auth.js";
import { connect, login, sleep } from "../testing/wsutil.js";

after(closeAll);

const authAs = async (h, uid) => {
  const c = connect(h.wsUrl);
  await c.opened;
  c.send({ type: "auth", token: await tokenFor(uid) });
  return c;
};

test("WS+app: محظور من الـ seed (U3) = 4423 banned وقت المصادقة، وغير المحظور بيدخل", async () => {
  const h = await setup();
  assert.deepEqual(await (await authAs(h, U3)).closed, { code: 4423, reason: "banned" });
  const ok = await login(h.wsUrl, U1);
  assert.equal(ok.ready.user_id, U1);
});

test("WS+app: اتحظر وهو متصل (صف جديد في kitabi_bans) → checkBans يقفل كل اتصالاته والباقي يفضلوا", async () => {
  const h = await setup();
  const a1 = await login(h.wsUrl, U1), a2 = await login(h.wsUrl, U1), b = await login(h.wsUrl, U2);
  assert.equal(await h.hub.checkBans(), 0);
  h.tables.kitabi_bans.push({ user_id: U1, until: null });
  assert.equal(await h.hub.checkBans(), 1);
  assert.deepEqual(await a1.closed, { code: 4423, reason: "banned" });
  assert.deepEqual(await a2.closed, { code: 4423, reason: "banned" });
  assert.equal(b.ws.readyState, 1);
});

test("WS+app: الفحص الدوري مش محكوم بكاش الأدمن (ADMIN_CACHE_TTL_MS=60s) والكاش بيتحدّث بعده", async () => {
  const h = await setup(undefined, { cfgOver: { adminCacheTtlMs: 60_000 } });
  const c = await login(h.wsUrl, U1); // isBanned=false اتخزّن في الكاش وقت الدخول
  h.tables.kitabi_bans.push({ user_id: U1, until: null });
  await h.hub.checkBans();
  assert.equal((await c.closed).code, 4423);
  // الكاش اتحدّث بالحظر: إعادة الاتصال بتتقفل فورًا مش بعد 60 ثانية
  assert.deepEqual(await (await authAs(h, U1)).closed, { code: 4423, reason: "banned" });
});

test("WS+app: المؤقّت الدوري (banCheckMs) بيقفل من غير نداء يدوي", async () => {
  const h = await setup(undefined, { ws: { banCheckMs: 60 } });
  const c = await login(h.wsUrl, U1);
  h.tables.kitabi_bans.push({ user_id: U1, until: null });
  assert.deepEqual(await c.closed, { code: 4423, reason: "banned" });
});

test("WS+app: حظر مؤقّت: بيقفل وهو ساري، وبعد ما ينتهي الدخول بيرجع", async () => {
  const h = await setup();
  h.tables.kitabi_bans.push({ user_id: U2, until: new Date(Date.now() + 400).toISOString() });
  assert.equal((await (await authAs(h, U2)).closed).code, 4423);
  await sleep(500);
  assert.equal((await login(h.wsUrl, U2)).ready.user_id, U2);
});

test("WS+app: رفع الحظر (مسح الصف) بيسمح بالدخول تاني", async () => {
  const h = await setup();
  assert.equal((await (await authAs(h, U3)).closed).code, 4423);
  h.tables.kitabi_bans = h.tables.kitabi_bans.filter((r) => r.user_id !== U3);
  assert.equal((await login(h.wsUrl, U3)).ready.user_id, U3);
});

test("WS+app: لو جدول الحظر وقع وقت المصادقة = 1013 auth_unavailable (بيقفل مش بيفتح)، من غير تسريب تفاصيل", async () => {
  const h = await setup(undefined, { failTable: "kitabi_bans" });
  const c = await authAs(h, U1);
  assert.deepEqual(await c.closed, { code: 1013, reason: "auth_unavailable" });
  assert.equal(JSON.stringify(c.messages).includes("secret db detail"), false);
});

test("WS+app: لو جدول الحظر وقع أثناء الفحص الدوري: الاتصال يفضل والخطأ يتسجّل", async () => {
  const logger = recordingLogger();
  const h = await setup(undefined, { logger });
  const c = await login(h.wsUrl, U1);
  const saved = h.tables.kitabi_bans;
  // نكسّر الـ fetch للـ hub بس: نخلّي bannedAmong يرمي عن طريق تبديل الجدول بقيمة تكسر الفلتر
  h.tables.kitabi_bans = { filter() { throw new Error("db down"); } };
  assert.equal(await h.hub.checkBans(), 0);
  assert.equal(c.ws.readyState, 1);
  assert.ok(logger.errors.some((e) => e.includes("ban sweep failed")), JSON.stringify(logger.errors));
  h.tables.kitabi_bans = saved;
});
