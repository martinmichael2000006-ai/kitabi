/* اختبارات بلجن legacyStatic وفاحص dist. فيكستشرز مؤقتة (من غير شبكة ولا متصفح) + فحص إن الريبو الحقيقي مكتمل. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { legacyRefs, legacyManifest, LEGACY_ENTRY } from "../build/legacyStatic.js";
import { parseCsp, headersCsp, metaCsp, checkDist } from "../build/checkDist.js";

const BODY = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; object-src 'none'; connect-src 'self' https://*.supabase.co https://api.example.com wss://api.example.com; base-uri 'self'";
const HEADER_CSP = BODY + "; frame-ancestors 'none'; upgrade-insecure-requests";
const meta = (c) => `<meta http-equiv="Content-Security-Policy" content="${c}">`;
const W = (root, f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };

/* ريبو قديم صغير + dist صالح مبني منه بنفس طريقة البلجن */
function fixture({ api = "" } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "kitabi-ls-"));
  const legacy = path.join(base, "legacy"), dist = path.join(base, "dist");
  W(legacy, "index.html", `<!doctype html><head>${meta(BODY)}<link rel="stylesheet" href="https://fonts.googleapis.com/x"><script src="theme-init.js"></script><link rel="stylesheet" href="app.css"><link rel="stylesheet" href="lib/p.css"></head><body><a href="#library">x</a><script src="config.js" defer></script><script src="lib/orb.js" defer></script><script src="app.js?v=1" defer></script></body>`);
  W(legacy, "app.js", "var a=1;"); W(legacy, "app.css", "a{}"); W(legacy, "theme-init.js", "/*t*/");
  W(legacy, "config.js", `window.KITABI_CONFIG={API_URL:"${api}"};`);
  for (const f of ["privacy.html", "terms.html", "check.html"]) W(legacy, f, "<p>x</p>");
  W(legacy, "legal.css", "p{}"); W(legacy, "check.js", "//c");
  W(legacy, "lang/ar.js", "I18N.add('ar',{})"); W(legacy, "lib/orb.js", "//o"); W(legacy, "lib/p.css", "b{}");
  fs.mkdirSync(path.join(legacy, "covers"), { recursive: true }); fs.writeFileSync(path.join(legacy, "covers/c.png"), Buffer.from([0, 255, 1, 2, 137]));
  W(legacy, "books/b.pdf", "%PDF");
  for (const { from, to } of legacyManifest(legacy).files) { fs.mkdirSync(path.dirname(path.join(dist, to)), { recursive: true }); fs.copyFileSync(path.join(legacy, from), path.join(dist, to)); }
  W(dist, "index.html", `<!doctype html><head>${meta(BODY)}<script src="/theme-init.js"></script><script type="module" crossorigin src="/assets/i.js"></script></head><body><div id="app"></div></body>`);
  W(dist, "assets/i.js", "console.log(1)");
  W(dist, "_headers", `/*\n  Content-Security-Policy: ${HEADER_CSP}\n  X-Frame-Options: DENY\n`);
  W(dist, "_redirects", "# c\n/community  /legacy#community  302\n/u/*  /legacy#u/:splat  302\n");
  return { base, legacy, dist, run: () => checkDist({ dist, legacyRoot: legacy }), failing: () => checkDist({ dist, legacyRoot: legacy }).filter((r) => !r.ok) };
}

test("legacyRefs: بياخد النسبي بس (من غير https و data و / و query)", () => {
  const html = `<link rel=icon href="data:image/svg+xml,x"><link href="https://f.com/a.css"><link href="/abs.css"><link href='app.css?v=2'><script src="./a.js"></script><script defer src="lib/b.js"></script><a href="privacy.html">p</a>`;
  assert.deepEqual(legacyRefs(html).sort(), ["a.js", "app.css", "lib/b.js"]);
});

test("legacyManifest: index.html ← legacy.html، وكل مراجعه والفولدرات والملفات الإضافية موجودة", () => {
  const { legacy } = fixture();
  const { files, missing } = legacyManifest(legacy);
  assert.deepEqual(missing, []);
  const to = new Set(files.map((f) => f.to));
  for (const f of [LEGACY_ENTRY, "app.js", "app.css", "config.js", "theme-init.js", "lib/orb.js", "lib/p.css", "lang/ar.js", "covers/c.png", "books/b.pdf", "privacy.html", "terms.html", "legal.css", "check.html", "check.js"]) assert.ok(to.has(f), f);
  assert.ok(!to.has("index.html"), "index.html القديم ما يتنسخش باسمه (ده بتاع Vue)");
  assert.equal(files.find((f) => f.to === LEGACY_ENTRY).from, "index.html");
});

test("legacyManifest: ملف بيشاور عليه index.html ومش موجود = missing", () => {
  const { legacy } = fixture();
  fs.unlinkSync(path.join(legacy, "app.css"));
  assert.deepEqual(legacyManifest(legacy).missing, ["app.css"]);
});

test("CSP helpers", () => {
  const m = parseCsp("default-src 'self'; connect-src b a");
  assert.deepEqual(m.get("connect-src"), ["a", "b"]);
  assert.equal(headersCsp(`/*\n  Content-Security-Policy: ${BODY}\n  X: y`), BODY);
  assert.equal(metaCsp(meta(BODY)), BODY);
  assert.equal(metaCsp("<meta charset=utf-8>"), "");
});

test("checkDist: dist سليم = كله PASS", () => {
  const f = fixture();
  assert.deepEqual(f.failing(), []);
  assert.ok(f.run().length >= 10);
});

