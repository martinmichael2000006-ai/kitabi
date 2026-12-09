/* Cloudinary وهمي: بيتحقق من التوقيع بنفس خوارزمية Cloudinary المنشورة (sha1 لـ "k=v&..." مرتّبة + السر) بشكل مستقل عن الكود. */
import { createHash } from "node:crypto";

export function createFakeCloudinary({ cloudName, apiKey, apiSecret, mode = "ok" }) {
  const uploads = [];
  let n = 0;
  async function fetchImpl(url, init) {
    const f = init.body;
    const fields = Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === "string"));
    const file = f.get("file");
    const rec = { url: String(url), method: init.method, fields, fileSize: file?.size, fileType: file?.type, fileName: file?.name, bytes: Buffer.from(await file.arrayBuffer()) };
    uploads.push(rec);
    if (mode === "network") throw new TypeError("fetch failed");
    if (mode === "http500") return new Response(JSON.stringify({ error: { message: "boom secret-detail" } }), { status: 500 });
    if (mode === "badresponse") return new Response(JSON.stringify({ secure_url: "https://evil.example/x.jpg" }), { status: 200 });
    const expectUrl = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
    const { signature, api_key, ...signed } = fields;
    const sig = createHash("sha1").update(Object.keys(signed).sort().map((k) => `${k}=${signed[k]}`).join("&") + apiSecret).digest("hex");
    if (String(url) !== expectUrl || api_key !== apiKey || signature !== sig) {
      return new Response(JSON.stringify({ error: { message: "Invalid Signature" } }), { status: 401 });
    }
    const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[file.type];
    return new Response(JSON.stringify({ secure_url: `https://res.cloudinary.com/${cloudName}/image/upload/v1700000000/${fields.folder}/img${++n}abc.${ext}` }), { status: 200 });
  }
  return { fetchImpl, uploads };
}
