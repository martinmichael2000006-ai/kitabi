import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setup, closeAll, imgBytes, imageForm, listingBody, FOLDER, cfg, U1, U2, U3 } from "../testing/harness.js";

after(closeAll);
const up = (api, as, form) => api("POST", "/uploads/image", { as, form });

test("POST /uploads/image: يرفع على Cloudinary بتوقيع صحيح في مجلد المستخدم ويرجّع {url}", async () => {
  const { api, uploads } = await setup();
  const png = imgBytes.png(500);
  const r = await up(api, U1, imageForm(png, { name: "صورتي الخاصة.png" }));
  assert.equal(r.status, 201);
  assert.equal(Object.keys(r.body.data).join(), "url");
  assert.match(r.body.data.url, new RegExp(`^https://res\\.cloudinary\\.com/democloud/image/upload/v\\d+/${FOLDER}/${U1}/[A-Za-z0-9]+\\.png$`));

  const u = uploads[0];
  assert.equal(u.url, "https://api.cloudinary.com/v1_1/democloud/image/upload");
  assert.equal(u.method, "POST");
  assert.equal(u.fields.folder, `${FOLDER}/${U1}`);
  assert.equal(u.fields.allowed_formats, "jpg,png,webp");
  assert.equal(u.fields.api_key, "123456789012345");
  const expected = createHash("sha1").update(`allowed_formats=jpg,png,webp&folder=${FOLDER}/${U1}&timestamp=${u.fields.timestamp}` + "shh-secret").digest("hex");
  assert.equal(u.fields.signature, expected);
  assert.equal(Object.values(u.fields).some((v) => v.includes("shh-secret")), false); // السر مبيتبعتش
  assert.equal(u.fileName, "upload"); // اسم الملف الأصلي مبيتسرّبش
  assert.ok(u.bytes.equals(png));
  assert.equal(u.fileType, "image/png");
});

test("POST /uploads/image: jpeg وwebp مقبولين، والنوع بيتحدد من البايتات", async () => {
  const { api, uploads } = await setup();
  assert.equal((await up(api, U1, imageForm(imgBytes.jpeg(), { type: "image/jpeg", name: "a.jpg" }))).status, 201);
  assert.equal((await up(api, U1, imageForm(imgBytes.webp(), { type: "image/webp", name: "a.webp" }))).status, 201);
  // mimetype كداب: بايتات PNG لكن معلنة jpeg، بيتبعت لـ Cloudinary بالنوع الحقيقي
  assert.equal((await up(api, U1, imageForm(imgBytes.png(), { type: "image/jpeg", name: "a.jpg" }))).status, 201);
  assert.deepEqual(uploads.map((u) => u.fileType), ["image/jpeg", "image/webp", "image/png"]);
});

test("POST /uploads/image: توثيق وحظر", async () => {
  const { api, uploads } = await setup();
  assert.equal((await up(api, undefined, imageForm(imgBytes.png()))).status, 401);
  const r = await up(api, U3, imageForm(imgBytes.png()));
  assert.equal(r.status, 403); assert.equal(r.body.error.code, "BANNED");
  assert.equal(uploads.length, 0);
});

