/* كتابي: إشعارات فورية (WebSocket) + مساعدات REST للإشعارات. JS عادي من غير build ولا مكتبات.
   بيشتغل لوحده لو KITABI_CONFIG.API_BASE متظبّط: بيتصل لما المستخدم يدخل ويقفل لما يطلع (KA.onChange).
   يدويًا:
     KRT.start({ apiBase, getToken, onNotification(n), onUnread(count), onSync(items, count), onState(state) })
     KRT.stop()  ·  KRT.list({page, limit, unread})  ·  KRT.markRead(id)  ·  KRT.markAllRead()  ·  KRT.state()  ·  KRT.unread()
   الحالات: idle | waiting (مفيش توكن) | connecting | open | closed (هيعيد الاتصال) | replaced (اتفتح اتصال أحدث، مبيعيدش لوحده).
   إعادة الاتصال تلقائي: backoff أُسّي (1ث ← 30ث) مع jitter، وفورًا لما الصفحة ترجع ظاهرة أو النت يرجع.
   مفيش replay للي فات وقت الانقطاع، فبعد كل اتصال بنجيب غير المقروء من REST (onSync). */
(function (root) {
'use strict';
var DEF = { backoffMin: 1000, backoffMax: 30000, pingMs: 25000, pongTimeoutMs: 10000, refreshRatio: 0.8 };
var cfg = null, ws = null, state = 'idle', attempt = 0, stopped = true, unread = 0, wired = false;
var t = { reconnect: null, ping: null, pong: null, refresh: null };

function safe(fn) { if (typeof fn !== 'function') return; try { fn.apply(null, Array.prototype.slice.call(arguments, 1)); } catch (e) { if (root.console) root.console.error(e); } }
function setState(s, info) { if (state === s) return; state = s; if (cfg) safe(cfg.onState, s, info); }
function setUnread(n) { unread = Math.max(0, n | 0); if (cfg) safe(cfg.onUnread, unread); }
function wsUrl() { return cfg.apiBase.replace(/\/+$/, '').replace(/^http/i, 'ws') + '/ws'; }
function clearConn() { clearTimeout(t.ping); clearTimeout(t.pong); clearTimeout(t.refresh); }
function getToken() { return Promise.resolve().then(function () { return cfg.getToken(); }).catch(function () { return null; }); }

/* ---------- REST ---------- */
function api(method, path, body) {
  return getToken().then(function (token) {
    if (!token) throw new Error('no token');
    var h = { Authorization: 'Bearer ' + token };
    if (body !== undefined) h['Content-Type'] = 'application/json';
    return cfg.fetchImpl(cfg.apiBase.replace(/\/+$/, '') + '/api/v1' + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  }).then(function (r) {
    return r.json().catch(function () { return null; }).then(function (j) {
      if (!r.ok) { var e = new Error((j && j.error && j.error.message) || 'HTTP ' + r.status); e.status = r.status; e.code = j && j.error && j.error.code; throw e; }
      return j;
    });
  });
}
function list(o) {
  o = o || {};
  var q = [];
  if (o.page) q.push('page=' + o.page);
  if (o.limit) q.push('limit=' + o.limit);
  if (o.unread !== undefined) q.push('unread=' + (o.unread ? 'true' : 'false'));
  return api('GET', '/notifications' + (q.length ? '?' + q.join('&') : '')).then(function (j) { setUnread(j.meta.unread_count); return j; });
}
function markRead(id) { return api('PATCH', '/notifications/' + encodeURIComponent(id) + '/read').then(function (j) { setUnread(j.meta.unread_count); return j.data; }); }
function markAllRead() { return api('PATCH', '/notifications/read-all').then(function (j) { setUnread(0); return j.data; }); }
function sync() {
  return list({ unread: true, limit: 20 }).then(function (j) { safe(cfg.onSync, j.data, j.meta.unread_count); }).catch(function () { /* هيتعاد عند الاتصال الجاي */ });
}

/* ---------- الاتصال ---------- */
function delay() {
  var d = Math.min(cfg.backoffMax, cfg.backoffMin * Math.pow(2, attempt));
  attempt++;
  return d / 2 + Math.random() * d / 2;
}
function scheduleReconnect() {
  if (stopped) return;
  clearTimeout(t.reconnect);
  t.reconnect = setTimeout(connect, delay());
}
function pingLoop(sock) {
  clearTimeout(t.ping); clearTimeout(t.pong);
  t.ping = setTimeout(function () {
    if (ws !== sock) return;
    try { sock.send(JSON.stringify({ type: 'ping' })); } catch (e) { return dead(sock); }
    t.pong = setTimeout(function () { dead(sock); }, cfg.pongTimeoutMs);
  }, cfg.pingMs);
}
function dead(sock) { // مفيش pong: الاتصال ميت (نوم الجهاز/النت وقع) فنسيبه ونعيد الاتصال
  if (ws !== sock) return;
  ws = null; clearConn();
  try { sock.close(); } catch (e) { }
  setState('closed', { code: 0, reason: 'pong_timeout' });
  scheduleReconnect();
}
function refreshAuth(sock, exp) { // تجديد التوكن على نفس الاتصال قبل ما ينتهي (السيرفر بيقفل عند الانتهاء)
  clearTimeout(t.refresh);
  if (!exp) return;
  var ms = Math.max((exp * 1000 - Date.now()) * cfg.refreshRatio, 0);
  t.refresh = setTimeout(function () {
    getToken().then(function (token) { if (token && ws === sock) { try { sock.send(JSON.stringify({ type: 'auth', token: token })); } catch (e) { } } });
  }, ms);
}
function onMessage(sock, raw) {
  var m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (!m || ws !== sock) return;
  if (m.type === 'ready') {
    attempt = 0; setState('open'); pingLoop(sock); refreshAuth(sock, m.exp);
    if (!sock.__synced) { sock.__synced = true; sync(); }
  } else if (m.type === 'pong') {
    pingLoop(sock);
  } else if (m.type === 'notification') {
    setUnread(unread + 1); safe(cfg.onNotification, m.data);
  } else if (m.type === 'read') {
    if (m.all) setUnread(0); else list({ limit: 1 }).catch(function () { });
  }
}
function connect() {
  if (stopped) return;
  clearTimeout(t.reconnect);
  setState('connecting');
  getToken().then(function (token) {
    if (stopped) return;
    if (!token) { setState('waiting'); return scheduleReconnect(); } // مش داخل: نحاول بعدين
    var sock;
    try { sock = new cfg.WebSocketImpl(wsUrl()); } catch (e) { setState('closed'); return scheduleReconnect(); }
    ws = sock;
    sock.onopen = function () { sock.send(JSON.stringify({ type: 'auth', token: token })); }; // التوكن في أول رسالة مش في الـ URL
    sock.onmessage = function (ev) { onMessage(sock, ev.data); };
    sock.onerror = function () { };
    sock.onclose = function (ev) {
      if (ws !== sock) return;
      ws = null; clearConn();
      var code = ev && ev.code;
      if (code === 4409 || code === 4423) return setState(code === 4423 ? 'banned' : 'replaced', ev); // 4409: اتفتح اتصال أحدث، 4423: المستخدم محظور. الاتنين من غير إعادة اتصال تلقائي (4409 عشان مفيش ping-pong بين التابات)
      setState('closed', ev);
      scheduleReconnect();
    };
  });
}
function kick() { // الصفحة ظهرت أو النت رجع: حاول فورًا لو مش متصل
  if (stopped || state === 'open' || state === 'connecting') return;
  attempt = 0; connect();
}
function wireEvents() {
  if (wired) return; wired = true;
  if (root.document && root.document.addEventListener) root.document.addEventListener('visibilitychange', function () { if (!root.document.hidden) kick(); });
  if (root.addEventListener) root.addEventListener('online', kick);
}

function start(o) {
  stop();
  cfg = {};
  for (var k in DEF) cfg[k] = DEF[k];
  for (var j in o) cfg[j] = o[j];
  if (!cfg.apiBase || typeof cfg.getToken !== 'function') throw new Error('KRT.start: apiBase و getToken مطلوبين');
  cfg.WebSocketImpl = cfg.WebSocketImpl || root.WebSocket;
  cfg.fetchImpl = cfg.fetchImpl || (root.fetch && root.fetch.bind(root));
  stopped = false; attempt = 0; unread = 0;
  wireEvents();
  connect();
}
function stop() {
  stopped = true;
  clearTimeout(t.reconnect); clearConn();
  var sock = ws; ws = null;
  if (sock) { try { sock.close(1000, 'client_stop'); } catch (e) { } }
  if (state !== 'idle') { state = 'idle'; if (cfg) safe(cfg.onState, 'idle'); }
}

var KRT = { start: start, stop: stop, list: list, markRead: markRead, markAllRead: markAllRead, state: function () { return state; }, unread: function () { return unread; } };
root.KRT = KRT;
if (typeof module !== 'undefined' && module.exports) module.exports = KRT;

/* تشغيل تلقائي مع حسابات كتابي (auth.js): بيتصل لما المستخدم يدخل ويقفل لما يطلع. محتاج KITABI_CONFIG.API_BASE. */
function autoWire() {
  var C = root.KITABI_CONFIG || {}, KA = root.KA;
  var apiUrl = C.API_URL || C.API_BASE; /* API_BASE اسم قديم لسه مقبول */
  if (!apiUrl || !KA || !KA.onChange || !KA.token) return;
  var running = false;
  function apply(user) {
    if (user && !running) {
      running = true;
      start({
        apiBase: apiUrl, getToken: KA.token,
        onNotification: function (n) { if (root.KU && KU.toast) KU.toast(n.title + (n.body ? ': ' + n.body : '')); root.dispatchEvent && root.dispatchEvent(new root.CustomEvent('kitabi:notification', { detail: n })); },
        onUnread: function (c) { root.dispatchEvent && root.dispatchEvent(new root.CustomEvent('kitabi:unread', { detail: c })); }
      });
    } else if (!user && running) { running = false; stop(); }
  }
  KA.onChange(apply);
  apply(KA.user);
  setTimeout(function () { apply(KA.user); }, 2000); // احتياطي لو الجلسة اتسترجعت بعد التسجيل
}
if (root.document && root.document.addEventListener) root.document.addEventListener('DOMContentLoaded', autoWire);
})(typeof window !== 'undefined' ? window : globalThis);