test("checkDist: ملف legacy اتعدّل بحرف واحد في dist = FAIL", () => {
  const f = fixture();
  fs.appendFileSync(path.join(f.dist, "app.css"), " ");
  assert.match(f.failing().map((r) => r.name + r.detail).join("|"), /بتختلف.*app\.css/);
});

test("checkDist: ملف legacy ناقص / legacy.html ناقص = FAIL", () => {
  const f = fixture();
  fs.unlinkSync(path.join(f.dist, "lib/orb.js")); fs.unlinkSync(path.join(f.dist, LEGACY_ENTRY));
  const r = f.failing().map((x) => x.name + x.detail).join("|");
  assert.match(r, /مش في dist.*lib\/orb\.js/);
});

test("checkDist: CSP مش صارمة (unsafe-inline في script-src) = FAIL", () => {
  const f = fixture();
  W(f.dist, "_headers", `/*\n  Content-Security-Policy: ${HEADER_CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")}\n`);
  assert.ok(f.failing().some((r) => /CSP صارمة/.test(r.name)));
});

test("checkDist: _headers مفقود أو من غير CSP = FAIL", () => {
  const f = fixture();
  fs.unlinkSync(path.join(f.dist, "_headers"));
  assert.ok(f.failing().some((r) => /_headers/.test(r.name)));
  W(f.dist, "_headers", "/*\n  X-Frame-Options: DENY\n");
  assert.ok(f.failing().some((r) => /مفيش Content-Security-Policy/.test(r.name)));
});

test("checkDist: <meta> بيختلف عن _headers = FAIL", () => {
  const f = fixture();
  W(f.dist, "index.html", fs.readFileSync(path.join(f.dist, "index.html"), "utf8").replace("https://api.example.com ", ""));
  assert.ok(f.failing().some((r) => /index\.html: <meta> CSP بيختلف/.test(r.name) && /connect-src/.test(r.detail)));
});

test("checkDist: سكريبت inline في index.html أو سكريبت خارجي = FAIL", () => {
  const f = fixture();
  const p = path.join(f.dist, "index.html"), h = fs.readFileSync(p, "utf8");
  W(f.dist, "index.html", h.replace("</body>", "<script>alert(1)</script></body>"));
  assert.ok(f.failing().some((r) => /inline/.test(r.name)));
  W(f.dist, "index.html", h.replace("</body>", '<script src="https://evil.example/x.js"></script></body>'));
  assert.ok(f.failing().some((r) => /سكريبت خارجي https:\/\/evil\.example\/x\.js/.test(r.detail)));
});

test("checkDist: eval في الـ bundle = FAIL", () => {
  const f = fixture();
  W(f.dist, "assets/i.js", "var x = eval('1')");
  assert.ok(f.failing().some((r) => /eval/.test(r.name)));
});

test("checkDist: API_URL مضبوط ودومينه مش في connect-src = FAIL، وفي connect-src = PASS", () => {
  const ok = fixture({ api: "https://api.example.com" });
  assert.deepEqual(ok.failing(), []);
  assert.ok(ok.run().some((r) => /connect-src: فيه دومين الـ API/.test(r.name)));
  const bad = fixture({ api: "https://other-api.example.org" });
  const r = bad.failing().find((x) => /دومين الـ API ناقص/.test(x.name));
  assert.ok(r && /https:\/\/other-api\.example\.org/.test(r.detail) && /wss:\/\/other-api\.example\.org/.test(r.detail));
});

test("checkDist: وجهة redirect مش موجودة، أو 404.html = FAIL", () => {
  const f = fixture();
  W(f.dist, "_redirects", "/community /nope#x 302\n");
  assert.ok(f.failing().some((r) => /وجهات مش موجودة/.test(r.name)));
  W(f.dist, "_redirects", "/community /legacy#community 302\n");
  W(f.dist, "404.html", "x");
  assert.ok(f.failing().some((r) => /404\.html/.test(r.name)));
});

test("الريبو الحقيقي: كل ملف بيشاور عليه index.html القديم موجود، ومفيش missing", () => {
  const root = path.resolve(import.meta.dirname, "..", "..");
  const { files, missing } = legacyManifest(root);
  assert.deepEqual(missing, []);
  const to = new Set(files.map((f) => f.to));
  for (const f of ["legacy.html", "app.css", "ui.css", "shop.css", "config.js", "theme-init.js", "reader.js", "community.js", "profile.js", "shop.js", "app.js", "lang/ar.js", "lib/orb.js"]) assert.ok(to.has(f), f);
  assert.ok([...to].some((t) => t.startsWith("covers/")) && [...to].some((t) => t.startsWith("books/")));
});

test("الريبو الحقيقي: _headers في public هو نفس _headers الجذر (مصدر واحد للـ CSP)", () => {
  const a = fs.readFileSync(path.resolve(import.meta.dirname, "..", "public", "_headers"), "utf8");
  const b = fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "_headers"), "utf8");
  assert.equal(a, b);
});

test("الريبو الحقيقي: functions/ جوه frontend نسخة طبق الأصل من functions/ في الجذر", () => {
  const A = path.resolve(import.meta.dirname, "..", "functions"), B = path.resolve(import.meta.dirname, "..", "..", "functions");
  for (const f of ["api/health.js", "api/chat.js"]) assert.equal(fs.readFileSync(path.join(A, f), "utf8"), fs.readFileSync(path.join(B, f), "utf8"), f);
});
