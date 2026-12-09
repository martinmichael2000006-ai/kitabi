/* كتابي: قارئ الكتب PDF. قلب صفحات (StPageFlip + pdf.js)، استماع صوتي (تحدد منين يبدأ + مؤقت نوم + إعدادات)،
   تظليل بألوان، مكبّر، مصباح قراءة، صوت ورق، وشريط يفتكر آخر صفحة.
   إصلاحات: القلب للخلف مبقاش بيهنّج (مؤثرات الدمج بتتقفل وقت الحركة + الصفحات بتتجهّز قبل ما توصلها)،
   وفي الموبايل الكتاب مبقاش بيختفي ويظهر (بنتجاهل تغيّر الارتفاع الناتج عن شريط المتصفح). */
(function () {
'use strict';
var U = window.KU, $ = U.$, esc = U.esc;
var libs = null;
function loadScript(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('load ' + src)); }; document.head.appendChild(s); }); }
function loadLibs() {
  if (!libs) libs = Promise.all([loadScript('lib/pdf.min.js'), loadScript('lib/page-flip.browser.js')]).then(function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; }).catch(function (e) { libs = null; throw e; });
  return libs;
}
var COLORS = ['#ffe45e', '#8fe388', '#ff9ecb', '#8ecbff'];
var cur = null;
var MOBILE = matchMedia('(max-width:760px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

/* ======================= الاستماع ======================= */
function setListenUI(S) {
  var on = !!S.tts, b = $('rlisten'), p = $('rplay');
  if (b) { b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = t(on ? 'rd.listening' : 'rd.listen'); }
  if (p) { p.innerHTML = U.icon(on ? 'pause' : 'play') + '<span>' + esc(t(on ? 'rd.pause' : 'rd.play')) + '</span>'; }
  if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = on ? 'playing' : 'paused'; } catch (e) { } }
}
function stopTTS(S, keepTimer) {
  S = S || cur; if (!S) return; S.tts = false; S.ttsTok = (S.ttsTok || 0) + 1; try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { }
  if (!keepTimer) clearSleep(S); setListenUI(S); info(S, '');
}
function info(S, txt) { var e = $('rinfo'); if (e) e.textContent = txt || ''; void S; }
function pageText(S, i) {
  if (S.texts[i] != null) return Promise.resolve(S.texts[i]);
  return S.pdf.getPage(i + 1).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
    var s = tc.items.map(function (x) { return x.str; }).join(' ').replace(/\s+/g, ' ').trim(); S.texts[i] = s; return s;
  }).catch(function () { return ''; });
}
/* تقسيم لجمل قصيرة (من غير lookbehind عشان سفاري القديم) */
function chunks(text, from) {
  var out = [], re = /[^.!?؟…]+[.!?؟…]*\s*/g, m, cur_ = '', start = from || 0, curStart = start, pos;
  var s = text.slice(start);
  while ((m = re.exec(s))) {
    pos = start + m.index; var part = m[0];
    if (!cur_) curStart = pos;
    if ((cur_ + part).length > 170 && cur_) { out.push({ text: cur_.trim(), start: curStart }); cur_ = part; curStart = pos; } else cur_ += part;
    while (cur_.length > 230) { var cut = cur_.lastIndexOf(' ', 170); if (cut < 40) cut = 170; out.push({ text: cur_.slice(0, cut).trim(), start: curStart }); curStart += cut; cur_ = cur_.slice(cut); }
  }
  if (cur_.trim()) out.push({ text: cur_.trim(), start: curStart });
  return out.filter(function (c) { return c.text; });
}
function voiceFor(lang) {
  var vs = []; try { vs = speechSynthesis.getVoices() || []; } catch (e) { }
  var pre = lang.slice(0, 2), saved = KSet.get(pre === 'ar' ? 'ttsVoiceAr' : 'ttsVoiceEn');
  var sv = saved && vs.filter(function (v) { return v.voiceURI === saved; })[0]; if (sv) return sv;
  return vs.filter(function (v) { return v.lang && v.lang.toLowerCase().indexOf(lang.toLowerCase()) === 0; })[0] || vs.filter(function (v) { return v.lang && v.lang.toLowerCase().indexOf(pre) === 0; })[0] || null;
}
function visiblePages(S) { return S.z.portrait ? [S.cur] : (S.cur === 0 ? [0] : [S.cur, S.cur + 1]); }
/* ابدأ القراءة من صفحة i وموضع حرف off جواها */
function speakAt(S, i, off, token) {
  if (!S.tts || S.dead || token !== S.ttsTok) return;
  if (i >= S.n) { finishTTS(S); return; }
  pageText(S, i).then(function (text) {
    if (!S.tts || S.dead || token !== S.ttsTok) return;
    if (KSet.get('ttsAutoFlip') && visiblePages(S).indexOf(i) < 0) S.flip.flip(i);
    if (!text) { S.sleepPageEnd && endOfPageStop(S); return speakAt(S, i + 1, 0, token); }
    var lang = (text.match(/[؀-ۿ]/g) || []).length > text.length * 0.3 ? 'ar-SA' : 'en-US', parts = chunks(text, off || 0), k = 0;
    if (!parts.length) { return speakAt(S, i + 1, 0, token); }
    S.pos = { page: i, off: off || 0 };
    var next = function () {
      if (!S.tts || S.dead || token !== S.ttsTok) return;
      if (k >= parts.length) { if (S.sleepPageEnd) { endOfPageStop(S); return; } return speakAt(S, i + 1, 0, token); }
      var c = parts[k++]; S.pos = { page: i, off: c.start };
      info(S, t('rd.reading', { p: i + 1, n: S.n }));
      var u = new SpeechSynthesisUtterance(c.text); u.lang = lang; u.rate = +KSet.get('ttsRate') || 1; u.pitch = +KSet.get('ttsPitch') || 1; var v = voiceFor(lang); if (v) u.voice = v;
      if (S.sleep && S.sleep.endAt) { var left = S.sleep.endAt - Date.now(); if (left < 20000) u.volume = Math.max(0.25, left / 20000); }
      u.onend = next; u.onerror = function (e) { if (e && (e.error === 'canceled' || e.error === 'interrupted')) return; next(); };
      speechSynthesis.speak(u);
    };
    next();
  });
}
function startTTS(S, page, off) {
  if (!('speechSynthesis' in window)) { U.toast(t('rd.noTts'), { kind: 'err' }); return; }
  try { speechSynthesis.cancel(); } catch (e) { }
  S.tts = true; S.ttsTok = (S.ttsTok || 0) + 1; setListenUI(S); S.sleepPageEnd = S.sleep && S.sleep.mode === 'page';
  speakAt(S, Math.max(0, Math.min(S.n - 1, page)), off || 0, S.ttsTok);
}
function restartHere(S) { if (!S.tts) return; var p = S.pos || { page: S.cur || 0, off: 0 }; startTTS(S, p.page, p.off); }
function finishTTS(S) { stopTTS(S); U.toast(t('rd.endBook')); }
function toggleTTS(S) {
  if (S.tts) { stopTTS(S, true); return; }
  var p = S.pos && S.pos.page === S.cur ? S.pos : { page: S.cur || 0, off: 0 };
  startTTS(S, p.page, p.off);
}
function skipPage(S, d) { var p = Math.max(0, Math.min(S.n - 1, (S.pos ? S.pos.page : S.cur || 0) + d)); if (S.tts) startTTS(S, p, 0); else { S.pos = { page: p, off: 0 }; S.flip.flip(p); } }

