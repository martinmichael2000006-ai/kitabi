import { test, after } from "node:test";
import assert from "node:assert/strict";
import { uuid } from "../testing/auth.js";
import { setup, closeAll, listingBody, ownUrl, U1, U2, U3, ADMIN, MOD } from "../testing/harness.js";

after(closeAll);

test("GET /listings (public): المعتمد بس، أعمدة عامة من غير بيانات البائع ولا الصور الكبيرة", async () => {
  const { api } = await setup();
  const r = await api("GET", "/listings", { as: U1 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.map((l) => l.id), [8, 3, 2, 1]); // approved بس، الأحدث أول
  assert.equal(r.body.meta.total, 4);
  assert.deepEqual(Object.keys(r.body.data[0]).sort(), ["author", "category", "cond", "descr", "id", "photo2_url", "photo_url", "price", "status", "thumb", "thumb_url", "title"]);
  assert.equal((await api("GET", "/listings")).status, 401);
});

test("GET /listings: pagination + q + status", async () => {
  const { api } = await setup();
  let r = await api("GET", "/listings?limit=2&page=2", { as: U1 });
  assert.deepEqual(r.body.data.map((l) => l.id), [2, 1]);
  assert.deepEqual(r.body.meta, { page: 2, limit: 2, total: 4, pages: 2 });
  assert.deepEqual((await api("GET", "/listings?q=الأيام", { as: U1 })).body.data.map((l) => l.id), [8]);
  assert.deepEqual((await api("GET", "/listings?q=طه", { as: U1 })).body.data.map((l) => l.id), [8]); // بحث في المؤلف
  assert.equal((await api("GET", "/listings?status=approved", { as: U1 })).body.meta.total, 4);
  assert.equal((await api("GET", "/listings?status=pending", { as: U1 })).status, 400); // العام معتمد بس
  assert.equal((await api("GET", "/listings?limit=51", { as: U1 })).status, 400);
});

test("GET /listings?scope=mine: عروضي بكل حالاتها مع بياناتي", async () => {
  const { api } = await setup();
  const r = await api("GET", "/listings?scope=mine", { as: U2 });
  assert.deepEqual(r.body.data.map((l) => l.id), [7, 6, 5, 4, 3, 2, 1]);
  assert.equal(r.body.data[0].seller_phone, "01000000000");
  assert.equal("seller_uid" in r.body.data[0], false);
  assert.deepEqual((await api("GET", "/listings?scope=mine&status=pending", { as: U2 })).body.data.map((l) => l.id), [4]);
  assert.equal((await api("GET", "/listings?scope=mine", { as: U3 })).body.meta.total, 0);
});

test("GET /listings?scope=all: للأدمن بصلاحية listings بس، ومن غير photo/photo2", async () => {
  const { api } = await setup();
  assert.equal((await api("GET", "/listings?scope=all", { as: U1 })).status, 403);
  assert.equal((await api("GET", "/listings?scope=all", { as: MOD })).status, 403);
  const r = await api("GET", "/listings?scope=all", { as: ADMIN });
  assert.equal(r.status, 200);
  assert.equal(r.body.meta.total, 8);
  assert.equal("photo" in r.body.data[0], false); assert.equal("photo2" in r.body.data[0], false);
  assert.equal(r.body.data[0].seller_uid != null, true);
  assert.deepEqual((await api("GET", "/listings?scope=all&status=reserved", { as: ADMIN })).body.data.map((l) => l.id), [7]);
  assert.deepEqual((await api("GET", "/listings?scope=all&q=4", { as: ADMIN })).body.data.map((l) => l.id), [4]); // id
});

test("POST /listings: ينشئ pending بروابط الصور (من غير base64) وبيطلّع المصغّرة", async () => {
  const { api, tables } = await setup();
  const r = await api("POST", "/listings", { as: U1, body: listingBody(U1, { photo2_url: ownUrl(U1, "second", "png") }) });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.data, { id: 9, status: "pending" });
  const l = tables.kitabi_listings.find((x) => x.id === 9);
  assert.equal(l.title, "الأيام"); assert.equal(l.seller_uid, U1); assert.equal(l.seller_phone, "01000000001");
  assert.equal(l.photo_url, ownUrl(U1)); assert.equal(l.photo2_url, ownUrl(U1, "second", "png"));
  assert.equal(l.thumb_url, `https://res.cloudinary.com/democloud/image/upload/c_fill,w_300,h_400,q_auto,f_auto/v1700000000/kitabi/listings/${U1}/abc123.jpg`);
  assert.equal(l.photo, null); assert.equal(l.thumb, null); // مفيش base64
  // مش بيظهر في العام قبل الموافقة
  assert.equal((await api("GET", "/listings?q=الأيام", { as: U2 })).body.data.some((x) => x.id === 9), false);
  await api("PATCH", "/listings/9/status", { as: ADMIN, body: { status: "approved" } });
  const pub = (await api("GET", "/listings?q=الأيام", { as: U2 })).body.data.find((x) => x.id === 9);
  assert.equal(pub.photo_url, ownUrl(U1)); assert.equal(pub.thumb_url, l.thumb_url); assert.equal("seller_phone" in pub, false);
});

