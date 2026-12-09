/* كتابي: الرف ثلاثي الأبعاد (الصفحة الرئيسية) + عارض الكتاب 3D (صفحة الكتاب) + إمالة الأغلفة.
   فكرة "صف الكعوب" وحركة "الكتاب بيلف غلافه لقدّام" ولف الكتاب بالإيد والإضاءة من مشروع casebound،
   لكن مبنية بـ CSS 3D عشان تشتغل على أي جهاز من غير WebGL.
   الرف القديم (كعوب بتطلع من تحت وبتترفع لما تقف عليها) لسه موجود كوضع "مسطّح" لو الأنيميشن 3D مقفول. */
(function () {
'use strict';
var D = Math.PI / 180, esc = KU.esc;

/* ================= الرف ================= */
var PALETTE = {
  k0: { cloth: '#1f4a4d', ink: '#f3f0e9', foil: '#d9b25a' }, k1: { cloth: '#6e3640', ink: '#f6efe9', foil: '#e7c47a' }, k2: { cloth: '#b08a45', ink: '#1b1408', foil: 'none' },
  k3: { cloth: '#7c917f', ink: '#0f1a14', foil: 'none' }, k4: { cloth: '#3f5670', ink: '#eef2f6', foil: '#e0c07a' }, k5: { cloth: '#d9cfba', ink: '#241f14', foil: 'none' }
};
var PATTERNS = ['rays', 'rules', 'strata', 'marble', 'dots', 'grid'];
var BASE_W = 560; // عرض المسرح المرجعي

function Shelf(root, o) {
  var self = this, items = o.items, n = items.length, rtl = I18N.dir === 'rtl', sel = -1, hov = -1, dead = false;
  var gap = 4, books = [], flat = !KSet.get('fx3d') || KSet.reduced();
  root.classList.add('s3d'); root.classList.toggle('flat', flat); root.innerHTML = '';
  var stage = document.createElement('div'); stage.className = 's3d-stage';
  var rowEl = document.createElement('div'); rowEl.className = 's3d-row';
  var plank = document.createElement('div'); plank.className = 's3d-plank'; plank.setAttribute('aria-hidden', 'true');
  var light = document.createElement('div'); light.className = 's3d-light'; light.setAttribute('aria-hidden', 'true');
  stage.appendChild(rowEl); stage.appendChild(plank); root.appendChild(stage); root.appendChild(light);

  function mkFace(cls, w, h, node) { var f = document.createElement('div'); f.className = 'f ' + cls; if (node) { node.setAttribute('aria-hidden', 'true'); f.appendChild(node); } return f; }
  function build() {
    rowEl.innerHTML = ''; books = [];
    items.forEach(function (it, i) {
      var pal = PALETTE[it.tone] || PALETTE.k0, W = it.w, H = it.h, Dp = Math.round(Math.max(104, Math.min(160, H * 0.62)));
      var b = document.createElement('div'); b.className = 'b3'; b.setAttribute('role', 'button'); b.tabIndex = i === 0 ? 0 : -1; b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', it.label); b.dataset.i = i;
      b.style.cssText = '--W:' + W + 'px;--H:' + H + 'px;--D:' + Dp + 'px;--i:' + i;
      var inn = document.createElement('div'); inn.className = 'b3-in';
      var spineCv = KFX.paintSpine({ title: it.label, cloth: pal.cloth, ink: pal.ink, foil: pal.foil, w: Math.max(48, W * 2), h: Math.round(H * 2) });
      var coverCv = KFX.paintCover({ title: it.label, cloth: pal.cloth, ink: pal.ink, foil: pal.foil, pattern: PATTERNS[i % PATTERNS.length], accent: pal.ink, seed: KFX.hash(it.cat + i), w: 300, h: Math.round(300 * H / Dp) });
      var backCv = KFX.paintPlain(pal.cloth, 64, 64), edgeCv = KFX.paintEdge(32, 160), edgeCv2 = KFX.paintEdge(160, 32, '#efe8d6');
      var faces = { spine: mkFace('spine', W, H, spineCv), cover: mkFace('cover', Dp, H, coverCv), back: mkFace('back', Dp, H, backCv), fore: mkFace('fore', W, H, edgeCv), head: mkFace('head', W, Dp, edgeCv2), tail: mkFace('tail', W, Dp, edgeCv2.cloneNode ? null : null) };
      faces.tail.style.background = '#cfc6b0';
      ['spine', 'cover', 'back', 'fore', 'head', 'tail'].forEach(function (k) { var f = faces[k]; f.style.setProperty('--dk', '0'); inn.appendChild(f); });
      var shadow = document.createElement('i'); shadow.className = 'b3-shadow'; b.appendChild(shadow);
      b.appendChild(inn); rowEl.appendChild(b);
      var lab = document.createElement('span'); lab.className = 'b3-lab'; lab.textContent = it.label; b.appendChild(lab); // نص للقارئات + الوضع المسطّح
      books.push({ el: b, inn: inn, faces: faces, W: W, H: H, D: Dp, ry: 0 });
    });
  }
  var MAP = { spine: 'front', fore: 'back', cover: 'spine', back: 'fore', head: 'head', tail: 'tail' };
  function dk(v) { return Math.max(0, Math.min(0.55, 1 - v)); }
  function shade(bk, yaw) { var l = KFX.faceLight(yaw, 0, 0); Object.keys(bk.faces).forEach(function (k) { bk.faces[k].style.setProperty('--dk', dk(l[MAP[k]]).toFixed(3)); }); }
  var sgn = rtl ? 1 : -1; root.style.setProperty('--sgn', sgn);

  /* الأماكن: x لمركز كل كتاب (بالترتيب البصري) */
  function layout() {
    var total = 0, order = [], k;
    for (k = 0; k < n; k++) order.push(rtl ? n - 1 - k : k); // الترتيب من الشمال لليمين
    var extra = sel > -1 ? (books[sel].D - books[sel].W) / 2 : 0, xs = new Array(n), cursor = 0, selV = sel > -1 ? order.indexOf(sel) : -1;
    order.forEach(function (idx, v) { total += books[idx].W + (v ? gap : 0); });
    total += sel > -1 ? extra * 2 : 0; cursor = -total / 2;
    order.forEach(function (idx, v) {
      var bk = books[idx], w = bk.W; if (v === selV) { cursor += extra; }
      xs[idx] = cursor + w / 2; cursor += w + gap; if (v === selV) { cursor += extra; }
    });
    books.forEach(function (bk, i) {
      var on = i === sel, hv = i === hov && !on;
      bk.el.style.setProperty('--x', xs[i].toFixed(1) + 'px'); bk.el.classList.toggle('sel', on); bk.el.classList.toggle('hov', hv);
      bk.el.setAttribute('aria-pressed', on ? 'true' : 'false');
      bk.el.style.setProperty('--ry', (on ? 90 * sgn : 0) + 'deg'); bk.el.style.setProperty('--z', on ? '96px' : (hv ? '18px' : '0px')); bk.el.style.setProperty('--ly', on ? '-6px' : (hv ? '-14px' : '0px'));
      shade(bk, on ? 90 * sgn : 0);
    });
  }
  function fit() { var w = root.clientWidth || BASE_W, k = Math.min(1.12, Math.max(0.5, w / BASE_W)); stage.style.setProperty('--k', k.toFixed(3)); root.style.height = Math.round(270 * k + 78) + 'px'; }

  function select(i, silent) {
    if (i === sel) return; sel = i; layout();
    books.forEach(function (bk, k) { bk.el.tabIndex = (sel > -1 ? k === sel : k === 0) ? 0 : -1; });
    if (!silent && o.onSelect) o.onSelect(sel > -1 ? items[sel] : null, sel);
    if (sel > -1 && !flat && KFX.sound.unlocked) KFX.sound.grab();
  }
  /* تفاعل */
  root.addEventListener('click', function (e) {
    if (drag.moved) { drag.moved = false; return; }
    var b = e.target.closest('.b3'); if (!b) { return; } var i = +b.dataset.i;
    if (i === sel) { if (o.onPick) o.onPick(items[i], i); } else select(i);
  });
  root.addEventListener('keydown', function (e) {
    var b = e.target.closest('.b3'); if (!b) return; var i = +b.dataset.i, vis = rtl ? -1 : 1, ni = -1;
    if (e.key === 'ArrowRight') ni = i + (rtl ? -1 : 1); else if (e.key === 'ArrowLeft') ni = i + (rtl ? 1 : -1);
    else if (e.key === 'Home') ni = 0; else if (e.key === 'End') ni = n - 1;
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (i === sel) { if (o.onPick) o.onPick(items[i], i); } else select(i); return; }
    else if (e.key === 'Escape') { select(-1); return; }
    void vis; if (ni > -1) { e.preventDefault(); ni = Math.max(0, Math.min(n - 1, ni)); select(ni); books[ni].el.focus(); }
  });
  root.addEventListener('pointerover', function (e) { if (e.pointerType === 'touch') return; var b = e.target.closest('.b3'); var i = b ? +b.dataset.i : -1; if (i !== hov) { hov = i; layout(); } });
  root.addEventListener('pointerleave', function () { if (hov !== -1) { hov = -1; layout(); } });

  /* إمالة الصف + بقعة الضوء مع الماوس (حركة ناعمة من غير ارتداد) */
  var rx = new KFX.Damp(0, 0.35), ry = new KFX.Damp(0, 0.35), lx = new KFX.Damp(50, 0.2), ly = new KFX.Damp(40, 0.2), raf = 0, last = 0;
  function frame(ts) {
    raf = 0; var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    rowEl.style.setProperty('--rx', rx.step(dt).toFixed(3) + 'deg'); rowEl.style.setProperty('--rY', ry.step(dt).toFixed(3) + 'deg');
    light.style.setProperty('--lx', lx.step(dt).toFixed(2) + '%'); light.style.setProperty('--ly', ly.step(dt).toFixed(2) + '%');
    if (!(rx.settled() && ry.settled() && lx.settled() && ly.settled())) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  root.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' || flat) return; var r = root.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    ry.t = (px - 0.5) * 10; rx.t = -(py - 0.5) * 5; lx.t = px * 100; ly.t = py * 100; kick();
  });
  root.addEventListener('pointerleave', function () { rx.t = 0; ry.t = 0; lx.t = 50; ly.t = 40; kick(); });

  /* لف الكتاب المختار بالإيد (سحب أفقي) وبيرجّع لوشه */
  var drag = { on: false, x0: 0, base: 0, cur: 0, moved: false, bk: null, vel: 0, lastX: 0, lastT: 0 };
  root.addEventListener('pointerdown', function (e) {
    if (flat || e.button > 0) return; var b = e.target.closest('.b3.sel'); if (!b) return;
    drag.on = true; drag.bk = books[+b.dataset.i]; drag.x0 = e.clientX; drag.base = 90 * sgn; drag.cur = drag.base; drag.moved = false; drag.vel = 0; drag.lastX = e.clientX; drag.lastT = performance.now();
    drag.bk.el.classList.add('dragging'); try { b.setPointerCapture(e.pointerId); } catch (x) { }
  });
  root.addEventListener('pointermove', function (e) {
    if (!drag.on) return; var dx = e.clientX - drag.x0; if (Math.abs(dx) > 4) drag.moved = true; if (!drag.moved) return;
    var k = parseFloat(stage.style.getPropertyValue('--k')) || 1;
    drag.cur = drag.base + (dx / (1.5 * drag.bk.D * k)) * 360; var now = performance.now(); drag.vel = (e.clientX - drag.lastX) / Math.max(1, now - drag.lastT); drag.lastX = e.clientX; drag.lastT = now;
    drag.bk.el.style.setProperty('--ry', drag.cur.toFixed(1) + 'deg'); shade(drag.bk, drag.cur);
  });
  function release() {
    if (!drag.on) return; drag.on = false; var bk = drag.bk; bk.el.classList.remove('dragging');
    if (drag.moved) {
      var turns = (drag.cur - drag.base + drag.vel * 120) / 360, wb = KFX.wayBack(turns), end = drag.base + Math.round(turns) * 360;
      bk.el.style.setProperty('--dur', wb.ms + 'ms'); bk.el.style.setProperty('--ry', end + 'deg'); shade(bk, drag.base);
      if (KFX.sound.unlocked) KFX.sound.thud(0.3);
      setTimeout(function () { bk.el.style.removeProperty('--dur'); if (bk.el.classList.contains('sel')) { bk.el.classList.add('snap'); bk.el.style.setProperty('--ry', drag.base + 'deg'); void bk.el.offsetWidth; bk.el.classList.remove('snap'); } }, wb.ms + 60);
    }
    setTimeout(function () { drag.moved = false; }, 30);
  }
  root.addEventListener('pointerup', release); root.addEventListener('pointercancel', release);

  build(); fit(); layout();
  var ro = window.ResizeObserver ? new ResizeObserver(fit) : null; if (ro) ro.observe(root); else window.addEventListener('resize', fit);
  this.select = select; this.index = function () { return sel; };
  this.destroy = function () { dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); else window.removeEventListener('resize', fit); root.innerHTML = ''; root.classList.remove('s3d', 'flat'); };
}

