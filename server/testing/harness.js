import { createApp } from "../src/app.js";
import { createFakePostgrest } from "./fakePostgrest.js";
import { createFakeCloudinary } from "./fakeCloudinary.js";
import { SB, getKey, tokenFor, uuid } from "./auth.js";
import { closeAllClients } from "./wsutil.js";
import { MAIL_CFG, JOBS_CFG } from "./fakeResend.js";

export const U1 = uuid(1), U2 = uuid(2), U3 = uuid(3), ADMIN = uuid(10), MOD = uuid(11);
export const silent = { error() {} };
export function recordingLogger() { const errors = []; return { errors, error: (...a) => errors.push(a.join(" ")), warn: (...a) => errors.push(a.join(" ")) }; }
export const PNG = "data:image/png;base64,iVBORw0KGgo=";

export const cfg = {
  isDevelopment: false, corsOrigins: [], supabaseUrl: SB, supabaseServiceRoleKey: "sb_secret_x", adminCacheTtlMs: 0,
  rateLimit: { windowMs: 60_000, max: 100_000, writeMax: 100_000, uploadMax: 100_000 },
  cloudinary: { cloudName: "democloud", apiKey: "123456789012345", apiSecret: "shh-secret", folder: "kitabi/listings", thumbTransform: "c_fill,w_300,h_400,q_auto,f_auto" },
};
export const FOLDER = cfg.cloudinary.folder;
// رابط صورة مرفوعة فعلًا بنفس الشكل اللي Cloudinary بيرجّعه
export const ownUrl = (uid, name = "abc123", ext = "jpg") => `https://res.cloudinary.com/democloud/image/upload/v1700000000/${FOLDER}/${uid}/${name}.${ext}`;
export const imgBytes = {
  png: (size = 200) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(size)]),
  jpeg: (size = 200) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size)]),
  webp: (size = 200) => Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(size)]),
};
export function imageForm(buf, { type = "image/png", field = "file", name = "pic.png" } = {}) {
  const f = new FormData();
  f.set(field, new Blob([buf], { type }), name);
  return f;
}

const listing = (id, status, extra = {}) => ({
  id, status, title: `كتاب ${id}`, author: `مؤلف ${id}`, category: "nov", cond: "used", price: 100 * id, descr: null,
  thumb: PNG, photo: PNG, photo2: null, seller_name: "البائع", seller_phone: "01000000000", seller_gov: "القاهرة",
  seller_address: "شارع التحرير 12", seller_uid: U2, picked_up: false, order_id: null, created_at: new Date(Date.now() - (10 - id) * 1000).toISOString(), ...extra,
});

const note = (id, uid, title, body, read_at) => ({
  id, user_id: uid, kind: "order_status", title, body, data: { order_id: id, status: "confirmed", previous_status: "new" },
  read_at, created_at: new Date(Date.now() - (10 - id) * 1000).toISOString(),
});

export function seed() {
  return {
    kitabi_shipping: [{ gov: "القاهرة", fee: 40 }, { gov: "أسوان", fee: 75 }],
    kitabi_admins: [
      { user_id: ADMIN, role: "orders", perms: ["orders", "listings"] },
      { user_id: MOD, role: "moderator", perms: ["community", "reviews"] },
    ],
    kitabi_bans: [{ user_id: U3, until: null }],
    kitabi_store: [
      { ref: "123", price: 90, in_stock: true, hidden: false },
      { ref: "999", price: 50, in_stock: false, hidden: false },
      { ref: "777", price: 10, in_stock: true, hidden: true },
    ],
    kitabi_listings: [
      listing(1, "approved"), listing(2, "approved"), listing(3, "approved"), listing(4, "pending"),
      listing(5, "rejected"), listing(6, "sold"), listing(7, "reserved", { order_id: 99 }),
      listing(8, "approved", { seller_uid: U1, title: "رواية الأيام", author: "طه حسين" }),
    ],
    kitabi_orders: [], kitabi_audit: [],
    kitabi_notifications: [
      note(1, U1, "طلب رقم #1", "تم تأكيد طلبك", null), note(2, U1, "طلب رقم #2", "تم تسليم طلبك", "2026-12-01T10:00:00Z"),
      note(3, U1, "طلب رقم #3", "طلبك خرج للتوصيل", null), note(4, U2, "طلب رقم #9", "تم إلغاء طلبك", null),
    ],
  };
}

const servers = [];
const hubs = [];
export async function closeAll() {
  closeAllClients();
  await Promise.all(hubs.map((h) => h.close()));
  servers.forEach((s) => s.close());
  servers.length = 0; hubs.length = 0;
}

// failTable: أي طلب على الجدول ده بيرجّع 500 (لاختبار معالجة أخطاء قاعدة البيانات)
export async function setup(tables = seed(), { failTable, cfgOver = {}, cloudinaryMode = "ok", ws = {}, resend, queue = {}, logger = silent } = {}) {
  const fake = createFakePostgrest(tables);
  const fetchImpl = failTable
    ? async (u, init) => (String(u).includes(`/rest/v1/${failTable}`) ? new Response(JSON.stringify({ message: "secret db detail" }), { status: 500 }) : fake.fetchImpl(u, init))
    : fake.fetchImpl;
  const myCfg = { ...cfg, mail: resend ? MAIL_CFG : null, jobs: JOBS_CFG, ...cfgOver };
  const cl = createFakeCloudinary({ cloudName: "democloud", apiKey: "123456789012345", apiSecret: "shh-secret", mode: cloudinaryMode });
  const app = createApp(myCfg, { logger, overrides: { getKey, fetchImpl, cloudinaryFetch: cl.fetchImpl, ws, mailFetch: resend?.fetchImpl, queue: { baseDelayMs: 1, ...queue } } });
  const url = await new Promise((resolve) => {
    const s = app.listen(0, () => { app.hub.attach(s); servers.push(s); hubs.push(app.hub); resolve(`http://127.0.0.1:${s.address().port}`); });
  });
  async function api(method, path, { as, body, raw, form } = {}) {
    const headers = {};
    if (as) headers.authorization = "Bearer " + (await tokenFor(as));
    if (body !== undefined || raw !== undefined) headers["content-type"] = "application/json";
    const r = await fetch(url + "/api/v1" + path, { method, headers, body: form ?? raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
    return { status: r.status, body: await r.json().catch(() => null) };
  }
  return { app, api, url, wsUrl: url.replace(/^http/, "ws") + "/ws", hub: app.hub, tables: fake.tables, calls: fake.calls, uploads: cl.uploads };
}

export const orderBody = (over = {}) => ({
  kind: "market", name: "أحمد علي", phone: "0100 000 0001", whatsapp: "01000000001", gov: "القاهرة",
  address: "شارع الجمهورية 5، مدينة نصر", listing_ids: [1, 2], ...over,
});
export const listingBody = (uid, over = {}) => ({
  title: "  الأيام  ", author: "طه حسين", category: "nov", cond: "used", price: 120, descr: "حالة ممتازة",
  photo_url: ownUrl(uid), seller_name: "أحمد علي", seller_phone: "0100 000 0001", seller_gov: "القاهرة", seller_address: "شارع الجمهورية 5", ...over,
});