test("POST /listings: تحقق + حقول ممنوعة + حظر + روابط الصور", async () => {
  const { api } = await setup();
  assert.equal((await api("POST", "/listings", { body: listingBody(U1) })).status, 401);
  const bad = [
    { title: "" }, { price: 0 }, { price: 100001 }, { price: 1.5 }, { cond: "broken" }, { category: "x" },
    { photo_url: undefined }, { photo_url: "not a url" }, { photo_url: "http://res.cloudinary.com/democloud/image/upload/a.jpg" },
    { photo_url: "https://evil.example/a.jpg" }, { photo_url: "https://res.cloudinary.com.evil.example/a.jpg" }, { photo2_url: "https://evil.example/a.jpg" },
    { photo_url: ownUrl(U1) + "?x=" + "a".repeat(500) },
    { photo: "data:image/png;base64,AAAA" }, { thumb: "data:image/png;base64,AAAA" }, // base64 مبقاش مقبول
    { seller_phone: "123" }, { seller_name: "ا" }, { seller_address: "قصير" }, { descr: "د".repeat(1001) }, { status: "approved" }, { seller_uid: U2 },
  ];
  for (const over of bad) {
    const r = await api("POST", "/listings", { as: U1, body: listingBody(U1, over) });
    assert.equal(r.status, 400, JSON.stringify(over).slice(0, 80));
    assert.equal(r.body.error.code, "VALIDATION_ERROR");
  }
  const gov = await api("POST", "/listings", { as: U1, body: listingBody(U1, { seller_gov: "المريخ" }) });
  assert.equal(gov.body.error.code, "INVALID_GOV");
  assert.equal((await api("POST", "/listings", { as: U3, body: listingBody(U3) })).body.error.code, "BANNED");
  const huge = await api("POST", "/listings", { as: U1, raw: JSON.stringify({ x: "a".repeat(110_000) }) }); // حد الـ JSON العام 100kb
  assert.equal(huge.status, 413); assert.equal(huge.body.error.code, "PAYLOAD_TOO_LARGE");
});

test("POST /listings: الرابط لازم يكون صورة المستخدم نفسه من حسابنا بالشكل اللي بنرجّعه", async () => {
  const { api } = await setup();
  const good = ownUrl(U1);
  const cases = [
    ownUrl(U2), // صورة مستخدم تاني
    good.replace("democloud", "othercloud"), // حساب Cloudinary تاني
    good.replace("/kitabi/listings/", "/other/folder/"),
    good.replace("/image/upload/", "/image/upload/e_blur:2000/"), // تحويلات مفروضة من العميل
    good.replace("/image/upload/", "/image/fetch/"),
    good.replace("/image/upload/", "/video/upload/"),
    good.replace(".jpg", ".svg"),
    good.replace(".jpg", ".jpg.exe"),
    good.replace(`/${U1}/`, `/${U1}/../${U2}/`),
    good.replace("res.cloudinary.com", "res.cloudinary.com:8443"),
    good.replace("https://", "https://user:pw@"),
  ];
  for (const u of cases) {
    const r = await api("POST", "/listings", { as: U1, body: listingBody(U1, { photo_url: u }) });
    assert.equal(r.status, 400, u);
    assert.ok(["INVALID_PHOTO_URL", "VALIDATION_ERROR"].includes(r.body.error.code), u + " " + r.body.error.code);
  }
  const second = await api("POST", "/listings", { as: U1, body: listingBody(U1, { photo2_url: ownUrl(U2) }) });
  assert.equal(second.body.error.code, "INVALID_PHOTO_URL");
  assert.equal((await api("POST", "/listings", { as: U1, body: listingBody(U1, { photo_url: ownUrl(U1, "x-Y_9", "webp") }) })).status, 201);
});

