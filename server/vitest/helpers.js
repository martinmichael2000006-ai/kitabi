/* مساعدات اختبارات Vitest: بنبني createApp الحقيقي وبنستبدل Supabase بـ mock على مستوى الـ fetch (vi.fn فوق PostgREST وهمي بيطبّق قيود الـ SQL).
   supertest بيكلّم الـ app مباشرة من غير ما نفتح منفذ. */
import { vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createFakePostgrest } from '../testing/fakePostgrest.js';
import { cfg, seed, orderBody, U1, U2, U3, ADMIN, MOD } from '../testing/harness.js';
import { getKey, tokenFor } from '../testing/auth.js';

export { orderBody, seed, U1, U2, U3, ADMIN, MOD, tokenFor, request };
export const SERVICE_KEY = cfg.supabaseServiceRoleKey;

export function makeApp({ tables = seed(), cfgOver = {}, failTable } = {}) {
  const fake = createFakePostgrest(tables);
  // mock لـ Supabase: كل طلب REST بيعدّي هنا. failTable = رد 500 فيه تفاصيل سرية (لازم متوصلش للعميل)
  const supabase = vi.fn(async (url, init) => (failTable && String(url).includes(`/rest/v1/${failTable}`)
    ? new Response(JSON.stringify({ message: 'secret db detail' }), { status: 500 })
    : fake.fetchImpl(url, init)));
  const logger = { error: vi.fn(), warn: vi.fn() };
  const app = createApp({ ...cfg, mail: null, jobs: undefined, ...cfgOver }, { logger, overrides: { getKey, fetchImpl: supabase } });
  const as = async (uid) => ({ Authorization: 'Bearer ' + (await tokenFor(uid)) });
  return { app, http: request(app), supabase, logger, tables: fake.tables, as };
}

let seq = 0;
export const ordersFor = (uid, n, extra = {}) => Array.from({ length: n }, (_, i) => ({
  id: ++seq, created_at: new Date(Date.now() - (1000 - seq) * 1000).toISOString(), updated_at: new Date().toISOString(), admin_note: 'سري',
  user_id: uid, kind: 'market', status: 'new', name: 'س', phone: '01000000001', whatsapp: '01000000001', gov: 'القاهرة', address: 'شارع الجمهورية 5',
  notes: null, subtotal: 100, ship_fee: 40, total: 140, items: [{ title: `كتاب ${i}`, author: 'م', price: 100 }], ...extra,
}));