/* ---------- مؤقت النوم ---------- */
function clearSleep(S) { if (S.sleepT) clearInterval(S.sleepT); S.sleepT = 0; S.sleep = null; S.sleepPageEnd = false; var l = $('rtleft'); if (l) { l.hidden = true; } var sel = $('rtimer'); if (sel) sel.value = ''; var c = $('rtimerc'); if (c) c.value = ''; }
function fmt(ms) { var s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); s = s % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
function setSleep(S, v) {
  clearSleep(S); if (!v) return; if (v === 'page') { S.sleep = { mode: 'page' }; S.sleepPageEnd = true; showLeft(S, t('rd.endOfPage')); U.toast(t('rd.timerSet', { x: t('rd.endOfPage') })); return; }
  var mins = +v; if (!(mins >= 1 && mins <= 480)) return;
  S.sleep = { mode: 'time', endAt: Date.now() + mins * 60000 };
  showLeft(S, fmt(mins * 60000)); U.toast(t('rd.timerSet', { x: tn('count.minutes', mins) }));
  S.sleepT = setInterval(function () {
    if (S.dead) return clearSleep(S); var left = S.sleep.endAt - Date.now();
    if (left <= 0) { stopTTS(S); U.toast(t('rd.timerDone')); return; }
    showLeft(S, fmt(left));
  }, 1000);
}
function showLeft(S, txt) { var l = $('rtleft'); if (!l) return; l.hidden = false; l.querySelector('b').textContent = txt; void S; }
function endOfPageStop(S) { stopTTS(S); U.toast(t('rd.timerDone')); }

