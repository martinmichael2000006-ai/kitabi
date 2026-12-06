/* سيرفر ملفات ثابتة للـ E2E من غير أي مكتبات. بيخدم جذر المشروع، وبيستبدل /config.js بإعداد "وضع التجربة" (من غير Supabase ولا API)
   عشان الاختبارات متتصلش بأي خدمة حقيقية. بيحاكي كمان تحويل _headers البسيط (nosniff). */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.E2E_PORT || 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const TEST_CONFIG = 'window.KITABI_CONFIG = { SUPABASE_URL: "", SUPABASE_KEY: "", ADMIN_WHATSAPP: "", API_URL: "", CHAT_ENDPOINT: "" };\n';

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.resolve(ROOT, '.' + rel);
  if (!file.startsWith(ROOT + path.sep) || rel.startsWith('/server/') || rel.startsWith('/tests/')) { res.writeHead(404).end('not found'); return; }
  if (rel === '/config.js') { res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' }).end(TEST_CONFIG); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }).end(buf);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`[e2e] http://127.0.0.1:${PORT}`));
