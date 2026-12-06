/* كتابي: المؤثرات (KFX). مأخوذة من فكرة مشروع casebound: صوت الورق بيتولّد من الضوضاء (من غير ملفات صوت)،
   حركة ناعمة (spring) من غير ارتداد، إضاءة الأوجه حسب الاتجاه، رسم الأغلفة بالكود، مكبّر، ومصباح قراءة.
   مفيش حاجة هنا بتعتمد على WebGL، فبتشتغل على أي موبايل. */
(function () {
'use strict';
var DEG = Math.PI / 180;
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function seeded(seed) { var a = seed >>> 0 || 1; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ---------- حركة ناعمة: smoothDamp (بتوصل للهدف من غير تجاوز) ---------- */
function Damp(v, time) { this.v = v; this.t = v; this.vel = 0; this.time = time || 0.25; }
Damp.prototype.step = function (dt) {
  var o = 2 / Math.max(0.0001, this.time), x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  var ch = this.v - this.t, tmp = (this.vel + o * ch) * dt; this.vel = (this.vel - o * tmp) * e; var out = this.t + (ch + tmp) * e;
  if ((this.t - this.v > 0) === (out > this.t)) { out = this.t; this.vel = 0; }
  this.v = out; return out;
};
Damp.prototype.settled = function () { return Math.abs(this.v - this.t) < 0.0008 && Math.abs(this.vel) < 0.0008; };

/* ---------- إضاءة أوجه الكتاب حسب اتجاهه (من still-math.ts) ---------- */
var NORMALS = { front: [0, 0, 1], back: [0, 0, -1], spine: [-1, 0, 0], fore: [1, 0, 0], head: [0, -1, 0], tail: [0, 1, 0] };
var LIGHT = (function () { var v = [-0.2, -0.45, 0.87], n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; })();
function faceLight(yawDeg, pitchDeg, rollDeg) {
  var yaw = yawDeg * DEG, pitch = (pitchDeg || 0) * DEG, roll = (rollDeg || 0) * DEG, out = {};
  Object.keys(NORMALS).forEach(function (f) {
    var x = NORMALS[f][0], y = NORMALS[f][1], z = NORMALS[f][2], a;
    a = [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)]; x = a[0]; z = a[1];
    a = [y * Math.cos(pitch) - z * Math.sin(pitch), y * Math.sin(pitch) + z * Math.cos(pitch)]; y = a[0]; z = a[1];
    a = [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)]; x = a[0]; y = a[1];
    var lit = Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);
    out[f] = Math.min(1.12, 0.55 + 0.62 * lit);
  });
  return out;
}
/* الطريق الأقصر لرجوع كتاب اتلف بإيدك لوشه (بالدورات) */
function wayBack(turns) { var part = ((turns % 1) + 1) % 1, delta = part <= 0.5 ? -part : 1 - part; return { delta: delta, ms: 600 + 300 * Math.min(1, Math.abs(delta) / 0.5) }; }