/* ---------- اختيار نقطة البدء من النص ---------- */
function snippetAt(x, y) {
  var r = null;
  if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(x, y);
  else if (document.caretPositionFromPoint) { var p = document.caretPositionFromPoint(x, y); if (p) { r = document.createRange(); r.setStart(p.offsetNode, p.offset); } }
  if (!r || !r.startContainer) return null;
  var tl = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode).closest('.tl'); if (!tl) return null;
  var walker = document.createTreeWalker(tl, NodeFilter.SHOW_TEXT), n, acc = '', started = false;
  while ((n = walker.nextNode())) {
    if (n === r.startContainer) { acc += n.textContent.slice(r.startOffset); started = true; } else if (started) acc += ' ' + n.textContent;
    if (acc.length > 70) break;
  }
  return { text: acc.replace(/\s+/g, ' ').trim(), pg: +tl.closest('.pg').dataset.p - 1 };
}
function pickStart(S, x, y) {
  var s = snippetAt(x, y); if (!s || !s.text) return false;
  pageText(S, s.pg).then(function (full) {
    var off = full.indexOf(s.text.slice(0, 40)); if (off < 0) off = full.indexOf(s.text.slice(0, 18)); if (off < 0) off = 0;
    startTTS(S, s.pg, off); setPick(S, false); U.toast(t('rd.startedHere'));
  });
  return true;
}
function setPick(S, on) {
  S.pick = !!on; var w = $('rwrap'), b = $('rpick'); if (w) w.classList.toggle('pick-on', S.pick); if (b) b.setAttribute('aria-pressed', S.pick);
  if (S.pick) { if (S.hlOn) $('rhl').click(); U.toast(t('rd.pickHint'), { ms: 4500 }); }
}

/* ======================= التحميل والبناء ======================= */
function destroy() {
  if (!cur) return; var S = cur; S.dead = true; stopTTS(S); if (S.saveT) { clearTimeout(S.saveT); saveProg(S, true); }
  window.removeEventListener('resize', S.onResize); window.removeEventListener('orientationchange', S.onOrient); document.removeEventListener('fullscreenchange', S.onResize); document.removeEventListener('keydown', S.onKey); document.removeEventListener('selectionchange', S.onSel);
  try { S.lens && S.lens.destroy(); S.lamp && S.lamp.destroy(); } catch (e) { }
  try { S.flip && S.flip.destroy(); } catch (e) { } try { S.pdf && S.pdf.destroy(); } catch (e) { }
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; ['play', 'pause', 'nexttrack', 'previoustrack'].forEach(function (a) { navigator.mediaSession.setActionHandler(a, null); }); } catch (e) { } }
  cur = null;
}
function fallback(root, id, msg) {
  var b = KBK.free(id);
  root.innerHTML = '<section class="sec rd"><div class="wrap"><a class="note" href="#library">← ' + esc(t('nav.library')) + '</a><h1>' + esc(b ? KBK.freeTitle(id) : t('rd.book')) + '</h1><p class="empty">' + esc(msg) + '</p>' + (b ? '<a class="btn" href="' + esc(b[7]) + '" target="_blank" rel="noopener noreferrer">' + esc(t('rd.openPdf')) + '</a>' : '') + '</div></section>';
}

