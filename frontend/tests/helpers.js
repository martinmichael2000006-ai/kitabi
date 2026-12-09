/* بيئة وهمية بسيطة (storage / location / history / fetch) عشان نختبر الخدمات في Node من غير متصفح ولا تبعيات. */
export function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

export function fakeWin({ url = 'https://kitabi.test/', fetch } = {}) {
  const u = new URL(url);
  const win = {
    localStorage: fakeStorage(), sessionStorage: fakeStorage(),
    location: { origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash, href: url },
    history: { replaceState(_s, _t, p) { const n = new URL(p, u.origin); win.location.pathname = n.pathname; win.location.search = n.search; win.location.hash = n.hash; } },
    navigator: { language: 'ar-EG' },
    fetch
  };
  return win;
}

/* fetch وهمي: routes = [[regex على 'METHOD url', (req) => ({status, json})]] وبيسجّل الطلبات */
export function mockFetch(routes) {
  const calls = [];
  const fn = async (url, opt = {}) => {
    const key = (opt.method || 'GET') + ' ' + url;
    calls.push({ url, method: opt.method || 'GET', headers: opt.headers || {}, body: opt.body ? (typeof opt.body === 'string' ? JSON.parse(opt.body) : opt.body) : undefined });
    for (const [re, h] of routes) {
      if (re.test(key)) {
        const r = h(calls[calls.length - 1]);
        if (r === 'network') throw new TypeError('Failed to fetch');
        const status = r.status || 200;
        return { ok: status >= 200 && status < 300, status, text: async () => (r.json === undefined ? '' : JSON.stringify(r.json)) };
      }
    }
    return { ok: false, status: 404, text: async () => '{}' };
  };
  fn.calls = calls;
  return fn;
}

export const LIVE_CFG = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'sb_pub', API_URL: 'https://api.test/' };
export const T = (k, v) => (v ? k + ':' + JSON.stringify(v) : k);