/* ======================= صوت الورق (من paper.ts) ======================= */
var TURN_VOICES = [
  { length: 0.37, from: 630, to: 1270, q: 1.4, attack: 0.065, fall: 0.017, crinkle: 60, depth: 0.5, tail: 0.06, tailFall: 0.08 },
  { length: 0.25, from: 480, to: 960, q: 1.2, attack: 0.05, fall: 0.015, crinkle: 70, depth: 0.4, tail: 0.06, tailFall: 0.08 },
  { length: 0.44, from: 1130, to: 2470, q: 1.7, attack: 0.18, fall: 0.03, crinkle: 48, depth: 0.6, tail: 0.06, tailFall: 0.08 },
  { length: 0.345, from: 1420, to: 3410, q: 1.3, attack: 0.13, fall: 0.015, crinkle: 36, depth: 0.55, tail: 0.06, tailFall: 0.08 },
  { length: 0.375, from: 1110, to: 2560, q: 1.5, attack: 0.105, fall: 0.03, crinkle: 30, depth: 0.6, tail: 0.06, tailFall: 0.08 },
  { length: 0.43, from: 940, to: 2510, q: 1.2, attack: 0.165, fall: 0.02, crinkle: 26, depth: 0.5, tail: 0.06, tailFall: 0.08 },
  { length: 0.315, from: 860, to: 2010, q: 1.6, attack: 0.055, fall: 0.03, crinkle: 44, depth: 0.65, tail: 0.06, tailFall: 0.08 },
  { length: 0.42, from: 750, to: 1500, q: 1.0, attack: 0.115, fall: 0.035, crinkle: 34, depth: 0.3, tail: 0.06, tailFall: 0.08 }
];
var GRAB = { length: 0.165, from: 1320, to: 910, q: 1.1, attack: 0.01, fall: 0.015, crinkle: 90, depth: 0.4 };
var SHUFFLE = { length: 1.1, from: 170, to: 330, q: 1.3, attack: 0.175, fall: 0.26, crinkle: 28, depth: 0.6 };
var THUD = { length: 0.3, from: 500, to: 220, q: 0.8, attack: 0.002, fall: 0.03, crinkle: 16, depth: 0.2, knock: 130, knockGain: 1, knockAt: 0, knockFall: 0.033, air: 0.35 };

function renderVoice(v, rate, seed) {
  var n = Math.max(1, Math.round(v.length * rate)), out = new Float32Array(n), rnd = seeded(seed || 1), air = v.air == null ? 1 : v.air;
  var low = 0, band = 0, damp = 1 / Math.max(0.5, v.q), level = 1, goal = 1, until = 0, phase = 0, fade = Math.min(n, Math.round(0.012 * rate));
  for (var i = 0; i < n; i++) {
    var t = i / rate, along = i / n, centre = v.from * Math.pow(v.to / v.from, along);
    var f = 2 * Math.sin((Math.PI * Math.min(centre, rate * 0.22)) / rate), noise = rnd() * 2 - 1;
    low += f * band; var high = noise - low - damp * band; band += f * high;
    if (t >= until) { goal = 1 - v.depth * rnd(); until = t + (0.4 + 1.2 * rnd()) / Math.max(1, v.crinkle); }
    level += (goal - level) * Math.min(1, (v.crinkle * 3) / rate);
    var after = Math.max(0, t - v.attack), tail = v.tail || 0;
    var env = Math.min(1, t / Math.max(1e-4, v.attack)) * ((1 - tail) * Math.exp(-after / Math.max(1e-4, v.fall)) + tail * Math.exp(-after / Math.max(1e-4, v.tailFall || v.fall)));
    var s = band * env * level * air;
    if (v.knock && v.knockGain) {
      var since = t - (v.knockAt || 0);
      if (since >= 0) { var pitch = v.knock * (1 + 0.6 * Math.exp(-since / 0.012)); phase += (2 * Math.PI * pitch) / rate; s += Math.sin(phase) * v.knockGain * Math.exp(-since / Math.max(1e-4, v.knockFall || 0.05)); }
    }
    if (i >= n - fade) s *= (n - 1 - i) / Math.max(1, fade);
    out[i] = s;
  }
  var peak = 0; for (var k = 0; k < n; k++) peak = Math.max(peak, Math.abs(out[k]));
  if (peak > 0) for (var j = 0; j < n; j++) out[j] = (out[j] / peak) * 0.9;
  return out;
}
var audio = null, failed = false, unlocked = false, bufs = {};
function ctx() {
  if (audio || failed) return audio;
  try { var C = window.AudioContext || window.webkitAudioContext; if (!C) throw 0; audio = new C(); } catch (e) { failed = true; audio = null; }
  return audio;
}
function unlock() { var a = ctx(); if (!a) return; if (a.state === 'suspended') a.resume().catch(function () { }); unlocked = true; ['pointerdown', 'keydown', 'touchstart'].forEach(function (e) { window.removeEventListener(e, unlock, true); }); }
['pointerdown', 'keydown', 'touchstart'].forEach(function (e) { window.addEventListener(e, unlock, { capture: true, passive: true }); });
function play(voice, key, gain, rate, seed) {
  if (!window.KSet || !KSet.get('flipSound') || !unlocked || !audio) return;
  var vol = KSet.get('flipVol'); if (!(vol > 0)) return;
  try {
    var b = bufs[key]; if (!b) { var smp = renderVoice(voice, audio.sampleRate, seed); b = audio.createBuffer(1, smp.length, audio.sampleRate); b.getChannelData(0).set(smp); bufs[key] = b; }
    var src = audio.createBufferSource(); src.buffer = b; src.playbackRate.value = rate;
    var g = audio.createGain(); g.gain.value = clamp(gain * vol * 2.2, 0, 1); src.connect(g); g.connect(audio.destination); src.start();
  } catch (e) { }
}
var sound = {
  turn: function (dir, speed) { var pick = Math.floor(Math.random() * TURN_VOICES.length), s = clamp(speed || 0, 0, 1); play(TURN_VOICES[pick], 't' + pick, 0.25, dir >= 0 ? 1.1 + 0.7 * s : 0.91 + 0.26 * s, 101 + pick); },
  grab: function () { play(GRAB, 'grab', 0.12, 0.96 + 0.1 * Math.random(), 201); },
  shuffle: function () { play(SHUFFLE, 'shuf', 0.25, 0.98 + 0.08 * Math.random(), 401); },
  thud: function (speed) { var s = clamp(speed == null ? 0.5 : speed, 0, 1); play(THUD, 'thud', (0.02 + 0.98 * s) * (0.5 + 0.5 * Math.random()) * 0.5 * 2, 0.8 + 0.5 * s, 601); },
  get unlocked() { return unlocked; }
};