function page(id) {
  destroy(); id = +id;
  var view = $('view'); view.innerHTML = '<div id="read-root"></div>'; var root = $('read-root'); view.classList.remove('pagefade'); void view.offsetWidth; view.classList.add('pagefade');
  var b = KBK.free(id);
  if (!b || !KBK.readable(id)) { fallback(root, id, t('rd.notAvail')); return null; }
  var title = KBK.freeTitle(id), lang = KBK.freeLang(id);
  var S = cur = { dead: false, rendered: {}, busy: false, queue: [], id: id, b: b, hl: {}, hlOn: false, color: COLORS[0], texts: {}, tts: false, rated: false, lang: lang, rtlBook: lang === 'ar', flipping: false };
  S.vh = window.innerHeight;
  var sw = COLORS.map(function (c, i) { return '<button type="button" class="sw' + (i ? '' : ' on') + '" data-c="' + c + '" style="--c:' + c + '" aria-label="' + esc(t('rd.hlColor', { n: i + 1 })) + '"></button>'; }).join('');
  var timers = [['', t('rd.timerOff')], ['5', '5'], ['10', '10'], ['15', '15'], ['30', '30'], ['45', '45'], ['60', '60'], ['page', t('rd.endOfPage')]];
  root.innerHTML = '<section class="sec rd"><div class="wrap"><a class="note" href="#book/' + id + '">← ' + esc(t('rd.backBook')) + '</a><div class="bar2"><h1 dir="auto">' + esc(title) + ' <small class="muted">· ' + esc(KBK.freeAuthor(id)) + '</small></h1>' +
    '<button type="button" class="btn g sm" id="rprev" aria-label="' + esc(t('rd.prev')) + '">' + esc(t('rd.prev')) + '</button><span class="pg-i"><input id="rin" inputmode="numeric" aria-label="' + esc(t('rd.pageNo')) + '"> / <span id="rtot">…</span></span><button type="button" class="btn g sm" id="rnext" aria-label="' + esc(t('rd.next')) + '">' + esc(t('rd.next')) + '</button>' +
    '<button type="button" class="btn g sm" id="rfs">' + esc(t('rd.fullscreen')) + '</button><button type="button" class="btn g sm" data-share="f' + id + '" data-title="' + esc(title) + '">' + U.icon('share') + '</button><a class="btn g sm" href="' + esc(b[7]) + '" target="_blank" rel="noopener noreferrer" download>' + esc(t('rd.download')) + '</a></div>' +
    '<div class="bar3" role="toolbar" aria-label="' + esc(t('rd.tools')) + '"><div class="grp"><button type="button" class="btn g sm" id="rlisten" aria-pressed="false" aria-expanded="false" aria-controls="raudio">' + U.icon('headphones') + '<span>' + esc(t('rd.listen')) + '</span></button>' +
    '<button type="button" class="btn g sm" id="rhl" aria-pressed="false">' + U.icon('pen') + '<span>' + esc(t('rd.highlight')) + '</span></button><button type="button" class="btn g sm" id="rlens" aria-pressed="false" title="L">' + U.icon('lens') + '<span>' + esc(t('rd.lens')) + '</span></button>' +
    '<button type="button" class="btn g sm" id="rgear" aria-label="' + esc(t('settings.title')) + '" title="' + esc(t('settings.title')) + '">' + U.icon('gear') + '<span>' + esc(t('settings.title')) + '</span></button></div>' +
    '<span class="swatches" id="rsw" hidden>' + sw + '<label class="sw custom" title="' + esc(t('rd.otherColor')) + '"><input type="color" id="rcol" value="#ffb347" aria-label="' + esc(t('rd.otherColor')) + '"></label><button type="button" class="btn g sm" id="rerase" aria-pressed="false">' + esc(t('rd.eraser')) + '</button></span></div>' +
    '<div class="raudio" id="raudio" hidden><div class="row"><button type="button" class="btn sm" id="rplay"></button><button type="button" class="btn g sm ic" id="rsp" aria-label="' + esc(t('rd.prevPage')) + '">‹</button><button type="button" class="btn g sm ic" id="rsn" aria-label="' + esc(t('rd.nextPage')) + '">›</button><span class="muted" id="rinfo" aria-live="polite"></span></div>' +
    '<div class="rgrid"><div><b>' + esc(t('rd.startFrom')) + '</b><div class="row"><button type="button" class="btn g sm" id="rhere">' + esc(t('rd.fromHere')) + '</button><button type="button" class="btn g sm" id="rbegin">' + esc(t('rd.fromBegin')) + '</button><button type="button" class="btn g sm" id="rpick" aria-pressed="false">' + U.icon('chev') + esc(t('rd.fromText')) + '</button></div>' +
    '<label class="rpage">' + esc(t('rd.fromPage')) + ' <input id="rfrom" type="number" min="1" inputmode="numeric" aria-label="' + esc(t('rd.fromPage')) + '"><button type="button" class="btn g sm" id="rgofrom">' + esc(t('rd.go')) + '</button></label></div>' +
    '<div><b>' + U.icon('timer') + esc(t('rd.sleepTimer')) + '</b><div class="row"><select id="rtimer" aria-label="' + esc(t('rd.sleepTimer')) + '">' + timers.map(function (x) { return '<option value="' + x[0] + '">' + esc(x[0] && x[0] !== 'page' ? tn('count.minutes', +x[0]) : x[1]) + '</option>'; }).join('') + '</select><input id="rtimerc" type="number" min="1" max="480" inputmode="numeric" placeholder="' + esc(t('rd.customMin')) + '" aria-label="' + esc(t('rd.customMin')) + '" style="width:9ch"><button type="button" class="btn g sm" id="rtset">' + esc(t('rd.set')) + '</button></div><p id="rtleft" class="rtleft" hidden>' + U.icon('timer') + ' <b></b> <button type="button" class="linkbtn" id="rtcancel">' + esc(t('common.cancel')) + '</button></p></div></div></div>' +
    '<div class="flipwrap" id="rwrap"><div class="ld" id="rld"><div class="openbook" aria-hidden="true"><i class="ob-cover"></i><i class="ob-pg p1"></i><i class="ob-pg p2"></i></div><b>' + esc(t('rd.opening')) + '</b><div class="barx"><i id="rbar"></i></div></div><div class="flip" id="rflip"></div><div class="ribbon" id="rribbon" hidden><i></i><span id="rrtx"></span></div></div>' +
    '<p class="hint" id="rhint">' + esc(t('rd.hint')) + '</p><div class="rv-host" id="rrev"></div></div></section>';
  setListenUI(S);
  loadLibs().then(function () {
    if (S.dead) return;
    var task = window.pdfjsLib.getDocument({ url: b[7], isEvalSupported: false });
    task.onProgress = function (p) { if (p.total && $('rbar')) $('rbar').style.width = Math.min(100, p.loaded / p.total * 100) + '%'; };
    return task.promise;
  }).then(function (pdf) {
    if (S.dead || !pdf) { pdf && pdf.destroy(); return; }
    S.pdf = pdf;
    var ud = Promise.all([KSO.UD.get('prog:' + S.id), KSO.UD.get('hl:' + S.id), KSO.UD.get('rated:' + S.id)]);
    return Promise.all([pdf.getPage(1), ud]).then(function (r) {
      if (S.dead) return; S.vp = r[0].getViewport({ scale: 1 });
      var pr = r[1][0]; S.start = pr && pr.p > 0 && pr.p < pdf.numPages ? pr.p : 0; S.hl = r[1][1] || {}; S.rated = !!r[1][2];
      build(S, b, title);
      KSO.reviews($('rrev'), 'f' + S.id);
    });
  }).catch(function (e) { if (!S.dead) fallback(root, id, t('rd.openFail', { m: e && e.message ? e.message : 'error' })); });
  return destroy;
}

