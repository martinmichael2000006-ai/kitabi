/* كتابي: WebSocket على نفس سيرفر HTTP (مكتبة ws). المسار /ws.
   البروتوكول (JSON نصي):
     عميل→سيرفر: {type:"auth", token}  (أول رسالة، وبعدين لتجديد التوكن لنفس المستخدم) · {type:"ping"}
     سيرفر→عميل: {type:"ready", user_id, exp} · {type:"pong"} · {type:"notification", data} · {type:"read", id | all:true}
   المصادقة: JWT بتاع Supabase في أول رسالة auth (الأفضل)، أو في الـ query ?token= (بيظهر في لوجات البروكسي، فتفادى).
   الغرف: غرفة لكل user_id. العميل مبيقدرش يشترك في غرفة حد تاني، والسيرفر هو اللي بيبعت (push).
   أكواد الإغلاق: 4401 مصادقة (ناقصة/غلط/انتهت) · 4403 تجديد لمستخدم تاني · 4408 مهلة المصادقة · 4409 اتفتح اتصال أحدث (حد الاتصالات للمستخدم)
                  4423 المستخدم محظور (reason=banned) · 4429 رسائل كتير · 1003 رسالة غير نصية · 1009 رسالة كبيرة
                  1013 المصادقة مش متاحة دلوقتي (جرّب بعدين) · 1001 السيرفر بيقفل.
   الحظر: الحظر بيتسجّل في kitabi_bans عبر RPC من المتصفح (kitabi_admin_ban) من غير ما الـ API يعرف، فمفيش حدث نسمعه. بنقفل اتصالات المحظور بطريقتين:
     1) وقت المصادقة (أول auth أو التجديد): isBanned(uid) = true → 4423 قبل ما الاتصال يدخل غرفته. لو الفحص نفسه فشل (Supabase مش متاح) → 1013 (بنقفل، مش بنفتح).
     2) فحص دوري كل banCheckMs (افتراضي 30 ثانية، 0 = مقفول) لكل المستخدمين المتصلين دفعة واحدة (bannedAmong لو متوفرة، وإلا isBanned لكل واحد).
        لو الفحص الدوري فشل: الاتصالات بتفضل مفتوحة (بنفتح، عكس وقت المصادقة) والخطأ بيتسجّل، وبيتعاد في الدورة الجاية؛ عشان وقوع Supabase مايقفلش كل المستخدمين.
     أقصى تأخير لقفل مستخدم اتحظر = banCheckMs (+ وقت الطلب). الحظر المؤقت اللي انتهى بيتحسب غير محظور عند أول فحص بعده، والعميل يقدر يرجع يتصل.
     isBanned/bannedAmong اختياريين: من غيرهم الـ hub مبيفحصش حظر (سلوك قبل التعديل).
   الحالة في الذاكرة: نسخة واحدة بس من السيرفر (لو أكتر لازم Redis pub/sub). */
import { WebSocketServer } from 'ws';

export const WS_PATH = '/ws';
const MAX_TIMER = 2 ** 31 - 1;
const DEFAULTS = {
  path: WS_PATH,
  authTimeoutMs: 5000,
  heartbeatMs: 25_000, // أقل من مهلة الخمول بتاعة بروكسيات Render/Cloudflare
  maxPayload: 4096,
  maxConnectionsPerUser: 10,
  maxConnections: 2000,
  msgWindowMs: 10_000,
  msgMax: 30,
  maxBuffered: 1024 * 1024,
  banCheckMs: 30_000, // فحص الحظر الدوري للمتصلين؛ 0 = مقفول
};
const BANNED_CODE = 4423;
const BAN_CHUNK = 20; // لما مفيش bannedAmong: كام isBanned بالتوازي

const reject = (socket, status, text) => {
  socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
};