/* ======================= رسم الأغلفة بالكود ======================= */
var FONT = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,system-ui,sans-serif';
var fontReady = null;
function fonts() {
  if (!fontReady) {
    fontReady = (document.fonts && document.fonts.load) ? Promise.race([Promise.all([document.fonts.load('700 40px "IBM Plex Sans Arabic"'), document.fonts.load('400 20px "IBM Plex Sans Arabic"')]), new Promise(function (r) { setTimeout(r, 1500); })]).catch(function () { }) : Promise.resolve();
  }
  return fontReady;
}
function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function weave(g, w, h, strength) {
  var tile = mk(8, 8), tg = tile[1];
  tg.fillStyle = 'rgba(0,0,0,' + (0.10 * strength) + ')'; tg.fillRect(0, 0, 4, 1); tg.fillRect(4, 4, 4, 1);
  tg.fillStyle = 'rgba(255,255,255,' + (0.08 * strength) + ')'; tg.fillRect(0, 4, 1, 4); tg.fillRect(4, 0, 1, 4);
  g.save(); g.fillStyle = g.createPattern(tile[0], 'repeat'); g.fillRect(0, 0, w, h); g.restore();
}
function fitLines(g, text, weight, maxW, maxH, start) {
  var words = String(text).split(/\s+/), px = start;
  for (; px >= 10; px -= 2) {
    g.font = weight + ' ' + px + 'px ' + FONT; var lines = [], cur = '';
    words.forEach(function (w) { var tst = cur ? cur + ' ' + w : w; if (g.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; });
    if (cur) lines.push(cur);
    var ok = lines.every(function (l) { return g.measureText(l).width <= maxW; }) && lines.length * px * 1.25 <= maxH;
    if (ok) return { px: px, lines: lines };
  }
  g.font = weight + ' 10px ' + FONT; return { px: 10, lines: [String(text).slice(0, 18)] };
}
function foilGradient(g, x0, y0, x1, y1, base) {
  var gr = g.createLinearGradient(x0, y0, x1, y1);
  if (base === 'none') return null;
  var b = base || '#d9b25a'; gr.addColorStop(0, b); gr.addColorStop(0.35, '#fff3c9'); gr.addColorStop(0.55, b); gr.addColorStop(1, '#8a6a2a'); return gr;
}
function pattern(g, kind, w, h, ink, accent, rnd) {
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = accent || ink; g.fillStyle = accent || ink; g.lineWidth = Math.max(1, w / 260);
  if (kind === 'rules') { for (var i = 0; i < 3; i++) { var m = w * (0.07 + i * 0.022); g.strokeRect(m, m, w - 2 * m, h - 2 * m); } }
  else if (kind === 'grid') { var s = w / 9; g.globalAlpha = 0.3; for (var x = s; x < w; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (var y = s; y < h; y += s) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }
  else if (kind === 'rays') { g.globalAlpha = 0.28; var cx = w / 2, cy = h * 0.34; for (var a = 0; a < 36; a++) { var ang = a / 36 * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ang) * w * 1.4, cy + Math.sin(ang) * w * 1.4); g.lineTo(cx + Math.cos(ang + 0.07) * w * 1.4, cy + Math.sin(ang + 0.07) * w * 1.4); g.closePath(); g.fill(); } }
  else if (kind === 'strata') { g.globalAlpha = 0.3; for (var j = 0; j < 14; j++) { var yy = h * (0.45 + j * 0.04) + rnd() * 6; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy - 14 - rnd() * 10, w * 0.6, yy + 14 + rnd() * 10, w, yy); g.stroke(); } }
  else if (kind === 'dots') { g.globalAlpha = 0.3; var d = w / 13; for (var r = 0; r < h / d; r++) for (var c = 0; c < 13; c++) { g.beginPath(); g.arc(c * d + (r % 2 ? d / 2 : 0), r * d, d * 0.12, 0, 7); g.fill(); } }
  else if (kind === 'marble') { g.globalAlpha = 0.22; for (var k = 0; k < 26; k++) { g.beginPath(); var px = rnd() * w, py = rnd() * h; g.moveTo(px, py); for (var q = 0; q < 6; q++) { px += (rnd() - 0.5) * w * 0.4; py += (rnd() - 0.5) * h * 0.2; g.lineTo(px, py); } g.stroke(); } }
  g.restore();
}
/* غلاف أمامي: {title, author, cloth, ink, accent, pattern, foil, seed} → canvas */
function paintCover(o) {
  var w = o.w || 360, h = o.h || 504, c = mk(w, h), g = c[1], rnd = seeded(o.seed || hash(o.title));
  g.fillStyle = o.cloth || '#1f4a4d'; g.fillRect(0, 0, w, h);
  var grad = g.createLinearGradient(0, 0, w, h); grad.addColorStop(0, 'rgba(255,255,255,.10)'); grad.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = grad; g.fillRect(0, 0, w, h);
  weave(g, w, h, 1); pattern(g, o.pattern || 'plain', w, h, o.ink || '#f3f0e9', o.accent, rnd);
  var foil = o.foil === 'none' ? null : foilGradient(g, 0, h * 0.2, w, h * 0.6, o.foil);
  g.direction = /[؀-ۿ]/.test(o.title) ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.textBaseline = 'middle';
  var box = fitLines(g, o.title, 700, w * 0.74, h * 0.36, Math.round(w * 0.15));
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 3; g.shadowOffsetY = 1.5; g.fillStyle = foil || o.ink || '#f3f0e9';
  var y0 = h * 0.4 - (box.lines.length - 1) * box.px * 0.62; box.lines.forEach(function (l, i) { g.font = '700 ' + box.px + 'px ' + FONT; g.fillText(l, w / 2, y0 + i * box.px * 1.25); });
  g.shadowColor = 'transparent'; g.fillStyle = foil || o.ink; g.globalAlpha = 0.9; g.fillRect(w * 0.3, h * 0.62, w * 0.4, Math.max(1.5, h / 260)); g.globalAlpha = 1;
  if (o.author) { g.font = '500 ' + Math.round(w * 0.065) + 'px ' + FONT; g.fillStyle = o.ink || '#f3f0e9'; g.globalAlpha = 0.9; g.fillText(o.author, w / 2, h * 0.7, w * 0.8); g.globalAlpha = 1; }
  g.font = '600 ' + Math.round(w * 0.05) + 'px ' + FONT; g.fillStyle = foil || o.ink; g.direction = 'rtl'; g.fillText('كتابي', w / 2, h * 0.92);
  var v = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.9); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return c[0];
}
/* كعب: عنوان رأسي + شرايط فويل */
function paintSpine(o) {
  var w = o.w || 96, h = o.h || 504, c = mk(w, h), g = c[1];
  g.fillStyle = o.cloth || '#1f4a4d'; g.fillRect(0, 0, w, h);
  var grad = g.createLinearGradient(0, 0, w, 0); grad.addColorStop(0, 'rgba(0,0,0,.30)'); grad.addColorStop(0.18, 'rgba(255,255,255,.12)'); grad.addColorStop(0.5, 'rgba(255,255,255,.02)'); grad.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = grad; g.fillRect(0, 0, w, h);
  weave(g, w, h, 1);
  var foil = o.foil === 'none' ? null : foilGradient(g, 0, 0, w, h, o.foil) || o.ink;
  g.fillStyle = foil || o.ink; [0.06, 0.075, 0.925, 0.94].forEach(function (p) { g.fillRect(w * 0.14, h * p, w * 0.72, Math.max(2, h / 220)); });
  g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 2); g.direction = /[؀-ۿ]/.test(o.title) ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.textBaseline = 'middle';
  var avail = h * 0.72, px = Math.round(w * 0.46); g.font = '700 ' + px + 'px ' + FONT; while (g.measureText(o.title).width > avail && px > 9) { px -= 1; g.font = '700 ' + px + 'px ' + FONT; }
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 2; g.shadowOffsetY = 1; g.fillStyle = foil || o.ink; g.fillText(o.title, 0, 0); g.restore();
  return c[0];
}
function paintPlain(color, w, h, kind) { var c = mk(w || 64, h || 64), g = c[1]; g.fillStyle = color; g.fillRect(0, 0, c[0].width, c[0].height); weave(g, c[0].width, c[0].height, kind === 'paper' ? 0.2 : 1); return c[0]; }
/* حواف الصفحات: خطوط رفيعة */
function paintEdge(w, h, paper) {
  var c = mk(w || 64, h || 300), g = c[1], r = seeded(7); g.fillStyle = paper || '#f4efe2'; g.fillRect(0, 0, c[0].width, c[0].height);
  for (var y = 0; y < c[0].height; y += 2) { g.fillStyle = 'rgba(80,60,30,' + (0.05 + r() * 0.1) + ')'; g.fillRect(0, y, c[0].width, 1); }
  return c[0];
}
/* لون متوسط لغلاف (لعمل كعب بنفس اللون). بيرجّع null لو الصورة مش من نفس الموقع (CORS) */
function avgColor(imgEl) {
  try { var c = mk(8, 8), g = c[1]; g.drawImage(imgEl, 0, 0, 8, 8); var d = g.getImageData(0, 0, 8, 8).data, r = 0, gg = 0, b = 0, n = 0; for (var i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } r = r / n | 0; gg = gg / n | 0; b = b / n | 0; return 'rgb(' + r + ',' + gg + ',' + b + ')'; } catch (e) { return null; }
}

