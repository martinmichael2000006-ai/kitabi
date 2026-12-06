/* Resend وهمي للاختبارات: بيسجّل الطلبات، وبيرد حسب script (أرقام حالة أو 'network' أو 'hang'). بعد ما الـ script يخلص بيرد 200. */
export const MAIL_CFG = Object.freeze({ apiKey: "re_testkey123", from: "كتابي <noreply@kitabi.test>", replyTo: null, siteUrl: "https://kitabi.test" });
export const JOBS_CFG = Object.freeze({ reportEmails: Object.freeze(["admin1@kitabi.test", "admin2@kitabi.test"]), reportDay: 6, reportHour: 9, reportTz: "Africa/Cairo", scheduleEnabled: true, cronSecret: "cron-secret-0123456789abcdef" });

export function createFakeResend(script = []) {
  const calls = [];
  const queue = [...script];
  let release;
  const gate = new Promise((r) => { release = r; });
  async function fetchImpl(url, init) {
    const body = JSON.parse(init.body);
    const headers = Object.fromEntries(Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v]));
    calls.push({ url: String(url), headers, body });
    const step = queue.length ? queue.shift() : 200;
    if (step === "network") throw new TypeError("fetch failed");
    if (step === "hang") await gate;
    const status = typeof step === "number" ? step : step === "hang" ? 200 : step.status;
    const payload = typeof step === "object" ? step.body : status === 200 || step === "hang" ? { id: "msg_" + calls.length } : { name: "err", message: "x" };
    return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
  }
  return { fetchImpl, calls, release: () => release() };
}