/* مقاسات الصفحة: بنعتمد على العرض بس، وارتفاع الشاشة ثابت (عشان شريط المتصفح في الموبايل ما يبوّظش) */
function sizes(S) {
  var wrap = $('rwrap'), cs = getComputedStyle(wrap), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  var w = Math.floor(wrap.clientWidth - pad), portrait = w < 640, r = S.vp.height / S.vp.width, fs = !!document.fullscreenElement;
  var vh = fs ? window.innerHeight : S.vh, maxH = Math.max(320, fs ? vh - 24 : vh - (portrait ? 190 : 300));
  var pw = Math.floor(portrait ? w : w / 2); if (pw * r > maxH) pw = Math.floor(maxH / r);
  return { w: pw, h: Math.round(pw * r), portrait: portrait, fs: fs };
}
function saveProg(S, now) {
  if (!S.flip) return; var i = S.cur || 0;
  var go = function () { S.saveT = 0; KSO.UD.set('prog:' + S.id, { p: i, n: S.n }); if (now) KSO.UD.flush('prog:' + S.id); };
  if (now) { clearTimeout(S.saveT); go(); return; } clearTimeout(S.saveT); S.saveT = setTimeout(go, 900);
}
function ribbon(S, i) { var r = $('rribbon'); if (!r) return; r.hidden = false; $('rrtx').textContent = t('rd.pageShort', { n: i + 1 }); r.classList.remove('ping'); void r.offsetWidth; r.classList.add('ping'); void S; }
function autoShelf(S, shelf) { if (!KA.user || S.autoShelf === shelf || (S.autoShelf === 'read')) return; S.autoShelf = shelf; var key = 'f' + S.id; if (shelf === 'reading' && (KSO.SH.has(key, 'read') || KSO.SH.has(key, 'reading'))) return; if (shelf === 'read' && KSO.SH.has(key, 'read')) return; KAPI.shelfSet(key, shelf, true).then(function () { KSO.SH.load(); }).catch(function () { }); }

