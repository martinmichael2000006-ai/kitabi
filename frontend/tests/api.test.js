import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi, apiErr, qs } from '../src/services/api.js';
import { createFriendly } from '../src/services/errors.js';
import { mockFetch, fakeWin, LIVE_CFG, T } from './helpers.js';

const auth = (tk = 'TK') => ({ token: async () => tk, rpc: async () => 'rpc', http: async (m, p) => m + ' ' + p });

test('qs: بيتجاهل الفاضي ويعمل encode', () => {
  assert.equal(qs({ a: 1, b: '', c: null, d: 'x y' }), '?a=1&d=x%20y');
  assert.equal(qs({}), '');
});

test('useApi: بس لو Supabase + API_URL، والـ / الأخيرة بتتشال', () => {
  assert.equal(createApi({ cfg: LIVE_CFG, auth: auth() }).useApi, true);
  assert.equal(createApi({ cfg: LIVE_CFG, auth: auth() }).base, 'https://api.test');
  assert.equal(createApi({ cfg: { ...LIVE_CFG, API_URL: '' }, auth: auth() }).useApi, false);
  assert.equal(createApi({ cfg: { API_URL: 'https://a' }, auth: auth() }).useApi, false);
});

test('api(): Bearer + مسار /api/v1 + query + body JSON + رد كامل', async () => {
  const f = mockFetch([[/POST .*\/api\/v1\/orders/, () => ({ json: { data: { id: 1 } } })], [/GET .*\/api\/v1\/listings/, () => ({ json: { data: [], meta: { pages: 1 } } })]]);
  const a = createApi({ cfg: LIVE_CFG, auth: auth(), win: fakeWin({ fetch: f }) });
  assert.deepEqual(await a.api('POST', '/orders', { body: { x: 1 } }), { data: { id: 1 } });
  assert.equal(f.calls[0].url, 'https://api.test/api/v1/orders');
  assert.equal(f.calls[0].headers.Authorization, 'Bearer TK'); assert.equal(f.calls[0].headers['Content-Type'], 'application/json'); assert.deepEqual(f.calls[0].body, { x: 1 });
  await a.api('GET', '/listings', { query: { q: 'ك', page: 2, empty: '' } });
  assert.equal(f.calls[1].url, 'https://api.test/api/v1/listings?q=%D9%83&page=2');
});

test('api(): من غير توكن → MISSING_TOKEN/login، وانقطاع الشبكة → NETWORK_ERROR', async () => {
  const a = createApi({ cfg: LIVE_CFG, auth: auth(null), win: fakeWin({ fetch: mockFetch([]) }) });
  await assert.rejects(a.api('GET', '/orders'), (e) => e.code === 'MISSING_TOKEN' && e.message === 'login' && e.status === 401);
  const b = createApi({ cfg: LIVE_CFG, auth: auth(), win: fakeWin({ fetch: mockFetch([[/./, () => 'network']]) }) });
  await assert.rejects(b.api('GET', '/orders'), (e) => e.code === 'NETWORK_ERROR' && e.message === 'Failed to fetch' && e.status === 0);
});

test('api(): تحويل أخطاء السيرفر لنفس الأكواد القصيرة القديمة', async () => {
  const f = mockFetch([
    [/orders\/1/, () => ({ status: 409, json: { error: { code: 'LISTING_UNAVAILABLE', message: 'gone' } } })],
    [/orders\/2/, () => ({ status: 400, json: { error: { code: 'VALIDATION_ERROR', message: 'bad', details: [{ path: 'seller_phone.x' }] } } })],
    [/orders\/3/, () => ({ status: 500, json: { error: { code: 'BOOM', message: 'oops' } } })],
    [/orders\/4/, () => ({ status: 502 })]
  ]);
  const a = createApi({ cfg: LIVE_CFG, auth: auth(), win: fakeWin({ fetch: f }) });
  await assert.rejects(a.api('GET', '/orders/1'), (e) => e.message === 'unavailable' && e.code === 'LISTING_UNAVAILABLE' && e.status === 409 && e.apiMessage === 'gone');
  await assert.rejects(a.api('GET', '/orders/2'), (e) => e.message === 'seller_phone' && e.details[0].path === 'seller_phone.x');
  await assert.rejects(a.api('GET', '/orders/3'), (e) => e.message === 'oops' && e.code === 'BOOM');
  await assert.rejects(a.api('GET', '/orders/4'), (e) => e.code === 'HTTP_502' && e.message === 'HTTP 502');
  assert.equal(apiErr(400, 'VALIDATION_ERROR', 'm', null).message, 'm');
});

test('apiAll: بيلف على الصفحات لحد maxPages', async () => {
  const f = mockFetch([[/GET/, (r) => { const p = +new URL(r.url).searchParams.get('page'); return { json: { data: [p], meta: { pages: 5 } } }; }]]);
  const a = createApi({ cfg: LIVE_CFG, auth: auth(), win: fakeWin({ fetch: f }) });
  assert.deepEqual(await a.apiAll('/x', { q: 1 }, 3), [1, 2, 3]);
  assert.equal(new URL(f.calls[0].url).searchParams.get('limit'), '50');
});

test('friendly(): نفس ترتيب القديم', () => {
  const fr = createFriendly(T);
  assert.equal(fr(new Error('forbidden')), 'err.forbidden');
  assert.equal(fr(new Error('Failed to fetch')), 'err.network');
  assert.equal(fr(new Error('JWT expired')), 'err.session');
  assert.equal(fr(new Error('relation does not exist')), 'err.db');
  assert.equal(fr(new Error('zzz')), 'err.generic:{"m":"zzz"}');
});
