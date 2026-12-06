/* أدوات اختبار WebSocket: عميل ws بيجمّع الرسائل وبيستنّى رسالة معيّنة أو الإغلاق. */
import WebSocket from "ws";
import { tokenFor } from "./auth.js";

const clients = new Set();
export function closeAllClients() { for (const c of clients) { try { c.ws.terminate(); } catch { /* ok */ } } clients.clear(); }

export function connect(url, { headers, query = "", autoPong = true } = {}) {
  const ws = new WebSocket(url + query, { headers, autoPong });
  const messages = [];
  const waiters = [];
  const c = { ws, messages, closeInfo: null };
  c.closed = new Promise((res) => ws.on("close", (code, reason) => { c.closeInfo = { code, reason: reason.toString() }; res(c.closeInfo); }));
  c.opened = new Promise((res, rej) => {
    ws.on("open", () => res(c));
    ws.on("error", rej);
    ws.on("unexpected-response", (req, r) => rej(Object.assign(new Error("http " + r.statusCode), { status: r.statusCode })));
  });
  c.opened.catch(() => {}); // الرفض بيتفحص في التست، مفيش unhandled
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString());
    messages.push(m);
    for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); }
  });
  c.send = (o) => ws.send(typeof o === "string" || Buffer.isBuffer(o) ? o : JSON.stringify(o));
  c.waitFor = (pred, ms = 2000) => {
    const hit = messages.find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise((res, rej) => {
      const w = { pred, res: (m) => { clearTimeout(timer); res(m); } };
      const timer = setTimeout(() => { waiters.splice(waiters.indexOf(w), 1); rej(new Error("waitFor timeout; got " + JSON.stringify(messages))); }, ms);
      waiters.push(w);
    });
  };
  c.next = (type, ms) => c.waitFor((m) => m.type === type, ms);
  c.close = () => { try { ws.close(); } catch { /* ok */ } };
  clients.add(c);
  return c;
}

// اتصال + auth في أول رسالة + استنى ready
export async function login(wsUrl, uid, { expiresIn, ...opts } = {}) {
  const c = connect(wsUrl, opts);
  await c.opened;
  c.send({ type: "auth", token: await tokenFor(uid, "u@example.com", expiresIn) });
  c.ready = await c.next("ready");
  return c;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