test("POST /listings: الرفع مش متظبّط = 500 SERVER_MISCONFIGURED، وبدون thumbTransform المصغّرة هي الصورة", async () => {
  const off = await setup(undefined, { cfgOver: { cloudinary: null } });
  const r = await off.api("POST", "/listings", { as: U1, body: listingBody(U1) });
  assert.equal(r.status, 500); assert.equal(r.body.error.code, "SERVER_MISCONFIGURED");
  const { api, tables } = await setup(undefined, { cfgOver: { cloudinary: { ...(await import("../testing/harness.js")).cfg.cloudinary, thumbTransform: "" } } });
  assert.equal((await api("POST", "/listings", { as: U1, body: listingBody(U1) })).status, 201);
  assert.equal(tables.kitabi_listings.at(-1).thumb_url, ownUrl(U1));
});

test("POST /listings: حد 5 عروض في الساعة لكل بائع", async () => {
  const { api } = await setup();
  const A = uuid(5), B = uuid(6); // مستخدمين من غير عروض في الـ seed
  for (let i = 0; i < 5; i++) assert.equal((await api("POST", "/listings", { as: A, body: listingBody(A) })).status, 201);
  const r = await api("POST", "/listings", { as: A, body: listingBody(A) });
  assert.equal(r.status, 429); assert.equal(r.body.error.code, "TOO_MANY_LISTINGS");
  assert.equal((await api("POST", "/listings", { as: B, body: listingBody(B) })).status, 201);
});

test("PATCH /listings/:id/status: صلاحية listings + الحالات المسموحة + audit", async () => {
  const { api, tables } = await setup();
  const st = (id, body, as = ADMIN) => api("PATCH", `/listings/${id}/status`, { as, body });
  assert.equal((await st(4, { status: "approved" }, U2)).status, 403); // البائع نفسه مش أدمن
  assert.equal((await st(4, { status: "approved" }, MOD)).status, 403);
  assert.equal((await api("PATCH", "/listings/4/status", { body: { status: "approved" } })).status, 401);
  for (const body of [{}, { status: "sold" }, { status: "reserved" }, { status: "x" }, { status: "approved", price: 1 }, { picked_up: true }, { status: "approved", picked_up: "yes" }]) {
    assert.equal((await st(4, body)).status, 400, JSON.stringify(body));
  }
  let r = await st(4, { status: "approved", picked_up: true });
  assert.equal(r.status, 200); assert.deepEqual(r.body.data, { id: 4, status: "approved", picked_up: true });
  assert.equal((await api("GET", "/listings", { as: U1 })).body.data.some((l) => l.id === 4), true); // ظهر للعامة
  assert.equal((await st(4, { status: "rejected" })).status, 200);
  assert.equal((await st(5, { status: "approved" })).status, 200); // rejected -> approved مسموح

  r = await st(7, { status: "approved" }); // reserved
  assert.equal(r.status, 409); assert.equal(r.body.error.code, "LISTING_LOCKED");
  assert.equal((await st(6, { status: "pending" })).body.error.code, "LISTING_LOCKED"); // sold
  assert.equal(tables.kitabi_listings.find((l) => l.id === 7).status, "reserved");
  assert.equal((await st(555, { status: "approved" })).status, 404);

  assert.equal(tables.kitabi_audit.filter((a) => a.action === "listing_status").length, 3);
});