function build(S, b, title) {
  var n = S.pdf.numPages, el = $('rflip'), z = sizes(S); S.n = n; S.z = z; $('rtot').textContent = n; $('rfrom').max = n; S.lastW = $('rwrap').clientWidth;
  var html = '';
  for (var i = 1; i <= n; i++) html += '<div class="pg' + (i === 1 || i === n ? ' hard' : '') + '" data-density="' + (i === 1 || i === n ? 'hard' : 'soft') + '" data-p="' + i + '"><canvas></canvas><div class="tl textLayer"></div><div class="hls"></div></div>';
  el.innerHTML = html;
  var start = S.cur != null ? S.cur : (S.start || 0);
  var pf = S.flip = new window.St.PageFlip(el, { width: z.w, height: z.h, size: 'fixed', showCover: true, usePortrait: true, mobileScrollSupport: false, maxShadowOpacity: MOBILE ? 0.3 : 0.45, flippingTime: 650, drawShadow: true, startPage: Math.min(start, n - 1) });
  pf.loadFromHTML(el.querySelectorAll('.pg'));
  $('rld').hidden = true; $('rwrap').style.minHeight = (z.h + 40) + 'px'; S.cur = pf.getCurrentPageIndex();
  Object.keys(S.hl).forEach(function (p) { drawHl(S, +p); });
  var wrap = $('rwrap');
  var go = function () {
    var i = pf.getCurrentPageIndex(), dir = i >= (S.prevIdx == null ? i : S.prevIdx) ? 1 : -1; if (S.prevIdx != null && i !== S.prevIdx) KFX.sound.turn(dir, 0.4); S.prevIdx = i;
    S.cur = i; $('rin').value = i + 1; need(S, i); saveProg(S); ribbon(S, i);
    if (i >= 3) autoShelf(S, 'reading');
    if (i >= n - 2 && n > 4) { autoShelf(S, 'read'); if (!S.rated && !S.ratedAsked && KA.user) { S.ratedAsked = true; setTimeout(function () { if (!S.dead) { KSO.rateModal('f' + S.id, title); S.rated = true; KSO.UD.set('rated:' + S.id, 1); } }, 900); } }
  };
  pf.on('flip', go); pf.on('init', go);
  /* وقت الحركة: نقفل المؤثرات التقيلة (دمج الألوان + طبقة النص) ونجهّز الصفحات المجاورة */
  pf.on('changeState', function (e) { var st = e.data; S.flipping = st !== 'read'; wrap.classList.toggle('flipping', S.flipping); if (!S.flipping) { ensureText(S); pump(S); } });
  go();
  $('rprev').onclick = function () { S.dirHint = -1; pf.flipPrev(); };
  $('rnext').onclick = function () { S.dirHint = 1; pf.flipNext(); };
  $('rin').onchange = function () { var v = parseInt(U.digits(this.value), 10); if (v >= 1 && v <= n) pf.flip(v - 1); else this.value = pf.getCurrentPageIndex() + 1; };
  $('rfs').onclick = function () { if (document.fullscreenElement) document.exitFullscreen(); else if (wrap.requestFullscreen) wrap.requestFullscreen().catch(function () { }); };
  S.onKey = function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '') || document.querySelector('.modal')) return; if (S.hlOn) return;
    var fwd = S.rtlBook ? 'ArrowLeft' : 'ArrowRight', back = S.rtlBook ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === fwd || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); pf.flipNext(); } else if (e.key === back || e.key === 'PageUp') { e.preventDefault(); pf.flipPrev(); }
    else if (e.key === 'l' || e.key === 'L') $('rlens').click();
  };
  document.addEventListener('keydown', S.onKey);
  if (start > 0 && !S.shownResume) { S.shownResume = true; U.toast(t('rd.resumed', { n: start + 1 })); }
  S.lens = new KFX.Lens(wrap); S.lamp = new KFX.Lamp(wrap); lamp(S);
  tools(S); mediaSession(S, title);
  /* تغيير الحجم: نعيد البناء بس لو العرض اتغيّر فعلًا أو الاتجاه (مش لو شريط المتصفح بس هو اللي ظهر/اختفى) */
  var tm; S.onResize = function () { clearTimeout(tm); tm = setTimeout(function () {
    if (S.dead) return; var w = $('rwrap').clientWidth, z2 = sizes(S);
    if (Math.abs(w - S.lastW) > 24 || z2.portrait !== S.z.portrait || z2.fs !== S.z.fs) { var at = pf.getCurrentPageIndex(); S.cur = at; destroyFlip(S); S.rendered = {}; S.queue = []; build(S, b, title); }
  }, 300); };
  S.onOrient = function () { S.vh = window.innerHeight; setTimeout(S.onResize, 350); };
  window.addEventListener('resize', S.onResize); window.addEventListener('orientationchange', S.onOrient); document.addEventListener('fullscreenchange', S.onResize);
}
function destroyFlip(S) {
  stopTTS(S, true); try { S.lens && S.lens.destroy(); S.lamp && S.lamp.destroy(); } catch (e) { } try { S.flip.destroy(); } catch (e) { }
  window.removeEventListener('resize', S.onResize); window.removeEventListener('orientationchange', S.onOrient); document.removeEventListener('fullscreenchange', S.onResize); document.removeEventListener('keydown', S.onKey);
}
function lamp(S) { if (S.lamp) S.lamp.set(KSet.get('lamp') && KSet.theme() === 'dark'); }
function mediaSession(S, title) {
  if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: title, artist: KBK.freeAuthor(S.id), album: t('meta.brand'), artwork: [{ src: new URL(KBK.freeCover(S.id), location.href).href, sizes: '512x512', type: 'image/jpeg' }] });
    navigator.mediaSession.setActionHandler('play', function () { if (!S.tts) toggleTTS(S); }); navigator.mediaSession.setActionHandler('pause', function () { if (S.tts) toggleTTS(S); });
    navigator.mediaSession.setActionHandler('nexttrack', function () { skipPage(S, 1); }); navigator.mediaSession.setActionHandler('previoustrack', function () { skipPage(S, -1); });
  } catch (e) { }
}