/* ================= عارض الكتاب 3D ================= */
function Book3D(root, o) {
  var self = this, W = o.width || 230, H = Math.round(W * 1.42), T = Math.max(20, Math.min(56, 16 + (o.pages || 200) * 0.06)), rtlBook = !!o.rtl;
  var rest = { yaw: rtlBook ? -26 : 26, pitch: 8 }, yaw = new KFX.Damp(rest.yaw, 0.28), pitch = new KFX.Damp(rest.pitch, 0.28), lightX = new KFX.Damp(30, 0.2), lightY = new KFX.Damp(25, 0.2);
  var flat = !KSet.get('fx3d') || KSet.reduced();
  root.classList.add('v3d'); root.classList.toggle('flat', flat); root.classList.toggle('rtlb', rtlBook); root.innerHTML = '';
  root.style.setProperty('--cw', W + 'px'); root.style.setProperty('--ch', H + 'px'); root.style.setProperty('--ct', T + 'px');
  var stage = document.createElement('div'); stage.className = 'v3d-stage'; var book = document.createElement('div'); book.className = 'v3d-book';
  function face(cls, node) { var f = document.createElement('div'); f.className = 'f ' + cls; if (node) f.appendChild(node); f.style.setProperty('--dk', '0'); book.appendChild(f); return f; }
  var front = face('front'), back = face('back', KFX.paintPlain(o.cloth || '#1f4a4d', 64, 64)), spine, fore = face('fore', KFX.paintEdge(32, 160)), head = face('head', KFX.paintEdge(160, 32, '#efe8d6')), tail = face('tail', KFX.paintEdge(160, 32, '#e6dfcb'));
  var im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.draggable = false; if (o.alt) im.dataset.alt = o.alt; im.src = o.cover; front.appendChild(im);
  var gloss = document.createElement('i'); gloss.className = 'gloss'; front.appendChild(gloss);
  var fx = document.createElement('div'); fx.className = 'fxl'; fx.innerHTML = '<i class="scan"></i><i class="chroma"></i><i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i>'; front.appendChild(fx);
  var sh = document.createElement('i'); sh.className = 'v3d-shadow';
  stage.appendChild(book); stage.appendChild(sh); root.appendChild(stage);
  function paintSpineFace(color) {
    var cv = KFX.paintSpine({ title: o.title, cloth: color || o.cloth || '#1f4a4d', ink: o.ink || '#f3f0e9', foil: o.foil || '#d9b25a', w: Math.max(40, T * 2), h: H * 2 });
    if (!spine) spine = face('spine', cv); else { spine.innerHTML = ''; spine.appendChild(cv); }
  }
  KFX.fonts().then(function () { paintSpineFace(); });
  im.addEventListener('load', function () { var c = KFX.avgColor(im); if (c) { paintSpineFace(c); back.innerHTML = ''; back.appendChild(KFX.paintPlain(c, 64, 64)); } });

  function lightFaces(y, p) { var l = KFX.faceLight(y, p, 0); function dk(v) { return Math.max(0, Math.min(0.6, 1 - v)).toFixed(3); } front.style.setProperty('--dk', dk(l.front)); back.style.setProperty('--dk', dk(l.back)); if (spine) spine.style.setProperty('--dk', dk(rtlBook ? l.fore : l.spine)); fore.style.setProperty('--dk', dk(rtlBook ? l.spine : l.fore)); head.style.setProperty('--dk', dk(l.head)); tail.style.setProperty('--dk', dk(l.tail)); }
  var raf = 0, last = 0, dragging = false, coasting = false;
  function draw(ts) {
    raf = 0; var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; var y = yaw.step(dt), p = pitch.step(dt);
    book.style.transform = 'rotateX(' + p.toFixed(2) + 'deg) rotateY(' + y.toFixed(2) + 'deg)'; lightFaces(y, p);
    gloss.style.setProperty('--gx', lightX.step(dt).toFixed(1) + '%'); gloss.style.setProperty('--gy', lightY.step(dt).toFixed(1) + '%');
    sh.style.setProperty('--sy', (y / 40).toFixed(3));
    if (!(yaw.settled() && pitch.settled() && lightX.settled() && lightY.settled()) || dragging) raf = requestAnimationFrame(draw);
  }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(draw); } }
  if (!flat) {
    root.addEventListener('pointermove', function (e) {
      if (dragging) return; if (e.pointerType === 'touch') return; var r = root.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      yaw.t = rest.yaw + (px - 0.5) * 16; pitch.t = rest.pitch - (py - 0.5) * 10; lightX.t = px * 100; lightY.t = py * 100; kick();
    });
    root.addEventListener('pointerleave', function () { if (dragging) return; yaw.t = rest.yaw; pitch.t = rest.pitch; lightX.t = 30; lightY.t = 25; kick(); });
    var x0 = 0, y0 = rest.yaw, vel = 0, lx = 0, lt = 0, moved = false;
    root.addEventListener('pointerdown', function (e) { if (e.button > 0) return; dragging = true; moved = false; x0 = e.clientX; y0 = yaw.v; lx = e.clientX; lt = performance.now(); vel = 0; yaw.vel = 0; root.classList.add('grab'); try { root.setPointerCapture(e.pointerId); } catch (x) { } kick(); });
    root.addEventListener('pointermove', function (e) {
      if (!dragging) return; var dx = e.clientX - x0; if (Math.abs(dx) > 3) moved = true; if (!moved) return;
      var turns = dx / (1.5 * W); yaw.v = yaw.t = y0 + turns * 360; var now = performance.now(); vel = (e.clientX - lx) / Math.max(1, now - lt); lx = e.clientX; lt = now; kick();
    });
    function up() { if (!dragging) return; dragging = false; root.classList.remove('grab'); if (!moved) { return; } var cur = yaw.v + vel * 140, turns = (cur - rest.yaw) / 360, wb = KFX.wayBack(turns); yaw.time = wb.ms / 1000 * 0.45; yaw.t = rest.yaw + Math.round(turns) * 360; if (KFX.sound.unlocked) KFX.sound.thud(0.25); kick(); setTimeout(function () { var r = ((yaw.v - rest.yaw) % 360 + 360) % 360; if (r > 180) r -= 360; yaw.v = yaw.t = rest.yaw + r; yaw.time = 0.28; }, wb.ms + 400); }
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  } else { book.style.transform = 'rotateY(' + (rtlBook ? -10 : 10) + 'deg)'; }
  kick();
  this.fx = function (kind) { root.dataset.fx = kind || ''; };
  this.setCover = function (u) { if (u) im.src = u; };
  this.destroy = function () { cancelAnimationFrame(raf); root.innerHTML = ''; root.classList.remove('v3d', 'flat', 'grab'); };
}

/* ================= إمالة الأغلفة في الشبكات (hover) ================= */
var tiltEl = null;
function tiltReset() { if (tiltEl) { tiltEl.style.removeProperty('--tx'); tiltEl.style.removeProperty('--ty'); tiltEl = null; } }
document.addEventListener('pointermove', function (e) {
  if (e.pointerType === 'touch' || !window.KSet || !KSet.get('fx3d') || KSet.reduced()) return;
  var c = e.target.closest && e.target.closest('.card .cover'); if (!c) { tiltReset(); return; }
  tiltEl = c; var r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
  c.style.setProperty('--ty', ((px - 0.5) * 14).toFixed(1) + 'deg'); c.style.setProperty('--tx', (-(py - 0.5) * 12).toFixed(1) + 'deg'); c.style.setProperty('--mx', (px * 100).toFixed(0) + '%'); c.style.setProperty('--my', (py * 100).toFixed(0) + '%');
}, { passive: true });
document.addEventListener('pointerleave', tiltReset, true);

window.KShelf = { Shelf: Shelf, Book3D: Book3D, PALETTE: PALETTE };
})();
