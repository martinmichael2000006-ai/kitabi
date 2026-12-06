/* بيتنفّذ قبل أول رسمة عشان مفيش وميض: الوضع (فاتح/غامق) واللغة واتجاه الصفحة. */
(function () {
  try {
    var d = document.documentElement, s = {};
    try { s = JSON.parse(localStorage.getItem('kset') || '{}') || {}; } catch (e) { }
    var th = s.theme || localStorage.getItem('kt') || 'auto';
    if (th === 'auto') th = matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light';
    d.dataset.theme = th;
    var l = localStorage.getItem('klang');
    if (!l) { var n = String(navigator.language || 'ar').slice(0, 2).toLowerCase(); l = { ar: 1, en: 1, fr: 1 }[n] ? n : 'ar'; }
    d.lang = l; d.dir = l === 'ar' ? 'rtl' : 'ltr';
    if (s.motion === 'reduced') d.dataset.motion = 'reduced';
    if (s.fontScale) d.style.setProperty('--fs', String(s.fontScale));
  } catch (e) { document.documentElement.dataset.theme = 'light'; }
})();
