/* كتابي: فحص الصحة (Cloudflare Pages Function) → GET /api/health
   200 لو Supabase REST شغّال، 503 لو لأ. اختياري: SUPABASE_URL و SUPABASE_KEY في Environment variables،
   وإلا بيستخدم نفس قيم config.js (المفتاح publishable). */
const URL_DEFAULT = "https://txfzrjlvbqgfktyictgz.supabase.co";
const KEY_DEFAULT = "sb_publishable_E0HaWFd40As_cYGqEe16KQ_Cx7CcO0U";

export async function onRequestGet({ env }) {
  const base = (env.SUPABASE_URL || URL_DEFAULT).replace(/\/+$/, "");
  const key = env.SUPABASE_KEY || KEY_DEFAULT;
  const t0 = Date.now();
  let ok = false, code = 0, error = null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    // kitabi_shipping مقروء للزوار (anon)، فاستعلام صغير يكفي لفحص REST + المفتاح + الجدول
    const r = await fetch(base + "/rest/v1/kitabi_shipping?select=gov&limit=1", {
      headers: { apikey: key, Authorization: "Bearer " + key },
      signal: ctl.signal,
    });
    code = r.status;
    ok = r.ok;
    if (!ok) error = "supabase_http_" + r.status;
  } catch (e) {
    error = e && e.name === "AbortError" ? "supabase_timeout" : "supabase_unreachable";
  } finally {
    clearTimeout(timer);
  }
  const body = {
    status: ok ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    checks: { supabase: { ok, http: code, ms: Date.now() - t0, error } },
  };
  return new Response(JSON.stringify(body), {
    status: ok ? 200 : 503,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