/* ======================= رسم الصفحات ======================= */
function need(S, i) {
  var back = MOBILE ? 2 : 3, fwd = MOBILE ? 3 : 4, vis = visiblePages(S), want = [];
  vis.forEach(function (p) { if (p >= 0 && p < S.n) want.push(p); });
  for (var k = 1; k <= Math.max(back, fwd); k++) { [i - k, i + k + 1].forEach(function (p, idx) { if (p >= 0 && p < S.n && want.indexOf(p) < 0 && ((idx === 0 && k <= back) || (idx === 1 && k <= fwd))) want.push(p); }); }
  S.want = want;
  if (!S.flipping) Object.keys(S.rendered).forEach(function (k) { if (want.indexOf(+k) < 0) { var pg = document.querySelector('.pg[data-p="' + (+k + 1) + '"]'); if (pg) { var c = pg.querySelector('canvas'); c.width = 1; c.height = 1; c.removeAttribute('data-done'); pg.querySelector('.tl').innerHTML = ''; } delete S.rendered[k]; } });
  want.forEach(function (p) { if (!S.rendered[p]) { S.rendered[p] = 1; S.queue.push(p); } });
  S.queue.sort(function (a, b2) { return want.indexOf(a) - want.indexOf(b2); }); S.queue = S.queue.filter(function (p) { return want.indexOf(p) > -1; });
  pump(S); ensureText(S);
}
function pump(S) {
  if (S.busy || S.dead || !S.queue.length) return;
  var p = S.queue.shift(); S.busy = true;
  S.pdf.getPage(p + 1).then(function (pg) {
    if (S.dead) return; var node = document.querySelector('.pg[data-p="' + (p + 1) + '"]'), c = node && node.querySelector('canvas');
    if (!c || !S.rendered[p]) { S.busy = false; return pump(S); }
    var dpr = Math.min(window.devicePixelRatio || 1, MOBILE ? 1.5 : 2), vp1 = pg.getViewport({ scale: 1 }), css = S.z.w / vp1.width, vp = pg.getViewport({ scale: css * dpr });
    var tmp = document.createElement('canvas'); tmp.width = Math.round(vp.width); tmp.height = Math.round(vp.height); /* نرسم برّه الشاشة وبعدين ننسخ مرة واحدة: مفيش وميض */
    return pg.render({ canvasContext: tmp.getContext('2d'), viewport: vp }).promise.then(function () {
      if (S.dead || !S.rendered[p]) return; c.width = tmp.width; c.height = tmp.height; c.getContext('2d').drawImage(tmp, 0, 0); c.dataset.done = '1'; ensureText(S, p);
    });
  }).catch(function () { }).then(function () { S.busy = false; setTimeout(function () { pump(S); }, S.flipping ? 120 : 0); });
}
/* طبقة النص (للتحديد/التظليل/اختيار البداية) بنرسمها للصفحات الظاهرة بس */
function ensureText(S, only) {
  if (S.dead || !window.pdfjsLib.renderTextLayer || S.flipping) return;
  (only != null ? [only] : visiblePages(S)).forEach(function (p) {
    if (p < 0 || p >= S.n) return; var node = document.querySelector('.pg[data-p="' + (p + 1) + '"]'); if (!node || node.dataset.tl === '1' || !node.querySelector('canvas').dataset.done) return;
    if (visiblePages(S).indexOf(p) < 0) return; node.dataset.tl = '1';
    S.pdf.getPage(p + 1).then(function (pg) {
      var vp1 = pg.getViewport({ scale: 1 }), css = S.z.w / vp1.width, tl = node.querySelector('.tl'); tl.innerHTML = '';
      tl.style.setProperty('--scale-factor', css); tl.style.width = Math.round(vp1.width * css) + 'px'; tl.style.height = Math.round(vp1.height * css) + 'px';
      return pg.getTextContent().then(function (tc) { return window.pdfjsLib.renderTextLayer({ textContentSource: tc, container: tl, viewport: pg.getViewport({ scale: css }), textDivs: [] }).promise; });
    }).catch(function () { node.dataset.tl = ''; });
  });
}

/* ======================= تظليل ======================= */
function drawHl(S, p) {
  var pg = document.querySelector('.pg[data-p="' + (p + 1) + '"] .hls'); if (!pg) return;
  pg.innerHTML = (S.hl[p] || []).map(function (h, j) { return '<i class="hl" data-i="' + j + '" style="left:' + (h.x * 100).toFixed(2) + '%;top:' + (h.y * 100).toFixed(2) + '%;width:' + (h.w * 100).toFixed(2) + '%;height:' + (h.h * 100).toFixed(2) + '%;background:' + esc(h.c) + '"></i>'; }).join('');
}
function saveHl(S) { KSO.UD.set('hl:' + S.id, S.hl); }
function captureSel(S) {
  if (!S.hlOn || S.erase) return; var sel = window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  var range = sel.getRangeAt(0), rects = [].slice.call(range.getClientRects()), pgs = [].slice.call(document.querySelectorAll('#rflip .pg')), added = 0;
  rects.forEach(function (r) {
    if (r.width < 2 || r.height < 2) return; var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (var k = 0; k < pgs.length; k++) {
      var pr = pgs[k].getBoundingClientRect();
      if (cx >= pr.left && cx <= pr.right && cy >= pr.top && cy <= pr.bottom) {
        var p = +pgs[k].dataset.p - 1, a = S.hl[p] = S.hl[p] || [];
        var h = { x: Math.max(0, (r.left - pr.left) / pr.width), y: Math.max(0, (r.top - pr.top) / pr.height), w: Math.min(1, r.width / pr.width), h: Math.min(1, r.height / pr.height), c: S.color };
        if (!a.some(function (o) { return Math.abs(o.x - h.x) < .003 && Math.abs(o.y - h.y) < .003 && Math.abs(o.w - h.w) < .003 && o.c === h.c; })) { a.push(h); added++; }
        drawHl(S, p); break;
      }
    }
  });
  sel.removeAllRanges(); if (added) { saveHl(S); U.toast(t('rd.highlighted')); }
}

