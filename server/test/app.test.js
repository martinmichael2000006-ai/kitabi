import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { loadConfig, ConfigError } from "../src/config.js";
import { createErrorHandler } from "../src/middleware/errorHandler.js";

const silent = { error() {} };

function start(cfg) {
  return new Promise((resolve) => {
    const s = createApp(cfg, { logger: silent }).listen(0, () => resolve({ s, url: `http://127.0.0.1:${s.address().port}` }));
  });
}
const dev = { isDevelopment: true, corsOrigins: [] };
const prod = { isDevelopment: false, corsOrigins: ["https://x.pages.dev"] };
let d, p;
before(async () => { d = await start(dev); p = await start(prod); });
after(() => { d.s.close(); p.s.close(); });

test("GET /api/health -> 200", async () => {
  const r = await fetch(d.url + "/api/health");
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.status, "ok");
  assert.ok(!Number.isNaN(Date.parse(j.timestamp)));
});

test("unknown route -> 404 JSON {error:{code,message}}", async () => {
  for (const path of ["/nope", "/api/v1/anything"]) {
    const r = await fetch(p.url + path);
    const j = await r.json();
    assert.equal(r.status, 404);
    assert.equal(j.error.code, "ROUTE_NOT_FOUND");
    assert.equal(typeof j.error.message, "string");
  }
});

test("bad JSON -> 400, no stack in production", async () => {
  const r = await fetch(p.url + "/api/v1/x", { method: "POST", headers: { "content-type": "application/json" }, body: "{bad" });
  const j = await r.json();
  assert.equal(r.status, 400);
  assert.equal(j.error.code, "INVALID_JSON");
  assert.equal("stack" in j.error, false);
});

test("500: dev includes stack, prod hides it and the message", () => {
  for (const [isDevelopment, expectStack] of [[true, true], [false, false]]) {
    let out;
    const res = { headersSent: false, status(c) { out = { c }; return this; }, json(b) { out.b = b; } };
    createErrorHandler({ isDevelopment, logger: silent })(new Error("secret db password"), { method: "GET", path: "/" }, res, () => {});
    assert.equal(out.c, 500);
    assert.equal(out.b.error.message, "Internal server error");
    assert.equal("stack" in out.b.error, expectStack);
  }
});

test("loadConfig: defaults, CORS parsing, and bad values", () => {
  const c = loadConfig({ CORS_ORIGINS: "https://a.pages.dev/, https://b.com" });
  assert.equal(c.port, 3000);
  assert.equal(c.isDevelopment, true);
  assert.deepEqual([...c.corsOrigins], ["https://a.pages.dev", "https://b.com"]);
  assert.throws(() => loadConfig({ NODE_ENV: "x", PORT: "abc", CORS_ORIGINS: "*" }), ConfigError);
});

test("loadConfig: إعدادات Supabase والـ rate limit", () => {
  const c = loadConfig({ SUPABASE_URL: "https://x.supabase.co/", SUPABASE_SERVICE_ROLE_KEY: " k ", RATE_LIMIT_MAX: "10" });
  assert.equal(c.supabaseUrl, "https://x.supabase.co");
  assert.equal(c.supabaseServiceRoleKey, "k");
  assert.equal(c.rateLimit.max, 10);
  assert.equal(c.rateLimit.writeMax, 60);
  assert.equal(loadConfig({}).supabaseServiceRoleKey, null);
  assert.throws(() => loadConfig({ SUPABASE_URL: "https://x.supabase.co/rest", RATE_LIMIT_MAX: "0" }), ConfigError);
});

test("loadConfig: Cloudinary (التلاتة مع بعض أو ولا واحد) والافتراضيات", () => {
  assert.equal(loadConfig({}).cloudinary, null);
  assert.equal(loadConfig({}).rateLimit.uploadMax, 20);
  const c = loadConfig({ CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "123456", CLOUDINARY_API_SECRET: "s3cret" });
  assert.deepEqual({ ...c.cloudinary }, { cloudName: "demo", apiKey: "123456", apiSecret: "s3cret", folder: "kitabi/listings", thumbTransform: "c_fill,w_300,h_400,q_auto,f_auto" });
  assert.equal(loadConfig({ CLOUDINARY_THUMB_TRANSFORM: "" }).cloudinary, null);
  const full = { CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "123456", CLOUDINARY_API_SECRET: "s" };
  assert.equal(loadConfig({ ...full, CLOUDINARY_THUMB_TRANSFORM: "" }).cloudinary.thumbTransform, "");
  assert.throws(() => loadConfig({ CLOUDINARY_CLOUD_NAME: "demo" }), ConfigError); // ناقص
  assert.throws(() => loadConfig({ ...full, CLOUDINARY_FOLDER: "/bad/" }), ConfigError);
  assert.throws(() => loadConfig({ ...full, CLOUDINARY_FOLDER: "a b" }), ConfigError);
  assert.throws(() => loadConfig({ ...full, CLOUDINARY_CLOUD_NAME: "a/b" }), ConfigError);
  assert.throws(() => loadConfig({ ...full, CLOUDINARY_THUMB_TRANSFORM: "w_1/e_blur" }), ConfigError);
  assert.throws(() => loadConfig({ RATE_LIMIT_UPLOAD_MAX: "0" }), ConfigError);
});
