import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { generateKeyPair, exportJWK, SignJWT, createLocalJWKSet } from "jose";
import { createApp } from "../src/app.js";
import { createRequireAuth } from "../src/middleware/requireAuth.js";
import { createRequireRole } from "../src/middleware/requireRole.js";
import { createRequireNotBanned } from "../src/middleware/requireNotBanned.js";
import { createAdminAccess, hasPerm } from "../src/services/adminAccess.js";
import { notFoundHandler, createErrorHandler } from "../src/middleware/errorHandler.js";

const SB = "https://proj.supabase.co";
const ISS = SB + "/auth/v1";
const UID = "11111111-2222-3333-4444-555555555555";
const silent = { error() {} };

const { publicKey, privateKey } = await generateKeyPair("ES256");
const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "ES256", use: "sig" };
const getKey = createLocalJWKSet({ keys: [jwk] });
const other = await generateKeyPair("ES256"); // مفتاح مش في الـ JWKS

function sign(claims = {}, { key = privateKey, kid = "k1", exp = "5m", iss = ISS, aud = "authenticated" } = {}) {
  const jwt = new SignJWT({ role: "authenticated", email: "a@b.com", ...claims })
    .setProtectedHeader({ alg: "ES256", kid })
    .setSubject(UID).setIssuer(iss).setAudience(aud).setIssuedAt().setExpirationTime(exp);
  return jwt.sign(key);
}

// جدول وهمي بدل Supabase REST
function fakeFetch({ admins = {}, bans = {}, fail = false } = {}) {
  const f = async (url, init) => {
    f.calls.push({ url: String(url), init });
    if (fail) throw new Error("network");
    const u = new URL(url);
    const uid = u.searchParams.get("user_id").replace("eq.", "");
    const table = u.pathname.split("/").pop();
    const row = table === "kitabi_admins" ? admins[uid] : bans[uid];
    return new Response(JSON.stringify(row ? [row] : []), { status: 200 });
  };
  f.calls = [];
  return f;
}

function build(fetchImpl, cacheTtlMs = 0) {
  const access = createAdminAccess({ supabaseUrl: SB, serviceRoleKey: "sb_secret_x", cacheTtlMs, fetchImpl });
  const requireAuth = createRequireAuth({ supabaseUrl: SB, getKey });
  const requireRole = createRequireRole(access);
  const requireNotBanned = createRequireNotBanned(access);
  const app = express();
  app.get("/me", requireAuth, (req, res) => res.json({ id: req.user.id, email: req.user.email }));
  app.get("/orders", requireAuth, requireRole("orders"), (req, res) => res.json({ admin: req.admin }));
  app.get("/owner", requireAuth, requireRole("owner"), (req, res) => res.json({ ok: true }));
  app.post("/write", requireAuth, requireNotBanned, (req, res) => res.json({ ok: true }));
  app.use(notFoundHandler);
  app.use(createErrorHandler({ isDevelopment: false, logger: silent }));
  return app;
}

let servers = [];
function listen(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, () => { servers.push(s); resolve(`http://127.0.0.1:${s.address().port}`); });
  });
}
after(() => servers.forEach((s) => s.close()));
const bearer = async (claims, opts) => ({ authorization: "Bearer " + (await sign(claims, opts)) });
async function get(url, headers) { const r = await fetch(url, { headers }); return [r.status, await r.json(), r]; }

test("requireAuth: توكن سليم يعدّي ويملا req.user", async () => {
  const url = await listen(build(fakeFetch()));
  const [s, j] = await get(url + "/me", await bearer());
  assert.equal(s, 200);
  assert.deepEqual(j, { id: UID, email: "a@b.com" });
});

test("requireAuth: بدون توكن / شكل غلط -> 401 MISSING_TOKEN", async () => {
  const url = await listen(build(fakeFetch()));
  for (const h of [{}, { authorization: "Basic abc" }, { authorization: "Bearer" }]) {
    const [s, j] = await get(url + "/me", h);
    assert.equal(s, 401);
    assert.equal(j.error.code, "MISSING_TOKEN");
  }
});