export function createHub({ verifyToken, isBanned, bannedAmong, allowedOrigins = [], logger = console, ...overrides } = {}) {
  const o = { ...DEFAULTS, ...overrides };
  const rooms = new Map(); // uid -> Set<conn>
  const all = new Set();
  const wss = new WebSocketServer({ noServer: true, maxPayload: o.maxPayload, perMessageDeflate: false });
  const allowed = new Set(allowedOrigins);
  let heartbeat = null;
  let banTimer = null;
  let sweeping = null; // Promise الدورة الجارية (بيمنع دورتين متداخلتين)
  let attachedTo = null;
  let closing = false;

  const send = (ws, obj) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj)); };
  const closeWith = (conn, code, reason) => { try { conn.ws.close(code, reason); } catch { /* already closed */ } };

  function leaveRoom(conn) {
    if (!conn.uid) return;
    const room = rooms.get(conn.uid);
    room?.delete(conn);
    if (room && room.size === 0) rooms.delete(conn.uid);
  }

  function armExpiry(conn, exp) {
    clearTimeout(conn.expTimer);
    conn.exp = exp;
    if (!exp) return;
    const delay = Math.min(Math.max(exp * 1000 - Date.now(), 0), MAX_TIMER);
    conn.expTimer = setTimeout(() => closeWith(conn, 4401, 'token_expired'), delay);
    conn.expTimer.unref?.();
  }

  async function authenticate(conn, token) {
    if (conn.verifying) return; // رسالة auth تانية أثناء التحقق: اتجاهل
    conn.verifying = true;
    let user;
    let banned = false;
    try {
      user = await verifyToken(token);
      if (isBanned) banned = await isBanned(user.id) === true; // الفحص بعد التوكن: مبنسألش Supabase عن توكن غلط
    } catch (err) {
      conn.verifying = false;
      if (err.status === 503) return closeWith(conn, 1013, 'auth_unavailable');
      if (err.status >= 500) return closeWith(conn, 1011, 'server_error');
      return closeWith(conn, 4401, String(err.code ?? 'unauthorized').toLowerCase());
    }
    conn.verifying = false;
    if (conn.ws.readyState !== conn.ws.OPEN) return;
    if (conn.uid && conn.uid !== user.id) return closeWith(conn, 4403, 'user_mismatch'); // تجديد لنفس المستخدم بس
    if (banned) return closeWith(conn, BANNED_CODE, 'banned'); // قبل الدخول في الغرفة (وعلى التجديد كمان)
    if (!conn.uid) {
      clearTimeout(conn.authTimer);
      conn.uid = user.id;
      let room = rooms.get(user.id);
      if (!room) rooms.set(user.id, (room = new Set()));
      room.add(conn);
      // حد الاتصالات للمستخدم: أقدم اتصال يتقفل
      while (room.size > o.maxConnectionsPerUser) {
        const oldest = room.values().next().value;
        room.delete(oldest);
        closeWith(oldest, 4409, 'replaced');
      }
    }
    armExpiry(conn, user.exp);
    send(conn.ws, { type: 'ready', user_id: user.id, exp: user.exp });
  }

  // دورة فحص حظر واحدة لكل المستخدمين المتصلين. بترجّع عدد المستخدمين اللي اتقفلت اتصالاتهم. مبترميش (الخطأ بيتسجّل والاتصالات بتفضل).
  function runBanSweep() {
    if (sweeping) return sweeping;
    sweeping = (async () => {
      try {
        const uids = [...rooms.keys()];
        if (!uids.length || (!bannedAmong && !isBanned)) return 0;
        let banned;
        if (bannedAmong) {
          banned = await bannedAmong(uids);
        } else {
          banned = new Set();
          for (let i = 0; i < uids.length; i += BAN_CHUNK) {
            await Promise.all(uids.slice(i, i + BAN_CHUNK).map(async (uid) => { if (await isBanned(uid) === true) banned.add(uid); }));
          }
        }
        let n = 0;
        for (const uid of uids) {
          if (!banned.has(uid)) continue;
          for (const conn of [...(rooms.get(uid) ?? [])]) closeWith(conn, BANNED_CODE, 'banned');
          n++;
        }
        return n;
      } catch (err) {
        logger?.error?.('[ws] ban sweep failed:', err?.code ?? err?.message ?? err);
        return 0;
      } finally {
        sweeping = null;
      }
    })();
    return sweeping;
  }

  function onMessage(conn, data, isBinary) {
    const now = Date.now();
    if (now - conn.windowStart > o.msgWindowMs) { conn.windowStart = now; conn.count = 0; }
    if (++conn.count > o.msgMax) return closeWith(conn, 4429, 'rate_limited');
    if (isBinary) return closeWith(conn, 1003, 'text_only');
    let msg;
    try { msg = JSON.parse(data.toString('utf8')); } catch { return send(conn.ws, { type: 'error', code: 'BAD_MESSAGE' }); }
    if (!msg || typeof msg !== 'object') return send(conn.ws, { type: 'error', code: 'BAD_MESSAGE' });
    if (msg.type === 'auth') return void authenticate(conn, msg.token);
    if (!conn.uid) return closeWith(conn, 4401, 'auth_required');
    if (msg.type === 'ping') return send(conn.ws, { type: 'pong' });
    send(conn.ws, { type: 'error', code: 'UNKNOWN_TYPE' });
  }

  wss.on('connection', (ws, req, url) => {
    const conn = { ws, uid: null, exp: null, verifying: false, alive: true, count: 0, windowStart: Date.now(), authTimer: null, expTimer: null };
    all.add(conn);
    ws.on('error', () => {}); // بدون ده خطأ socket بيوقّع العملية
    ws.on('pong', () => { conn.alive = true; });
    ws.on('message', (data, isBinary) => onMessage(conn, data, isBinary));
    ws.on('close', () => {
      clearTimeout(conn.authTimer);
      clearTimeout(conn.expTimer);
      leaveRoom(conn);
      all.delete(conn);
    });
    conn.authTimer = setTimeout(() => { if (!conn.uid) closeWith(conn, 4408, 'auth_timeout'); }, o.authTimeoutMs);
    conn.authTimer.unref?.();
    const qToken = url.searchParams.get('token');
    if (qToken) void authenticate(conn, qToken);
  });

  function onUpgrade(req, socket, head) {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return reject(socket, 400, 'Bad Request'); }
    if (url.pathname !== o.path) return reject(socket, 404, 'Not Found');
    if (closing) return reject(socket, 503, 'Service Unavailable');
    // المتصفح بيبعت Origin وWebSocket مش بيخضع لـ CORS، فبنفحصه بنفسنا (نفس قائمة CORS_ORIGINS). العملاء من غير Origin (غير متصفحات) عاديين.
    const origin = req.headers.origin;
    if (origin !== undefined && !allowed.has(origin)) return reject(socket, 403, 'Forbidden');
    if (all.size >= o.maxConnections) return reject(socket, 503, 'Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req, url));
  }

  return {
    attach(server) {
      attachedTo = server;
      server.on('upgrade', onUpgrade);
      heartbeat = setInterval(() => {
        for (const conn of all) {
          if (!conn.alive) { conn.ws.terminate(); continue; }
          conn.alive = false;
          try { conn.ws.ping(); } catch { /* closing */ }
        }
      }, o.heartbeatMs);
      heartbeat.unref?.();
      if (o.banCheckMs > 0 && (bannedAmong || isBanned)) {
        banTimer = setInterval(() => { void runBanSweep(); }, o.banCheckMs);
        banTimer.unref?.();
      }
      return this;
    },

    // بيبعت لكل اتصالات المستخدم. بيرجّع عدد اللي اتبعتلهم.
    push(uid, payload) {
      const room = rooms.get(uid);
      if (!room) return 0;
      const text = JSON.stringify(payload);
      let n = 0;
      for (const conn of room) {
        if (conn.ws.readyState !== conn.ws.OPEN) continue;
        if (conn.ws.bufferedAmount > o.maxBuffered) { conn.ws.terminate(); continue; } // عميل بطيء مبيوقّفش الذاكرة
        conn.ws.send(text);
        n++;
      }
      return n;
    },

    // بيقفل كل اتصالات مستخدم (مثلًا لما يتحظر أو يتغيّر دوره)
    disconnectUser(uid, code = 4401, reason = 'disconnected') {
      for (const conn of [...(rooms.get(uid) ?? [])]) closeWith(conn, code, reason);
    },

    // فحص حظر فوري (نفس الدورة الدورية). للاختبارات ولأي نداء من الكود بعد ما نعرف إن في حظر اتعمل.
    checkBans: runBanSweep,

    stats: () => ({ connections: all.size, users: rooms.size }),

    close() {
      closing = true;
      clearInterval(heartbeat);
      clearInterval(banTimer);
      attachedTo?.off('upgrade', onUpgrade);
      return new Promise((resolve) => {
        for (const conn of all) closeWith(conn, 1001, 'server_shutdown');
        const force = setTimeout(() => { for (const conn of all) conn.ws.terminate(); }, 1000);
        force.unref?.();
        wss.close(() => { clearTimeout(force); resolve(); });
      });
    },
  };
}
