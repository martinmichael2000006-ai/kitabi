/* كتابي: الإعدادات (⚙️). اللغة، الوضع، القراءة الصوتية، الأصوات والمؤثرات، الخصوصية.
   بتتحفظ على الجهاز، ولو المستخدم مسجّل بتتزامن مع حسابه. */
(function () {
'use strict';
var DEF = { theme: 'auto', motion: 'auto', fontScale: 1, fx3d: true, flipSound: true, flipVol: 0.6, ttsRate: 1, ttsPitch: 1, ttsVoiceAr: '', ttsVoiceEn: '', ttsAutoFlip: true, lamp: false };
var S = {}, subs = [], timer = 0;
(function load() { var o = KU.lsGet('kset', {}) || {}; for (var k in DEF) S[k] = o[k] != null ? o[k] : DEF[k]; })();

function persist() { KU.lsSet('kset', S); clearTimeout(timer); timer = setTimeout(push, 1200); }
function push() { if (window.KSO && KA.user) { KSO.UD.set('settings', S); } }
function realTheme() { return S.theme === 'auto' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : S.theme; }
function applyAll() {
  var h = document.documentElement; h.dataset.theme = realTheme();
  if (S.motion === 'reduced') h.dataset.motion = 'reduced'; else h.removeAttribute('data-motion');
  h.style.setProperty('--fs', String(S.fontScale || 1));
  var mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.setAttribute('content', h.dataset.theme === 'dark' ? '#0e1415' : '#1f4a4d');
}
var KS_ = {
  get: function (k) { return S[k]; },
  all: function () { var o = {}; for (var k in S) o[k] = S[k]; return o; },
  set: function (k, v, silent) { S[k] = v; persist(); applyAll(); if (!silent) subs.forEach(function (f) { try { f(k, v); } catch (e) { console.error(e); } }); },
  onChange: function (f) { subs.push(f); },
  reduced: function () { return S.motion === 'reduced' || (S.motion === 'auto' && matchMedia('(prefers-reduced-motion:reduce)').matches); },
  theme: function () { return realTheme(); },
  toggleTheme: function () { KS_.set('theme', realTheme() === 'dark' ? 'light' : 'dark'); },
  /* بعد تسجيل الدخول: ندمج إعدادات الحساب */
  pull: function () {
    if (!window.KSO || !KA.user) return;
    KSO.UD.get('settings').then(function (r) { if (r && typeof r === 'object') { for (var k in DEF) if (r[k] != null) S[k] = r[k]; KU.lsSet('kset', S); applyAll(); if (r.lang) { /* اللغة بتفضل اختيار الجهاز */ } subs.forEach(function (f) { f('*'); }); } });
  }
};
window.KSet = KS_;
applyAll();
matchMedia('(prefers-color-scheme:dark)').addEventListener && matchMedia('(prefers-color-scheme:dark)').addEventListener('change', function () { if (S.theme === 'auto') applyAll(); });

/* ---------- واجهة الإعدادات ---------- */
function voices() { try { return speechSynthesis.getVoices() || []; } catch (e) { return []; } }
function voiceOpts(prefix, cur) {
  var vs = voices().filter(function (v) { return (v.lang || '').toLowerCase().indexOf(prefix) === 0; });
  return '<option value="">' + KU.esc(t('settings.auto')) + '</option>' + vs.map(function (v) { return '<option value="' + KU.esc(v.voiceURI) + '"' + (v.voiceURI === cur ? ' selected' : '') + '>' + KU.esc(v.name + ' (' + v.lang + ')') + '</option>'; }).join('');
}
function seg(name, opts, cur) {
  return '<div class="seg" role="radiogroup" data-seg="' + name + '">' + opts.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (String(o[0]) === String(cur)) + '" data-v="' + KU.esc(o[0]) + '">' + (o[2] || '') + KU.esc(o[1]) + '</button>'; }).join('') + '</div>';
}
function sw(name, label, desc, on) {
  return '<label class="swrow"><span><b>' + KU.esc(label) + '</b>' + (desc ? '<small class="muted">' + KU.esc(desc) + '</small>' : '') + '</span><input type="checkbox" role="switch" data-sw="' + name + '"' + (on ? ' checked' : '') + '><i class="swt" aria-hidden="true"></i></label>';
}
function build(sec) {
  var langs = Object.keys(I18N.LANGS).map(function (k) { return '<button type="button" class="langcard" data-lang="' + k + '" aria-pressed="' + (I18N.lang === k) + '"><b>' + KU.esc(I18N.LANGS[k].name) + '</b><small>' + k.toUpperCase() + '</small></button>'; }).join('');
  var general = '<section class="sset" id="ss-general"><h4>' + KU.icon('globe') + KU.esc(t('settings.language')) + '</h4><div class="langs">' + langs + '</div>' +
    '<h4>' + KU.icon('sun') + KU.esc(t('settings.theme')) + '</h4>' + seg('theme', [['auto', t('settings.themeAuto')], ['light', t('settings.themeLight')], ['dark', t('settings.themeDark')]], S.theme) +
    '<h4>' + KU.icon('info') + KU.esc(t('settings.fontSize')) + '</h4>' + seg('fontScale', [[0.9, t('settings.fs.s')], [1, t('settings.fs.m')], [1.12, t('settings.fs.l')], [1.25, t('settings.fs.xl')]], S.fontScale) + '</section>';
  var reading = '<section class="sset" id="ss-reading"><h4>' + KU.icon('headphones') + KU.esc(t('settings.reading')) + '</h4>' +
    '<label class="rng"><span>' + KU.esc(t('settings.ttsRate')) + ' <output data-o="ttsRate">' + KU.esc(S.ttsRate) + 'x</output></span><input type="range" min="0.6" max="2" step="0.05" value="' + KU.esc(S.ttsRate) + '" data-rng="ttsRate"></label>' +
    '<label class="rng"><span>' + KU.esc(t('settings.ttsPitch')) + ' <output data-o="ttsPitch">' + KU.esc(S.ttsPitch) + '</output></span><input type="range" min="0.6" max="1.6" step="0.05" value="' + KU.esc(S.ttsPitch) + '" data-rng="ttsPitch"></label>' +
    '<label class="sel"><span>' + KU.esc(t('settings.voiceAr')) + '</span><select data-sel="ttsVoiceAr">' + voiceOpts('ar', S.ttsVoiceAr) + '</select></label>' +
    '<label class="sel"><span>' + KU.esc(t('settings.voiceEn')) + '</span><select data-sel="ttsVoiceEn">' + voiceOpts('en', S.ttsVoiceEn) + '</select></label>' +
    sw('ttsAutoFlip', t('settings.autoFlip'), t('settings.autoFlipD'), S.ttsAutoFlip) + '<p class="hint">' + KU.esc(t('settings.voiceNote')) + '</p></section>';
  var fx = '<section class="sset" id="ss-fx"><h4>' + KU.icon('sparkle') + KU.esc(t('settings.effects')) + '</h4>' +
    sw('flipSound', t('settings.flipSound'), t('settings.flipSoundD'), S.flipSound) +
    '<label class="rng"><span>' + KU.esc(t('settings.flipVol')) + ' <output data-o="flipVol">' + Math.round(S.flipVol * 100) + '%</output></span><input type="range" min="0" max="1" step="0.05" value="' + KU.esc(S.flipVol) + '" data-rng="flipVol"></label>' +
    sw('fx3d', t('settings.fx3d'), t('settings.fx3dD'), S.fx3d) + sw('lamp', t('settings.lamp'), t('settings.lampD'), S.lamp) +
    '<h4>' + KU.icon('play') + KU.esc(t('settings.motion')) + '</h4>' + seg('motion', [['auto', t('settings.motionAuto')], ['reduced', t('settings.motionReduced')]], S.motion) + '</section>';
  var priv = '<section class="sset" id="ss-privacy"><h4>' + KU.icon('shield') + KU.esc(t('settings.privacy')) + '</h4>' +
    '<p class="hint">' + KU.esc(t('settings.privacyD')) + '</p><div class="row">' +
    '<button type="button" class="btn g sm" data-act="clear">' + KU.esc(t('settings.clearLocal')) + '</button>' +
    (KA.user ? '<button type="button" class="btn g sm danger-o" data-act="wipe">' + KU.esc(t('settings.wipeData')) + '</button>' : '') + '</div>' +
    '<p class="hint"><a href="privacy.html">' + KU.esc(t('footer.privacy')) + '</a> · <a href="terms.html">' + KU.esc(t('footer.terms')) + '</a></p></section>';
  var tabs = [['general', 'settings.tabGeneral', 'globe', general], ['reading', 'settings.tabReading', 'headphones', reading], ['fx', 'settings.tabFx', 'sparkle', fx], ['privacy', 'settings.tabPrivacy', 'shield', priv]];
  var nav = '<nav class="stabs" role="tablist">' + tabs.map(function (x) { return '<button type="button" role="tab" data-tab="' + x[0] + '" aria-selected="' + (x[0] === sec) + '">' + KU.icon(x[2]) + '<span>' + KU.esc(t(x[1])) + '</span></button>'; }).join('') + '</nav>';
  return '<div class="sgrid">' + nav + '<div class="spanes">' + tabs.map(function (x) { return '<div class="spane" data-pane="' + x[0] + '"' + (x[0] === sec ? '' : ' hidden') + '>' + x[3] + '</div>'; }).join('') + '</div></div>';
}
var openM = null;
KS_.open = function (sec) {
  if (openM) { try { openM.close(); } catch (e) { } }
  sec = sec || 'general';
  var m = openM = KU.modal({ title: t('settings.title'), wide: true, cls: 'settings', body: build(sec), onClose: function () { openM = null; } });
  var el = m.body;
  function showTab(n) { [].forEach.call(el.querySelectorAll('[data-tab]'), function (b) { b.setAttribute('aria-selected', b.dataset.tab === n); }); [].forEach.call(el.querySelectorAll('[data-pane]'), function (p) { p.hidden = p.dataset.pane !== n; }); }
  el.addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-tab]'))) return showTab(b.dataset.tab);
    if ((b = e.target.closest('[data-lang]'))) { var cur = (el.querySelector('[data-tab][aria-selected="true"]') || {}).dataset; I18N.setLang(b.dataset.lang); m.close(); setTimeout(function () { KS_.open(cur ? cur.tab : 'general'); }, 200); return; }
    if ((b = e.target.closest('[data-seg] button'))) {
      var name = b.parentNode.dataset.seg, v = b.dataset.v; if (name === 'fontScale') v = +v;
      KS_.set(name, v); [].forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-checked', x === b); }); return;
    }
    if ((b = e.target.closest('[data-act="clear"]'))) {
      KU.confirm(t('settings.clearConfirm'), { danger: true }).then(function (y) { if (!y) return; try { ['kc', 'kinfo', 'kseller', 'kdone', 'kdb', 'kdb3', 'krev', 'kusers', 'kguest', 'chatH'].forEach(function (k) { localStorage.removeItem(k); }); Object.keys(localStorage).filter(function (k) { return k.indexOf('ud:') === 0; }).forEach(function (k) { localStorage.removeItem(k); }); } catch (x) { } KU.toast(t('settings.cleared')); setTimeout(function () { location.reload(); }, 600); });
      return;
    }
    if ((b = e.target.closest('[data-act="wipe"]'))) {
      KU.confirm(t('settings.wipeConfirm'), { danger: true, ok: t('settings.wipeOk') }).then(function (y) { if (!y) return; KAPI.deleteMyData().then(function () { KU.toast(t('settings.wiped')); m.close(); }).catch(function (x) { KU.toast(KU.friendly(x)); }); });
    }
  });
  el.addEventListener('input', function (e) {
    var r = e.target.closest('[data-rng]'); if (!r) return; var k = r.dataset.rng, v = +r.value; KS_.set(k, v);
    var o = el.querySelector('[data-o="' + k + '"]'); if (o) o.textContent = k === 'flipVol' ? Math.round(v * 100) + '%' : (k === 'ttsRate' ? v + 'x' : v);
  });
  el.addEventListener('change', function (e) {
    var s = e.target.closest('[data-sw]'); if (s) return KS_.set(s.dataset.sw, s.checked);
    var q = e.target.closest('[data-sel]'); if (q) KS_.set(q.dataset.sel, q.value);
  });
  try { speechSynthesis.onvoiceschanged = function () { if (openM) { [].forEach.call(el.querySelectorAll('[data-sel]'), function (s) { s.innerHTML = voiceOpts(s.dataset.sel === 'ttsVoiceAr' ? 'ar' : 'en', S[s.dataset.sel]); }); } }; } catch (e) { }
  return m;
};

/* أزرار الهيدر */
function wire() {
  var g = document.getElementById('gear'); if (g) { document.getElementById('gear-ic').innerHTML = KU.icon('gear').replace(/^<svg[^>]*>|<\/svg>$/g, ''); g.addEventListener('click', function () { KS_.open('general'); }); }
  document.addEventListener('click', function (e) {
    if (e.target.closest('.js-theme')) KS_.toggleTheme();
    if (e.target.closest('.js-lang')) KS_.open('general');
  });
  I18N.onChange(function () { [].forEach.call(document.querySelectorAll('[data-lang-short]'), function (s) { s.textContent = I18N.LANGS[I18N.lang].short; }); });
  [].forEach.call(document.querySelectorAll('[data-lang-short]'), function (s) { s.textContent = I18N.LANGS[I18N.lang].short; });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