test("requireAuth: منتهي -> TOKEN_EXPIRED، والباقي INVALID_TOKEN", async () => {
  const url = await listen(build(fakeFetch()));
  const past = Math.floor(Date.now() / 1000) - 3600;
  const cases = [
    [await bearer({}, { exp: past }), "TOKEN_EXPIRED"],
    [await bearer({}, { iss: "https://evil.example/auth/v1" }), "INVALID_TOKEN"],
    [await bearer({}, { aud: "anon" }), "INVALID_TOKEN"],
    [await bearer({}, { key: other.privateKey }), "INVALID_TOKEN"], // توقيع غلط بنفس الـ kid
    [await bearer({}, { kid: "nope" }), "INVALID_TOKEN"],
    [await bearer({ role: "anon" }), "INVALID_TOKEN"],
    [{ authorization: "Bearer not.a.jwt" }, "INVALID_TOKEN"],
  ];
  for (const [h, code] of cases) {
    const [s, j] = await get(url + "/me", h);
    assert.equal(s, 401, code);
    assert.equal(j.error.code, code);
  }
});

test("requireAuth: HS256 مرفوض حتى لو متوقّع بسر", async () => {
  const url = await listen(build(fakeFetch()));
  const t = await new SignJWT({ role: "authenticated" }).setProtectedHeader({ alg: "HS256", kid: "k1" })
    .setSubject(UID).setIssuer(ISS).setAudience("authenticated").setExpirationTime("5m").sign(new TextEncoder().encode("secret-secret-secret-secret-1234"));
  const [s, j] = await get(url + "/me", { authorization: "Bearer " + t });
  assert.equal(s, 401);
  assert.equal(j.error.code, "INVALID_TOKEN");
});

test("requireAuth: غير مضبوط -> 500، JWKS مش متاح -> 503", async () => {
  const mk = (opts) => { const a = express(); a.get("/", createRequireAuth(opts), (q, r) => r.json({})); a.use(createErrorHandler({ logger: silent })); return a; };
  const u1 = await listen(mk({}));
  assert.equal((await get(u1 + "/", { authorization: "Bearer x.y.z" }))[0], 500);
  const dead = { supabaseUrl: "http://127.0.0.1:1", jwksTimeoutMs: 500 };
  const u2 = await listen(mk(dead));
  const [s, j] = await get(u2 + "/", await bearer());
  assert.equal(s, 503);
  assert.equal(j.error.code, "AUTH_UNAVAILABLE");
});

test("requireRole: owner / perms / مش أدمن / owner-only", async () => {
  const f = fakeFetch({ admins: {
    [UID]: { role: "moderator", perms: ["community", "reviews"] },
  } });
  const url = await listen(build(f));
  const h = await bearer();
  let [s, j] = await get(url + "/orders", h);
  assert.equal(s, 403); assert.equal(j.error.code, "FORBIDDEN"); // moderator مالوش orders
  [s] = await get(url + "/owner", h);
  assert.equal(s, 403);

  const fo = fakeFetch({ admins: { [UID]: { role: "owner", perms: [] } } });
  const uo = await listen(build(fo));
  [s, j] = await get(uo + "/orders", h);
  assert.equal(s, 200); assert.equal(j.admin.role, "owner");
  [s] = await get(uo + "/owner", h);
  assert.equal(s, 200);

  const fa = fakeFetch({ admins: { [UID]: { role: "orders", perms: ["orders", "listings"] } } });
  const ua = await listen(build(fa));
  [s] = await get(ua + "/orders", h);
  assert.equal(s, 200);

  const fn = fakeFetch(); // مش في kitabi_admins
  const un = await listen(build(fn));
  [s] = await get(un + "/orders", h);
  assert.equal(s, 403);
});

test("requireRole: الطلب لـ Supabase صح، ومفتاح sb_secret_ مش بيتبعت في Authorization", async () => {
  const f = fakeFetch({ admins: { [UID]: { role: "owner", perms: [] } } });
  const url = await listen(build(f));
  await get(url + "/orders", await bearer());
  const c = f.calls[0];
  assert.ok(c.url.startsWith(SB + "/rest/v1/kitabi_admins?select=role,perms&user_id=eq." + UID));
  assert.equal(c.init.headers.apikey, "sb_secret_x");
  assert.equal(c.init.headers.Authorization, undefined);
});

test("requireRole: Supabase واقع -> 503 (بيقفل)، والكاش بيقلّل الطلبات", async () => {
  const url = await listen(build(fakeFetch({ fail: true })));
  const [s, j] = await get(url + "/orders", await bearer());
  assert.equal(s, 503);
  assert.equal(j.error.code, "UPSTREAM_UNAVAILABLE");

  const f = fakeFetch({ admins: { [UID]: { role: "owner", perms: [] } } });
  const u2 = await listen(build(f, 60_000));
  const h = await bearer();
  await get(u2 + "/orders", h); await get(u2 + "/orders", h);
  assert.equal(f.calls.length, 1);
});