/* ======================= مكبّر (عدسة) فوق صفحات القارئ ======================= */
function Lens(wrap, opt) {
  opt = opt || {}; var self = this, R = opt.radius || 90, Z = opt.zoom || 2.2, on = false, x = 0, y = 0, raf = 0;
  var el = document.createElement('div'); el.className = 'lens'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
  var cv = document.createElement('canvas'); cv.width = cv.height = R * 2 * Math.min(2, window.devicePixelRatio || 1); el.appendChild(cv);
  var catcher = document.createElement('div'); catcher.className = 'lens-catch'; catcher.hidden = true;
  wrap.appendChild(catcher); wrap.appendChild(el);
  var g = cv.getContext('2d'), k = cv.width / (R * 2);
  function draw() {
    raf = 0; var wr = wrap.getBoundingClientRect(); g.clearRect(0, 0, cv.width, cv.height);
    g.save(); g.beginPath(); g.arc(cv.width / 2, cv.height / 2, cv.width / 2, 0, 7); g.clip(); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    var cx = wr.left + x, cy = wr.top + y;
    [].forEach.call(wrap.querySelectorAll('.pg canvas'), function (c) {
      if (!c.dataset.done) return; var r = c.getBoundingClientRect(); if (cx + R / Z < r.left || cx - R / Z > r.right || cy + R / Z < r.top || cy - R / Z > r.bottom) return;
      var sx = c.width / r.width, sy = c.height / r.height, vw = (R * 2) / Z, sx0 = (cx - vw / 2 - r.left) * sx, sy0 = (cy - vw / 2 - r.top) * sy;
      try { g.drawImage(c, sx0, sy0, vw * sx, vw * sy, 0, 0, cv.width, cv.height); } catch (e) { }
    });
    g.restore(); void k;
    el.style.transform = 'translate(' + (x - R) + 'px,' + (y - R) + 'px)';
  }
  function sched() { if (!raf) raf = requestAnimationFrame(draw); }
  function move(e) { var wr = wrap.getBoundingClientRect(); x = e.clientX - wr.left; y = e.clientY - wr.top; sched(); }
  catcher.addEventListener('pointermove', move); catcher.addEventListener('pointerdown', function (e) { move(e); catcher.setPointerCapture && catcher.setPointerCapture(e.pointerId); });
  this.toggle = function (v) { on = v == null ? !on : !!v; el.hidden = catcher.hidden = !on; wrap.classList.toggle('lens-on', on); if (on) { var wr = wrap.getBoundingClientRect(); x = wr.width / 2; y = wr.height / 2; sched(); } return on; };
  this.isOn = function () { return on; };
  this.destroy = function () { cancelAnimationFrame(raf); el.remove(); catcher.remove(); };
}