test("POST /uploads/image: ملفات مرفوضة (مش صورة، SVG/GIF متنكّر، كبير، حقل غلط، جسم غلط)", async () => {
  const { api, uploads } = await setup();
  const cases = [
    ["نص بـ mimetype نص", imageForm(Buffer.from("hello world, not an image"), { type: "text/plain", name: "a.txt" }), 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["pdf", imageForm(Buffer.from("%PDF-1.7 ....."), { type: "application/pdf", name: "a.pdf" }), 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["SVG بـ image/svg+xml", imageForm(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), { type: "image/svg+xml", name: "a.svg" }), 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["GIF حقيقي", imageForm(Buffer.from("GIF89a" + "x".repeat(50)), { type: "image/gif", name: "a.gif" }), 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["HTML متنكّر كـ PNG", imageForm(Buffer.from("<html><script>alert(1)</script></html>"), { type: "image/png", name: "a.png" }), 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["ملف أقصر من التوقيع", imageForm(Buffer.from([0x89, 0x50]), { type: "image/png" }), 415, "UNSUPPORTED_MEDIA_TYPE"],
    ["أكبر من 2MB", imageForm(imgBytes.png(2 * 1024 * 1024 + 10), { type: "image/png" }), 413, "FILE_TOO_LARGE"],
    ["اسم الحقل غلط", imageForm(imgBytes.png(), { field: "image" }), 400, "UNEXPECTED_FILE"],
  ];
  for (const [label, form, status, code] of cases) {
    const r = await up(api, U1, form);
    assert.equal(r.status, status, label); assert.equal(r.body.error.code, code, label);
  }
  const two = imageForm(imgBytes.png()); two.append("file", new Blob([imgBytes.png()], { type: "image/png" }), "b.png");
  assert.equal((await up(api, U1, two)).status, 400);
  const noFile = await api("POST", "/uploads/image", { as: U1, body: {} }); // JSON مش multipart
  assert.equal(noFile.status, 400); assert.equal(noFile.body.error.code, "NO_FILE");
  const empty = new FormData(); empty.set("note", "x");
  assert.equal((await up(api, U1, empty)).status, 400);
  assert.equal(uploads.length, 0); // مفيش ولا حاجة وصلت Cloudinary
});

test("POST /uploads/image: حد الحجم بالظبط 2MB", async () => {
  const { api } = await setup();
  const exactly = imgBytes.png(2 * 1024 * 1024 - 8); // 2MB بالظبط
  assert.equal(exactly.length, 2 * 1024 * 1024);
  assert.equal((await up(api, U1, imageForm(exactly))).status, 201);
  const over = await up(api, U1, imageForm(Buffer.concat([exactly, Buffer.from([0])])));
  assert.equal(over.status, 413);
});

test("POST /uploads/image: فشل Cloudinary = 502 UPLOAD_FAILED من غير تسريب، ومش متظبّط = 500", async () => {
  for (const mode of ["network", "http500", "badresponse"]) {
    const { api } = await setup(undefined, { cloudinaryMode: mode });
    const r = await up(api, U1, imageForm(imgBytes.png()));
    assert.equal(r.status, 502, mode); assert.equal(r.body.error.code, "UPLOAD_FAILED", mode);
    assert.equal(/secret|boom|evil/.test(JSON.stringify(r.body)), false, mode);
  }
  const { api, uploads } = await setup(undefined, { cfgOver: { cloudinary: null } });
  const r = await up(api, U1, imageForm(imgBytes.png()));
  assert.equal(r.status, 500); assert.equal(r.body.error.code, "SERVER_MISCONFIGURED");
  assert.equal(uploads.length, 0);
});

test("POST /uploads/image: حد الرفع لكل مستخدم", async () => {
  const { api } = await setup(undefined, { cfgOver: { rateLimit: { ...cfg.rateLimit, uploadMax: 2 } } });
  for (let i = 0; i < 2; i++) assert.equal((await up(api, U1, imageForm(imgBytes.png()))).status, 201);
  const r = await up(api, U1, imageForm(imgBytes.png()));
  assert.equal(r.status, 429); assert.equal(r.body.error.code, "RATE_LIMITED");
  assert.equal((await up(api, U2, imageForm(imgBytes.png()))).status, 201); // مستخدم تاني مش متأثر
});

test("مسار كامل: رفع صورتين ثم إنشاء إعلان بيهم، ومستخدم تاني مينفعش يستخدمهم", async () => {
  const { api, tables } = await setup();
  const a = (await up(api, U1, imageForm(imgBytes.jpeg(), { type: "image/jpeg" }))).body.data.url;
  const b = (await up(api, U1, imageForm(imgBytes.png()))).body.data.url;
  const r = await api("POST", "/listings", { as: U1, body: listingBody(U1, { photo_url: a, photo2_url: b }) });
  assert.equal(r.status, 201);
  const row = tables.kitabi_listings.find((l) => l.id === r.body.data.id);
  assert.equal(row.photo_url, a); assert.equal(row.photo2_url, b);
  assert.ok(row.thumb_url.includes("c_fill,w_300,h_400,q_auto,f_auto") && row.thumb_url.endsWith(a.split("/v1700000000")[1]));
  const steal = await api("POST", "/listings", { as: U2, body: listingBody(U2, { photo_url: a }) });
  assert.equal(steal.status, 400); assert.equal(steal.body.error.code, "INVALID_PHOTO_URL");
});
