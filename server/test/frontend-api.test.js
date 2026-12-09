/* api.js (الواجهة) ضد الـ API الحقيقي (PostgREST/Cloudinary وهميين): بنحمّل الملف في vm بـ stubs بسيطة للـ DOM. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import { setup, closeAll, seed, U1, ADMIN, imgBytes } from "../testing/harness.js";
import { tokenFor } from "../testing/auth.js";
import { createFakeResend } from "../testing/fakeResend.js";

after(closeAll);
const src = fs.readFileSync(new URL("../../api.js", import.meta.url), "utf8");
const png = "data:image/png;base64," + imgBytes.png().toString("base64");

async function loadApi(url, { as = U1, apiUrl = url, fetchImpl = fetch } = {}) {
  const store = new Map();
  const KA = { user: as ? { id: as, email: "u@example.com" } : null, token: async () => (as ? tokenFor(as) : null), http: async () => [], rpc: async () => ({}) };
  const sandbox = {
    window: {}, console, fetch: fetchImpl, FormData, Blob, Uint8Array, atob, URLSearchParams, Promise, Date, JSON, Math, Object, Array, Error, String, Number, RegExp, setTimeout,
    KA, t: (k) => k, KBK: { over: {} },
    KU: { lsGet: (k, d) => store.get(k) ?? d, lsSet: (k, v) => store.set(k, v) },
  };
  sandbox.window.KITABI_CONFIG = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_KEY: "k", API_URL: apiUrl + "/" };
  sandbox.window.KAPI = undefined;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox.window.KAPI;
}
const deliv = (o = {}) => ({ p_name: "أحمد علي", p_phone: "01000000001", p_whatsapp: "01000000001", p_gov: "القاهرة", p_address: "شارع الجمهورية 5، مدينة نصر", p_notes: null, ...o });

test("api.js: طلب سوق + طلباتي + طلب كتاب عن طريق الـ API بتوكن Bearer", async () => {
  const { url, tables } = await setup();
  const calls = [];
  const KAPI = await loadApi(url, { fetchImpl: (u, i) => { calls.push([u, i]); return fetch(u, i); } });
  const r = await KAPI.order(deliv({ p_ids: [1, 2] }));
  assert.deepEqual(JSON.parse(JSON.stringify(r)), { order_id: 1, subtotal: 300, ship_fee: 40, total: 340 });
  assert.match(calls[0][0], /^http:\/\/127\.0\.0\.1:\d+\/api\/v1\/orders$/); // من غير // مزدوجة
  assert.match(calls[0][1].headers.Authorization, /^Bearer ey/);
  assert.equal(tables.kitabi_orders[0].user_id, U1);
  const rq = await KAPI.request(deliv({ p_gov: "أسوان", p_title: "كتاب ما", p_author: "مؤلف", p_isbn: "123" }));
  assert.deepEqual(JSON.parse(JSON.stringify(rq)), { order_id: 2, ship_fee: 75, price: 90, total: 165 });
  const mine = await KAPI.myOrders();
  assert.deepEqual([...mine].map((o) => o.id), [2, 1]);
  assert.equal(mine[0].admin_note, undefined);
});

test("api.js: رفع صورة + إنشاء إعلان (photo_url) + قراءة القائمة بصور Cloudinary", async () => {
  const { url, tables, uploads } = await setup();
  const KAPI = await loadApi(url);
  const id = await KAPI.submit({ p_title: "الأيام", p_author: "طه حسين", p_category: "nov", p_cond: "used", p_price: 120, p_descr: null, p_photo: png, p_thumb: png, p_photo2: png,
    p_seller_name: "أحمد علي", p_seller_phone: "01000000001", p_seller_gov: "القاهرة", p_seller_address: "شارع الجمهورية 5" });
  assert.ok(Number.isInteger(id));
  const l = tables.kitabi_listings.find((x) => x.id === id);
  assert.match(l.photo_url, /^https:\/\/res\.cloudinary\.com\/democloud\//);
  assert.ok(l.photo2_url && l.thumb_url && l.photo == null);
  assert.equal(uploads.length, 2);
  tables.kitabi_listings.find((x) => x.id === id).status = "approved";
  const list = await KAPI.listings();
  const mine = list.find((x) => x.id === id);
  assert.equal(mine.thumb, l.thumb_url);
  assert.deepEqual(JSON.parse(JSON.stringify(await KAPI.photos(id))), { photo: l.photo_url, photo2: l.photo2_url });
});

test("api.js: أخطاء موحّدة: e.code/e.status و e.message بالكود القصير القديم", async () => {
  const { url } = await setup();
  const KAPI = await loadApi(url);
  const cases = [
    [() => KAPI.order(deliv({ p_ids: [4] })), "unavailable", "LISTING_UNAVAILABLE", 409],
    [() => KAPI.order(deliv({ p_ids: [1], p_gov: "المريخ" })), "gov", "INVALID_GOV", 400],
    [() => KAPI.order(deliv({ p_ids: [1], p_phone: "abc" })), "phone", "VALIDATION_ERROR", 400],
    [() => KAPI.order(deliv({ p_ids: [1], p_address: "قصير" })), "address", "VALIDATION_ERROR", 400],
    [() => KAPI.order(deliv({ p_ids: [] })), "empty_cart", "VALIDATION_ERROR", 400],
    [() => KAPI.uploadImage("data:image/png;base64,AAAA"), "photo", "UNSUPPORTED_MEDIA_TYPE", 415],
  ];
  for (const [fn, msg, code, status] of cases) {
    const e = await fn().then(() => null, (x) => x);
    assert.ok(e, code);
    assert.equal(e.message, msg, code); assert.equal(e.code, code); assert.equal(e.status, status);
    assert.equal(typeof e.apiMessage, "string");
  }
  const e = await KAPI.uploadImage("not a data uri").then(() => null, (x) => x);
  assert.equal(e.message, "photo");
  const banned = await (await loadApi(url, { as: "00000000-0000-4000-8000-000000000003" })).order(deliv({ p_ids: [1] })).then(() => null, (x) => x);
  assert.equal(banned.message, "banned");
  const anon = await (await loadApi(url, { as: null })).order(deliv({ p_ids: [1] })).then(() => null, (x) => x);
  assert.equal(anon.message, "login"); assert.equal(anon.code, "MISSING_TOKEN");
  const net = await (await loadApi("http://127.0.0.1:1")).order(deliv({ p_ids: [1] })).then(() => null, (x) => x);
  assert.equal(net.code, "NETWORK_ERROR"); assert.match(net.message, /Failed to fetch/);
});

test("api.js: تغيير حالة الطلب من الأدمن بيعدّي على الـ API وبيبعت إشعار", async () => {
  const { url, tables } = await setup(seed(), { resend: createFakeResend() });
  const user = await loadApi(url);
  const { order_id } = await user.order(deliv({ p_ids: [1] }));
  const admin = await loadApi(url, { as: ADMIN });
  const r = await admin.admin.orderUpdate(order_id, "confirmed", null);
  assert.equal(r.status, "confirmed");
  assert.ok(tables.kitabi_notifications.some((n) => n.user_id === U1 && n.data.order_id === order_id));
  const l = await admin.admin.listingUpdate(4, "approved", null);
  assert.equal(l.status, "approved");
  const forbidden = await (await loadApi(url)).admin.orderUpdate(order_id, "shipped", null).then(() => null, (x) => x);
  assert.equal(forbidden.message, "forbidden");
});