/* ======================= مصباح القراءة (وضع الليل) ======================= */
function Lamp(wrap) {
  var el = document.createElement('div'); el.className = 'lamp'; el.hidden = true; wrap.appendChild(el);
  var raf = 0, x = 0, y = 0, on = false, tx = 0, ty = 0;
  function loop() { raf = 0; x += (tx - x) * 0.22; y += (ty - y) * 0.22; el.style.setProperty('--lx', x + 'px'); el.style.setProperty('--ly', y + 'px'); if (Math.abs(tx - x) + Math.abs(ty - y) > 0.5) raf = requestAnimationFrame(loop); }
  function mv(e) { var r = wrap.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top; if (!raf) raf = requestAnimationFrame(loop); }
  wrap.addEventListener('pointermove', mv, { passive: true });
  this.set = function (v) { on = !!v; el.hidden = !on; if (on) { var r = wrap.getBoundingClientRect(); x = tx = r.width / 2; y = ty = r.height / 2; el.style.setProperty('--lx', x + 'px'); el.style.setProperty('--ly', y + 'px'); } };
  this.destroy = function () { cancelAnimationFrame(raf); wrap.removeEventListener('pointermove', mv); el.remove(); };
}

window.KFX = { Damp: Damp, clamp: clamp, seeded: seeded, hash: hash, faceLight: faceLight, wayBack: wayBack, sound: sound, renderVoice: renderVoice,
  fonts: fonts, paintCover: paintCover, paintSpine: paintSpine, paintPlain: paintPlain, paintEdge: paintEdge, avgColor: avgColor, Lens: Lens, Lamp: Lamp, DEG: DEG };
})();
