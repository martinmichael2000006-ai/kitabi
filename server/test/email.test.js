import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setup, closeAll, orderBody, seed, recordingLogger, U1, U2 } from "../testing/harness.js";
import { createFakeResend, JOBS_CFG } from "../testing/fakeResend.js";

after(closeAll);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("POST /orders: بيبعت إيميل تأكيد عربي RTL بعد الرد، وبمفتاح idempotency", async () => {
  const resend = createFakeResend();
  const t = seed();
  t.kitabi_listings.find((l) => l.id === 1).title = '<img src=x onerror="alert(1)"> كتاب & ';
  const { api, app } = await setup(t, { resend });
  const r = await api("POST", "/orders", { as: U1, body: orderBody({ listing_ids: [1, 2], name: "أحمد <b>علي</b>" }) });
  assert.equal(r.status, 201);
  await app.jobs.idle();
  assert.equal(resend.calls.length, 1);
  const c = resend.calls[0];
  assert.equal(c.url, "https://api.resend.com/emails");
  assert.equal(c.headers.authorization, "Bearer re_testkey123");
  assert.equal(c.headers["idempotency-key"], "order-1-confirmation");
  assert.deepEqual(c.body.to, ["u@example.com"]);
  assert.equal(c.body.from, "كتابي <noreply@kitabi.test>");
  assert.match(c.body.subject, /تم استلام طلبك رقم #1/);
  assert.match(c.body.html, /dir="rtl"/);
  assert.match(c.body.html, /lang="ar"/);
  assert.match(c.body.html, /340 ج\.م/); // 100 + 200 + 40
  assert.match(c.body.text, /الإجمالي: 340 ج\.م/);
  assert.match(c.body.html, /https:\/\/kitabi\.test/);
  // الإدخال اللي جاي من المستخدم متهرّب (مفيش HTML ينفّذ)
  assert.ok(!c.body.html.includes("<img"), "title escaped");
  assert.ok(!c.body.html.includes("<b>علي"), "name escaped");
  assert.match(c.body.html, /&lt;img src=x/);
});

test("الإيميل مبيأخّرش رد الـ API حتى لو Resend معلّق", async () => {
  const resend = createFakeResend(["hang"]);
  const { api, app } = await setup(seed(), { resend });
  const t0 = Date.now();
  const r = await api("POST", "/orders", { as: U1, body: orderBody() });
  assert.equal(r.status, 201);
  assert.ok(Date.now() - t0 < 1500);
  await sleep(50);
  assert.equal(app.jobs.size().running, 1); // لسه معلّق
  resend.release();
  await app.jobs.idle();
  assert.equal(app.jobs.stats().done, 1);
});

test("retry: 500 ثم 429 ثم نجاح = 3 محاولات بنفس مفتاح idempotency", async () => {
  const resend = createFakeResend([500, 429]);
  const { api, app } = await setup(seed(), { resend });
  assert.equal((await api("POST", "/orders", { as: U1, body: orderBody() })).status, 201);
  await app.jobs.idle();
  assert.equal(resend.calls.length, 3);
  assert.equal(new Set(resend.calls.map((c) => c.headers["idempotency-key"])).size, 1);
  assert.deepEqual(app.jobs.stats(), { done: 1, failed: 0, retried: 2, dropped: 0 });
});

test("فشل شبكة بيتعاد، و3 محاولات فاشلة = فشل نهائي مسجّل والطلب نفسه ناجح", async () => {
  const log = recordingLogger();
  const resend = createFakeResend(["network", 503, 500]);
  const { api, app, tables } = await setup(seed(), { resend, logger: log });
  const r = await api("POST", "/orders", { as: U1, body: orderBody() });
  assert.equal(r.status, 201);
  await app.jobs.idle();
  assert.equal(resend.calls.length, 3);
  assert.equal(app.jobs.stats().failed, 1);
  assert.equal(tables.kitabi_orders.length, 1);
  const logged = log.errors.join("\n");
  assert.match(logged, /فشل نهائيًا بعد 3 محاولة/);
  assert.ok(!logged.includes("u@example.com") && !logged.includes("re_testkey123"), "no email/key in logs");
});

test("أخطاء 4xx الدايمة (422/401) من غير retry، و409 invalid_idempotent = اتبعت قبل كده", async () => {
  for (const step of [422, 401]) {
    const resend = createFakeResend([step]);
    const { api, app } = await setup(seed(), { resend });
    await api("POST", "/orders", { as: U1, body: orderBody() });
    await app.jobs.idle();
    assert.equal(resend.calls.length, 1, String(step));
    assert.equal(app.jobs.stats().failed, 1);
  }
  const resend = createFakeResend([{ status: 409, body: { name: "invalid_idempotent_request" } }]);
  const { api, app } = await setup(seed(), { resend });
  await api("POST", "/orders", { as: U1, body: orderBody() });
  await app.jobs.idle();
  assert.equal(resend.calls.length, 1);
  assert.deepEqual(app.jobs.stats(), { done: 1, failed: 0, retried: 0, dropped: 0 });
});

test("من غير إعداد Resend: الطلب بيشتغل ومفيش إيميل ولا شغل في الطابور", async () => {
  const { api, app } = await setup(seed());
  assert.equal((await api("POST", "/orders", { as: U1, body: orderBody() })).status, 201);
  await app.jobs.idle();
  assert.deepEqual(app.jobs.stats(), { done: 0, failed: 0, retried: 0, dropped: 0 });
  assert.equal(app.emailJobs.orderConfirmation({ to: "a@b.com", order: { id: 1 } }), false);
});

test("طلب كتاب (السعر لسه متحددش) وطلب فاشل: القالب بيعرض 'بعد المراجعة' ومفيش إيميل للطلب المرفوض", async () => {
  const resend = createFakeResend();
  const { api, app } = await setup(seed(), { resend });
  const body = { kind: "request", name: "أحمد علي", phone: "01000000001", whatsapp: "01000000001", gov: "أسوان", address: "شارع النيل 10 أسوان", title: "كتاب ما", author: "مؤلف" };
  assert.equal((await api("POST", "/orders", { as: U1, body })).status, 201);
  assert.equal((await api("POST", "/orders", { as: U1, body: { ...body, gov: "المريخ" } })).status, 400);
  await app.jobs.idle();
  assert.equal(resend.calls.length, 1);
  assert.match(resend.calls[0].body.html, /السعر بعد المراجعة/);
  assert.match(resend.calls[0].body.html, /هيتحدد بعد تأكيد سعر الكتاب/);
  assert.match(resend.calls[0].body.text, /الشحن: 75 ج\.م/);
});

test("الـ queue: حد أقصى للطابور، concurrency، وstop() بيلغي الـ retries", async () => {
  const { createJobQueue } = await import("../src/services/jobQueue.js");
  const q = createJobQueue({ concurrency: 2, maxQueue: 3, baseDelayMs: 1, logger: { error() {} } });
  let active = 0, peak = 0;
  const work = async () => { active++; peak = Math.max(peak, active); await sleep(20); active--; };
  // 2 شغّالين فورًا + 3 مستنيين = الحد، والسادس مرفوض
  const accepted = [1, 2, 3, 4, 5, 6].map((i) => q.enqueue("j" + i, work));
  assert.deepEqual(accepted, [true, true, true, true, true, false]);
  assert.equal(q.stats().dropped, 1);
  await q.idle();
  assert.equal(peak, 2);

  const q2 = createJobQueue({ baseDelayMs: 60_000, logger: { error() {}, warn() {} } });
  let runs = 0;
  q2.enqueue("x", async () => { runs++; throw new Error("boom"); });
  await sleep(20);
  assert.equal(q2.size().retrying, 1);
  assert.equal(await q2.stop(), 1);
  assert.equal(runs, 1);
  assert.equal(q2.enqueue("y", async () => {}), false);
  await q2.idle();
});

test("الـ queue: خطأ retryable=false بيقف فورًا، وخطأ غير متوقع في الـ handler مبيوقعش العملية", async () => {
  const { createJobQueue } = await import("../src/services/jobQueue.js");
  const q = createJobQueue({ baseDelayMs: 1, logger: { error() {} } });
  let n = 0;
  q.enqueue("perm", async () => { n++; throw Object.assign(new Error("no"), { retryable: false }); });
  q.enqueue("sync-throw", () => { throw new Error("sync"); });
  q.enqueue("undefined-throw", () => Promise.reject(undefined));
  await q.idle();
  assert.equal(n, 1);
  assert.equal(q.stats().failed, 3);
});

// ---------- التقرير الأسبوعي ----------
const ago = (days) => new Date(Date.now() - days * 86400_000).toISOString();
const ord = (id, status, kind, gov, total, created_at) => ({ id, status, kind, gov, total, created_at, user_id: U2, name: "س", phone: "0", address: "x", items: [], subtotal: total, ship_fee: 0 });
function reportTables() {
  const t = seed();
  t.kitabi_orders = [
    ord(1, "new", "market", "القاهرة", 300, ago(1)),
    ord(2, "delivered", "market", "القاهرة", 500, ago(2)),
    ord(3, "cancelled", "request", "أسوان", 900, ago(3)),
    ord(4, "shipped", "request", "أسوان", 100, ago(6)),
    ord(5, "delivered", "market", "القاهرة", 7777, ago(8)), // برا الأسبوع
  ];
  return t;
}

test("POST /jobs/weekly-report: محمي بالسر، وبيبعت لكل أدمن إيميل بأرقام الأسبوع بس", async () => {
  const resend = createFakeResend();
  const { url, app } = await setup(reportTables(), { resend });
  const call = (headers = {}, q = "") => fetch(url + "/api/v1/jobs/weekly-report" + q, { method: "POST", headers });
  assert.equal((await call()).status, 401);
  assert.equal((await call({ "x-cron-secret": "wrong" })).status, 401);
  assert.equal(resend.calls.length, 0);
  const ok = await call({ "x-cron-secret": JOBS_CFG.cronSecret });
  assert.equal(ok.status, 202);
  assert.deepEqual((await ok.json()).data, { queued: 2, recipients: 2, orders: 4 });
  await app.jobs.idle();
  assert.equal(resend.calls.length, 2);
  assert.deepEqual(resend.calls.map((c) => c.body.to[0]).sort(), ["admin1@kitabi.test", "admin2@kitabi.test"]);
  const { html, text, subject } = resend.calls[0].body;
  assert.match(subject, /^تقرير كتابي الأسبوعي: \d\d\/\d\d\/\d{4} - \d\d\/\d\d\/\d{4}$/);
  assert.match(text, /طلبات جديدة: 4/);
  assert.match(text, /قيمة الطلبات \(من غير الملغي\): 900 ج\.م/); // 300+500+100
  assert.match(text, /قيمة اللي اتسلّم: 500 ج\.م/);
  assert.match(text, /محتاج تصرّف: 1 طلب جديد، 1 إعلان مستني مراجعة/);
  assert.match(text, /القاهرة: 2/);
  assert.ok(!text.includes("7777"));
  assert.match(html, /dir="rtl"/);
  // مفتاح مختلف لكل مستلم، ومفيش إيميل خام فيه
  const keys = resend.calls.map((c) => c.headers["idempotency-key"]);
  assert.equal(new Set(keys).size, 2);
  assert.ok(keys.every((k) => /^weekly-report-\d{4}-\d\d-\d\d-[0-9a-f]{16}$/.test(k)));
  // نداء تاني في نفس اليوم = نفس المفاتيح (Resend هيمنع التكرار)، و force بيغيّرها
  await call({ "x-cron-secret": JOBS_CFG.cronSecret });
  await call({ "x-cron-secret": JOBS_CFG.cronSecret }, "?force=true");
  await app.jobs.idle();
  assert.equal(resend.calls.length, 6);
  assert.equal(resend.calls[2].headers["idempotency-key"], keys[0]);
  assert.notEqual(resend.calls[4].headers["idempotency-key"], keys[0]);
});

test("/jobs/weekly-report: مقفول (404) من غير CRON_SECRET، و409 من غير إيميلات أو مرسِل", async () => {
  const resend = createFakeResend();
  const a = await setup(reportTables(), { resend, cfgOver: { jobs: { ...JOBS_CFG, cronSecret: null } } });
  assert.equal((await fetch(a.url + "/api/v1/jobs/weekly-report", { method: "POST", headers: { "x-cron-secret": "x".repeat(30) } })).status, 404);
  const b = await setup(reportTables(), { resend, cfgOver: { jobs: { ...JOBS_CFG, reportEmails: [] } } });
  const rb = await fetch(b.url + "/api/v1/jobs/weekly-report", { method: "POST", headers: { "x-cron-secret": JOBS_CFG.cronSecret } });
  assert.equal(rb.status, 409); assert.equal((await rb.json()).error.code, "NO_RECIPIENTS");
  const c = await setup(reportTables());
  const rc = await fetch(c.url + "/api/v1/jobs/weekly-report", { method: "POST", headers: { "x-cron-secret": JOBS_CFG.cronSecret } });
  assert.equal(rc.status, 409); assert.equal((await rc.json()).error.code, "MAIL_DISABLED");
  assert.equal(resend.calls.length, 0);
});

test("التقرير: قاعدة بيانات واقعة = 500 للمتصل (cron يشوف الفشل) ومفيش إيميل", async () => {
  const resend = createFakeResend();
  const { url, app } = await setup(reportTables(), { resend, failTable: "kitabi_orders" });
  const r = await fetch(url + "/api/v1/jobs/weekly-report", { method: "POST", headers: { "x-cron-secret": JOBS_CFG.cronSecret } });
  assert.equal(r.status, 500);
  await app.jobs.idle();
  assert.equal(resend.calls.length, 0);
});

// ---------- المجدول ----------
test("scheduler: بيشتغل مرة واحدة في اليوم/الساعة بتوقيت القاهرة (شتا وصيف)، ويعيد عند الفشل 3 مرات بس", async () => {
  const { createScheduler, localParts } = await import("../src/services/scheduler.js");
  // 2026-12-05 سبت: القاهرة UTC+2 (شتا). 2026-07-04 سبت: UTC+3 (توقيت صيفي)
  assert.deepEqual(localParts(new Date("2026-12-05T07:30:00Z"), "Africa/Cairo"), { weekday: 6, hour: 9, date: "2026-12-05" });
  assert.deepEqual(localParts(new Date("2026-07-04T06:30:00Z"), "Africa/Cairo"), { weekday: 6, hour: 9, date: "2026-07-04" });
  assert.deepEqual(localParts(new Date("2026-12-05T22:30:00Z"), "Africa/Cairo"), { weekday: 0, hour: 0, date: "2026-12-06" });

  let t = new Date("2026-12-05T06:59:00Z"); // 08:59 محلي: بدري
  let runs = 0, fail = 0;
  const logs = [];
  const s = createScheduler({ run: async () => { runs++; if (fail-- > 0) throw new Error("db down"); }, day: 6, hour: 9, tz: "Africa/Cairo", now: () => t, retryMs: 5 * 60_000, logger: { error: (m) => logs.push(m) } });
  await s.tick(); assert.equal(runs, 0);
  t = new Date("2026-12-05T07:00:00Z"); await s.tick(); assert.equal(runs, 1);
  t = new Date("2026-12-05T07:30:00Z"); await s.tick(); assert.equal(runs, 1); // خلص النهارده
  t = new Date("2026-12-05T08:00:00Z"); await s.tick(); assert.equal(runs, 1); // ساعة تانية
  t = new Date("2026-12-12T07:10:00Z"); await s.tick(); assert.equal(runs, 2); // الأسبوع الجاي
  // فشل: بيستنى retryMs وبيحاول max 3
  fail = 99; runs = 0; t = new Date("2026-12-19T07:00:00Z");
  await s.tick(); assert.equal(runs, 1);
  t = new Date("2026-12-19T07:02:00Z"); await s.tick(); assert.equal(runs, 1); // لسه بدري
  t = new Date("2026-12-19T07:06:00Z"); await s.tick(); assert.equal(runs, 2);
  t = new Date("2026-12-19T07:12:00Z"); await s.tick(); assert.equal(runs, 3);
  t = new Date("2026-12-19T07:18:00Z"); await s.tick(); assert.equal(runs, 3); // خلصت المحاولات
  assert.equal(logs.length, 3);
});

// ---------- الإعدادات والقوالب ----------
test("loadConfig: إعدادات الإيميل والتقرير", async () => {
  const { loadConfig, ConfigError } = await import("../src/config.js");
  const base = { RESEND_API_KEY: "re_abcdefgh", MAIL_FROM: "كتابي <noreply@kitabi.app>", ADMIN_REPORT_EMAILS: "A@x.com, a@x.com ,b@x.com", SITE_URL: "https://kitabi.pages.dev" };
  const c = loadConfig(base);
  assert.equal(c.mail.from, "كتابي <noreply@kitabi.app>");
  assert.deepEqual(c.jobs.reportEmails, ["a@x.com", "b@x.com"]);
  assert.equal(c.jobs.reportDay, 6); assert.equal(c.jobs.reportHour, 9); assert.equal(c.jobs.scheduleEnabled, true);
  assert.equal(loadConfig({}).mail, null);
  assert.equal(loadConfig({ ...base, REPORT_SCHEDULE_ENABLED: "false" }).jobs.scheduleEnabled, false);
  const bad = [
    { RESEND_API_KEY: "re_abcdefgh" }, { MAIL_FROM: "a@b.com" }, { ...base, MAIL_FROM: "x\r\nBcc: e@e.com" }, { ...base, MAIL_FROM: "not-an-email" },
    { ...base, ADMIN_REPORT_EMAILS: "ok@x.com,bad" }, { ...base, REPORT_DAY: "7" }, { ...base, REPORT_HOUR: "24" }, { ...base, REPORT_TZ: "Mars/Base" },
    { ...base, CRON_SECRET: "short" }, { ...base, SITE_URL: "https://x.com/path" }, { ...base, MAIL_REPLY_TO: "nope" },
    { ...base, ADMIN_REPORT_EMAILS: Array.from({ length: 11 }, (_, i) => `a${i}@x.com`).join(",") },
  ];
  for (const env of bad) assert.throws(() => loadConfig(env), ConfigError, JSON.stringify(env));
});

test("mailer: هيدر subject متنضّف، reply_to، مستلم غلط من غير طلب شبكة", async () => {
  const { createMailer } = await import("../src/services/mailer.js");
  const r = createFakeResend();
  const m = createMailer({ apiKey: "re_k12345678", from: "a@b.com", replyTo: "r@b.com" }, { fetchImpl: r.fetchImpl });
  await m.send({ to: "x@y.com", subject: "سطر\r\nBcc: evil@e.com", html: "<p>h</p>", text: "t" });
  assert.equal(r.calls[0].body.subject, "سطر Bcc: evil@e.com");
  assert.equal(r.calls[0].body.reply_to, "r@b.com");
  for (const to of ["x@y.com\r\nBcc:e@e.com", "a b@c.com", "", null, ["ok@x.com", "bad"]]) {
    await assert.rejects(m.send({ to, subject: "s", html: "h", text: "t" }), (e) => e.code === "BAD_RECIPIENT" && e.retryable === false);
  }
  assert.equal(r.calls.length, 1);
});
