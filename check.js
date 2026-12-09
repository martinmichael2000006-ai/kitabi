var C = window.KITABI_CONFIG || {}, o = document.getElementById('o'), H = { apikey: C.SUPABASE_KEY, 'Content-Type': 'application/json' }, out = [];
function add(ok, t) { out.push((ok ? '✅ ' : '❌ ') + t); o.textContent = ''; out.forEach(function (l) { var d = document.createElement('div'); d.textContent = l; o.appendChild(d); }); }
function get(p) { return fetch(C.SUPABASE_URL + p, { headers: H }).then(function (r) { return r.text().then(function (t) { return { s: r.status, t: t }; }); }); }
function rpc(n) { return fetch(C.SUPABASE_URL + '/rest/v1/rpc/' + n, { method: 'POST', headers: H, body: '{}' }).then(function (r) { return r.text().then(function (t) { return { s: r.status, t: t }; }); }); }
if (!C.SUPABASE_URL) { add(0, 'config.js فاضي: الموقع شغّال وضع تجربة.'); } else {
  get('/rest/v1/kitabi_shipping?select=gov&limit=1').then(function (r) {
    if (r.s === 200 && r.t.indexOf('gov') > -1) add(1, 'الاتصال تمام وجدول الشحن موجود (migration 0001 اتطبّقت)');
    else { add(0, 'مشكلة اتصال أو migration 0001 لسه ما اتطبّقتش (' + r.s + ')'); throw 0; }
    return get('/rest/v1/kitabi_store?select=ref&limit=1');
  }).then(function (r) {
    if (r.s === 200) add(1, 'جداول النسخة 3 موجودة (المتجر والأسعار)'); else add(0, 'طبّق migration 0002 (supabase db push)');
    return rpc('kitabi_feed');
  }).then(function (r) {
    if (r.s === 200) add(1, 'دوال المجتمع شغّالة'); else add(0, 'دوال المجتمع ناقصة (طبّق migration 0002): ' + r.t.slice(0, 120));
    return rpc('kitabi_me');
  }).then(function (r) { if (r.s === 200) add(1, 'دالة الصلاحيات شغّالة'); else add(0, 'دالة الصلاحيات ناقصة: ' + r.t.slice(0, 120)); })
  .catch(function (e) { if (e) add(0, 'خطأ: ' + e.message); });
}