test("requireRole: arguments غلط بترمي، وhasPerm بنفس منطق kitabi_perm", () => {
  const rr = createRequireRole({});
  assert.throws(() => rr(), TypeError);
  assert.throws(() => rr(""), TypeError);
  assert.equal(hasPerm(null, ["x"]), false);
  assert.equal(hasPerm({ role: "owner", perms: [] }, ["x"]), true);
  assert.equal(hasPerm({ role: "admin", perms: ["a"] }, ["x", "a"]), true);
  assert.equal(hasPerm({ role: "admin", perms: ["a"] }, ["owner"]), false);
});

test("requireNotBanned: محظور مؤقت/دائم -> 403 BANNED، انتهى الحظر -> يعدّي", async () => {
  const h = await bearer();
  const future = new Date(Date.now() + 3600_000).toISOString();
  const past = new Date(Date.now() - 3600_000).toISOString();
  for (const [row, status] of [[{ until: null }, 403], [{ until: future }, 403], [{ until: past }, 200], [undefined, 200]]) {
    const url = await listen(build(fakeFetch({ bans: { [UID]: row } })));
    const r = await fetch(url + "/write", { method: "POST", headers: h });
    assert.equal(r.status, status);
    if (status === 403) assert.equal((await r.json()).error.code, "BANNED");
  }
});

test("adminAccess: uid مش UUID بيترفض قبل أي استعلام", async () => {
  const f = fakeFetch();
  const a = createAdminAccess({ supabaseUrl: SB, serviceRoleKey: "k", fetchImpl: f });
  assert.throws(() => a.getAdmin("1&select=*"), TypeError);
  assert.equal(f.calls.length, 0);
});

// ---- createApp: rate limit + CORS + helmet ----
const base = { isDevelopment: false, corsOrigins: ["https://x.pages.dev"] };
let rl, ap;
before(async () => {
  rl = await listen(createApp({ ...base, rateLimit: { windowMs: 60_000, max: 3, writeMax: 100 } }, { logger: silent }));
  ap = await listen(createApp({ ...base, rateLimit: { windowMs: 60_000, max: 100, writeMax: 2 } }, { logger: silent }));
});

test("rate limit عام: بعد الحد 429 RATE_LIMITED + Retry-After، والـ health مش محسوب", async () => {
  for (let i = 0; i < 3; i++) assert.equal((await fetch(rl + "/api/v1/x")).status, 404);
  const r = await fetch(rl + "/api/v1/x");
  const j = await r.json();
  assert.equal(r.status, 429);
  assert.equal(j.error.code, "RATE_LIMITED");
  assert.ok(r.headers.get("retry-after"));
  assert.equal((await fetch(rl + "/api/health")).status, 200);
});

test("rate limit الكتابة: أشد على POST، والـ GET مش بيتحسب عليه", async () => {
  for (let i = 0; i < 5; i++) assert.equal((await fetch(ap + "/api/v1/x")).status, 404);
  const post = () => fetch(ap + "/api/v1/x", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal((await post()).status, 404);
  assert.equal((await post()).status, 404);
  const r = await post();
  assert.equal(r.status, 429);
  assert.equal((await r.json()).error.code, "RATE_LIMITED");
});

test("CORS: الأصل المسموح بس، والـ preflight بيسمح بـ Authorization", async () => {
  const ok = await fetch(ap + "/api/health", { headers: { origin: "https://x.pages.dev" } });
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://x.pages.dev");
  const bad = await fetch(ap + "/api/health", { headers: { origin: "https://evil.example" } });
  assert.equal(bad.headers.get("access-control-allow-origin"), null);
  const pre = await fetch(ap + "/api/v1/x", { method: "OPTIONS", headers: {
    origin: "https://x.pages.dev", "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type" } });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("access-control-allow-headers"), /Authorization/i);
});

test("helmet: CSP مقفولة وبدون x-powered-by", async () => {
  const r = await fetch(ap + "/api/health");
  assert.match(r.headers.get("content-security-policy"), /default-src 'none'/);
  assert.equal(r.headers.get("x-powered-by"), null);
  assert.ok(r.headers.get("strict-transport-security"));
});
