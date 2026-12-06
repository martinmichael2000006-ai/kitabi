import { describe, it, expect } from 'vitest';
import { makeApp, ordersFor, orderBody, seed, tokenFor, U1, U2, ADMIN, MOD, SERVICE_KEY } from './helpers.js';

describe('API (vitest + supertest + Supabase mock)', () => {
  it('1) GET /api/health: 200 وstatus ok ومن غير كاش، وبره الـ rate limit', async () => {
    const { http, supabase } = makeApp({ cfgOver: { rateLimit: { windowMs: 60_000, max: 1, writeMax: 1, uploadMax: 1 } } });
    for (let i = 0; i < 5; i++) {
      const r = await http.get('/api/health');
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ status: 'ok' });
      expect(typeof r.body.uptime).toBe('number');
      expect(r.headers['cache-control']).toBe('no-store');
    }
    expect(supabase).not.toHaveBeenCalled(); // الفحص مبيلمسش قاعدة البيانات
  });

  it('2) 401 من غير token أو token غلط/منتهي، من غير ما يوصل لقاعدة البيانات', async () => {
    const { http, supabase } = makeApp();
    for (const [method, path] of [['get', '/api/v1/orders'], ['post', '/api/v1/orders'], ['get', '/api/v1/listings'], ['get', '/api/v1/notifications'], ['post', '/api/v1/uploads/image']]) {
      const r = await http[method](path);
      expect(r.status, `${method} ${path}`).toBe(401);
      expect(r.body).toEqual({ error: { code: 'MISSING_TOKEN', message: expect.any(String) } });
    }
    const bad = await http.get('/api/v1/orders').set('Authorization', 'Bearer not.a.jwt');
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_TOKEN');
    const old = await tokenFor(U1, 'u@example.com', '-1m');
    const exp = await http.get('/api/v1/orders').set('Authorization', 'Bearer ' + old);
    expect(exp.status).toBe(401);
    expect(exp.body.error.code).toBe('TOKEN_EXPIRED');
    expect(supabase).not.toHaveBeenCalled();
  });

  it('3) 403 للدور الغلط: مستخدم عادي، وأدمن من غير صلاحية orders', async () => {
    const { http, as } = makeApp();
    for (const uid of [U1, MOD]) {
      const r = await http.patch('/api/v1/orders/1/status').set(await as(uid)).send({ status: 'confirmed' });
      expect(r.status).toBe(403);
      expect(r.body.error.code).toBe('FORBIDDEN');
    }
    const all = await http.get('/api/v1/orders?scope=all').set(await as(U1));
    expect(all.status).toBe(403);
    const ok = await http.patch('/api/v1/orders/999/status').set(await as(ADMIN)).send({ status: 'confirmed' });
    expect(ok.status).toBe(404); // عدّى الصلاحية ووقع على "مش موجود"
    expect(ok.body.error.code).toBe('ORDER_NOT_FOUND');
  });

  it('4) 400 validation للـ body: details بالحقول الغلط، وحقول غريبة مرفوضة، ومفيش كتابة', async () => {
    const { http, as, supabase } = makeApp();
    const r = await http.post('/api/v1/orders').set(await as(U1)).send(orderBody({ phone: 'abc', address: 'قصير', listing_ids: [] }));
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
    const paths = r.body.error.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['phone', 'address', 'listing_ids']));
    expect(r.body.error.details.every((d) => d.in === 'body' && typeof d.message === 'string')).toBe(true);
    const extra = await http.post('/api/v1/orders').set(await as(U1)).send(orderBody({ total: 1 }));
    expect(extra.status).toBe(400);
    const writes = supabase.mock.calls.filter(([, init]) => init?.method && init.method !== 'GET');
    expect(writes).toHaveLength(0);
  });

  it('5) 400 validation للـ query و params', async () => {
    const { http, as } = makeApp();
    const h = await as(U1);
    for (const path of ['/orders?limit=0', '/orders?limit=101', '/orders?page=0', '/orders?page=abc', '/orders?status=bogus', '/orders/abc', '/orders/0', '/listings?limit=51', '/listings?scope=all&status=nope']) {
      const r = await http.get('/api/v1' + path).set(h);
      expect(r.status, path).toBe(400);
      expect(r.body.error.code, path).toBe('VALIDATION_ERROR');
    }
  });

  it('6) pagination: page/limit/total/pages، ترتيب الأحدث، وطلبات المستخدم بس', async () => {
    const t = seed();
    t.kitabi_orders = [...ordersFor(U1, 25), ...ordersFor(U2, 3)];
    const { http, as } = makeApp({ tables: t });
    const h = await as(U1);
    const p1 = await http.get('/api/v1/orders?limit=10&page=1').set(h);
    expect(p1.status).toBe(200);
    expect(p1.body.meta).toEqual({ page: 1, limit: 10, total: 25, pages: 3 });
    expect(p1.body.data).toHaveLength(10);
    const ids = p1.body.data.map((o) => o.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    const p3 = await http.get('/api/v1/orders?limit=10&page=3').set(h);
    expect(p3.body.data).toHaveLength(5);
    const p4 = await http.get('/api/v1/orders?limit=10&page=4').set(h);
    expect(p4.body.data).toEqual([]);
    expect(p4.body.meta.total).toBe(25);
    const def = await http.get('/api/v1/orders').set(h);
    expect(def.body.meta).toMatchObject({ page: 1, limit: 20, total: 25, pages: 2 });
    const seen = new Set([...p1.body.data, ...p3.body.data].map((o) => o.id));
    expect([...seen].every((id) => t.kitabi_orders.find((o) => o.id === id).user_id === U1)).toBe(true);
    expect(p1.body.data[0]).not.toHaveProperty('admin_note');
  });

  it('7) rate limit: عام وكتابة، 429 + Retry-After، والـ health مش بيتحسب', async () => {
    const { http, as } = makeApp({ cfgOver: { rateLimit: { windowMs: 60_000, max: 5, writeMax: 2, uploadMax: 100 } } });
    const h = await as(U1);
    const codes = [];
    for (let i = 0; i < 2; i++) codes.push((await http.post('/api/v1/orders').set(h).send({})).status); // كتابة (400 validation لكنها اتحسبت)
    expect(codes).toEqual([400, 400]);
    const w = await http.post('/api/v1/orders').set(h).send({});
    expect(w.status).toBe(429);
    expect(w.body.error.code).toBe('RATE_LIMITED');
    expect(Number(w.headers['retry-after'])).toBeGreaterThan(0);
    // العام: حد 5 في النافذة، و3 POST اتحسبوا فوق (حتى المرفوض)، فاتنين GET يعدّوا والسادس لأ
    const gets = [];
    for (let i = 0; i < 3; i++) gets.push((await http.get('/api/v1/orders').set(h)).status);
    expect(gets).toEqual([200, 200, 429]);
    expect((await http.get('/api/health')).status).toBe(200);
  });

  it('8) errorHandler: شكل {error:{code,message}} للـ 404 وJSON الغلط والجسم الكبير', async () => {
    const { http, as } = makeApp();
    const h = await as(U1);
    const nf = await http.get('/api/v1/nope').set(h);
    expect(nf.status).toBe(404);
    expect(nf.headers['content-type']).toMatch(/application\/json/);
    expect(nf.body).toEqual({ error: { code: 'ROUTE_NOT_FOUND', message: 'Route not found' } });
    const bad = await http.post('/api/v1/orders').set(h).set('Content-Type', 'application/json').send('{"kind": ');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_JSON');
    const big = await http.post('/api/v1/orders').set(h).send({ notes: 'x'.repeat(150_000) });
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    for (const r of [nf, bad, big]) expect(Object.keys(r.body)).toEqual(['error']);
  });

  it('9) errorHandler: فشل قاعدة البيانات = 500 عام من غير تسريب تفاصيل ولا stack، ومتسجّل في اللوج', async () => {
    const { http, as, logger } = makeApp({ failTable: 'kitabi_orders' });
    const r = await http.get('/api/v1/orders').set(await as(U1));
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: { code: 'DB_ERROR', message: 'Database error' } });
    expect(JSON.stringify(r.body)).not.toMatch(/secret db detail|stack|supabase/i);
    expect(logger.error).toHaveBeenCalled();
    expect(String(logger.error.mock.calls[0][0])).toMatch(/GET \/api\/v1\/orders/);
  });

  it('10) Supabase mock: الاستعلامات بمفتاح service_role وبفلتر user_id، وطلب حد تاني = 404 مش 403', async () => {
    const t = seed();
    t.kitabi_orders = [...ordersFor(U1, 2), ...ordersFor(U2, 1)];
    const { http, as, supabase } = makeApp({ tables: t });
    const list = await http.get('/api/v1/orders').set(await as(U1));
    expect(list.status).toBe(200);
    expect(list.body.meta.total).toBe(2);
    const [url, init] = supabase.mock.calls.find(([u]) => String(u).includes('/rest/v1/kitabi_orders'));
    expect(String(url)).toContain(`user_id=eq.${U1}`);
    const hdr = new Headers(init.headers);
    expect(hdr.get('apikey')).toBe(SERVICE_KEY);
    expect(hdr.get('authorization')).toBe(`Bearer ${SERVICE_KEY}`);
    const other = t.kitabi_orders.find((o) => o.user_id === U2).id;
    const r = await http.get(`/api/v1/orders/${other}`).set(await as(U1));
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe('ORDER_NOT_FOUND');
  });
});
