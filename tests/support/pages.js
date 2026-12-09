/* الصفحات الرئيسية والمقاسات اللي بتتفحص (axe + لقطات الشاشة). كل صفحة بتتفتح في وضع التجربة (من غير Supabase/API).
   صفحات الأدمن بتشتغل ببيانات مزروعة من support/seed.js عشان الرسومات والترقيم يبقى عليها حاجة تتعرض. */
import { seedDb } from './seed.js';

export const VIEWPORTS = [{ w: 375, h: 812 }, { w: 768, h: 1024 }, { w: 1440, h: 900 }];

const FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
export async function blockExternal(page) { await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); }

async function settle(page) { await page.waitForLoadState('networkidle'); await page.waitForTimeout(700); }
async function hash(page, h) { await page.evaluate((x) => { location.hash = x; }, h); await settle(page); }
async function asGuest(page) { await page.addInitScript(() => localStorage.setItem('kguest', '1')); await page.goto('/'); await settle(page); }
async function asAdmin(page) {
  await page.addInitScript(seedDb);
  await page.goto('/');
  await page.locator('#li').fill('admin@demo'); await page.locator('#lp').fill('demo'); await page.locator('#lgo').click();
  await page.locator('#login-view').waitFor({ state: 'hidden' }); await settle(page);
}

export const PAGES = [
  { name: 'login', open: async (p) => { await p.goto('/'); await settle(p); } },
  { name: 'library', open: async (p) => { await asGuest(p); await hash(p, 'library'); } },
  { name: 'store', open: async (p) => { await asGuest(p); await hash(p, 'store'); } },
  { name: 'cart', open: async (p) => { await asGuest(p); await hash(p, 'item/1'); const b = p.locator('[data-add]').first(); if (await b.count()) await b.click(); await hash(p, 'cart'); } },
  { name: 'orders', open: async (p) => { await asGuest(p); await hash(p, 'orders'); } },
  { name: 'admin-overview', open: async (p) => { await asAdmin(p); await hash(p, 'admin'); } },
  { name: 'admin-orders', open: async (p) => { await asAdmin(p); await hash(p, 'admin/orders'); } },
  { name: 'admin-listings', open: async (p) => { await asAdmin(p); await hash(p, 'admin/listings'); await p.locator('[data-lst=""]').click(); await settle(p); } },
];
export { FONT };