/* ======================= الأدوات ======================= */
function tools(S) {
  if (S.toolsOn) return; S.toolsOn = true; var wrap = $('rwrap');
  var panel = $('raudio');
  $('rlisten').onclick = function () { var open = panel.hidden; panel.hidden = !open; this.setAttribute('aria-expanded', open); if (open) { $('rfrom').value = (S.cur || 0) + 1; if (!S.tts && !S.pos) { /* الأول بنفتح اللوحة بس، المستخدم هو اللي يختار يبدأ منين */ } } };
  $('rplay').onclick = function () { toggleTTS(S); };
  $('rsp').onclick = function () { skipPage(S, -1); }; $('rsn').onclick = function () { skipPage(S, 1); };
  $('rhere').onclick = function () { startTTS(S, visiblePages(S)[0], 0); };
  $('rbegin').onclick = function () { startTTS(S, 0, 0); if (!S.flip) return; };
  $('rgofrom').onclick = function () { var v = parseInt(U.digits($('rfrom').value), 10); if (!(v >= 1 && v <= S.n)) { U.toast(t('rd.badPage', { n: S.n }), { kind: 'err' }); return; } startTTS(S, v - 1, 0); };
  $('rfrom').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('rgofrom').click(); } });
  $('rpick').onclick = function () { setPick(S, !S.pick); };
  $('rtset').onclick = function () { var c = U.digits($('rtimerc').value), v = c || $('rtimer').value; if (!v) { clearSleep(S); return; } setSleep(S, v); };
  $('rtimer').onchange = function () { if (this.value) { $('rtimerc').value = ''; setSleep(S, this.value); } else clearSleep(S); };
  $('rtcancel').onclick = function () { clearSleep(S); U.toast(t('rd.timerOffMsg')); };
  $('rgear').onclick = function () { KSet.open('reading'); };
  $('rlens').onclick = function () { var on = S.lens.toggle(); this.setAttribute('aria-pressed', on); if (on) { if (S.hlOn) $('rhl').click(); if (S.pick) setPick(S, false); U.toast(t('rd.lensOn'), { ms: 2500 }); } };
  KSet.onChange(function (k) { if (S.dead) return; if (k === 'lamp' || k === 'theme' || k === '*') lamp(S); if ((k === 'ttsRate' || k === 'ttsPitch' || k === 'ttsVoiceAr' || k === 'ttsVoiceEn') && S.tts) { clearTimeout(S.rsT); S.rsT = setTimeout(function () { restartHere(S); }, 400); } });
  $('rhl').onclick = function () {
    S.hlOn = !S.hlOn; S.erase = false; $('rerase').setAttribute('aria-pressed', 'false'); this.setAttribute('aria-pressed', S.hlOn); $('rsw').hidden = !S.hlOn; wrap.classList.toggle('hl-on', S.hlOn); wrap.classList.remove('erasing');
    if (S.hlOn) { if (S.lens.isOn()) $('rlens').click(); if (S.pick) setPick(S, false); ensureText(S); } $('rhint').textContent = t(S.hlOn ? 'rd.hlHint' : 'rd.hint');
  };
  $('rsw').addEventListener('click', function (e) { var b = e.target.closest('.sw[data-c]'); if (b) { S.color = b.dataset.c; S.erase = false; $('rerase').setAttribute('aria-pressed', 'false'); wrap.classList.remove('erasing'); [].forEach.call($('rsw').querySelectorAll('.sw'), function (x) { x.classList.toggle('on', x === b); }); } });
  $('rcol').addEventListener('input', function () { S.color = this.value; S.erase = false; $('rerase').setAttribute('aria-pressed', 'false'); wrap.classList.remove('erasing'); [].forEach.call($('rsw').querySelectorAll('.sw'), function (x) { x.classList.remove('on'); }); this.parentNode.classList.add('on'); });
  $('rerase').onclick = function () { S.erase = !S.erase; this.setAttribute('aria-pressed', S.erase); wrap.classList.toggle('erasing', S.erase); };
  ['mousedown', 'touchstart', 'pointerdown'].forEach(function (ev) { wrap.addEventListener(ev, function (e) { if ((S.hlOn || S.pick) && e.target.closest && e.target.closest('.tl,.hl')) e.stopPropagation(); }, { passive: true, capture: true }); });
  wrap.addEventListener('click', function (e) {
    if (S.pick) { var tl = e.target.closest('.tl'); if (tl || e.target.closest('.pg')) { if (!pickStart(S, e.clientX, e.clientY)) U.toast(t('rd.pickMiss'), { ms: 2500 }); } return; }
    var h = e.target.closest('.hl'); if (!h || !S.hlOn || !S.erase) return; var pg = h.closest('.pg'), p = +pg.dataset.p - 1;
    S.hl[p].splice(+h.dataset.i, 1); if (!S.hl[p].length) delete S.hl[p]; drawHl(S, p); saveHl(S);
  });
  var tm; S.onSel = function () { clearTimeout(tm); tm = setTimeout(function () { captureSel(S); }, 450); };
  document.addEventListener('selectionchange', S.onSel);
  wrap.addEventListener('mouseup', function () { clearTimeout(tm); setTimeout(function () { captureSel(S); }, 30); });
  setListenUI(S);
}

KR.add({ read: page });
window.addEventListener('pagehide', function () { if (cur) { saveProg(cur, true); } });
})();
