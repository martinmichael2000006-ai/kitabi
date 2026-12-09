import { test, expect } from '@playwright/test';

/* فحص صحة الصفحات الرئيسية في وضع التجربة (SUPABASE_URL/API_URL فاضيين من support/serve.mjs):
   بيفشل لو ظهر أي console error أو pageerror أو request فاشل/4xx/5xx، أو لو الصفحة طلعت فاضية.
   المسموح الوحيد: خطوط جوجل (بتتقفل عمدًا عشان الاختبار ميعتمدش على نت). أي طلب خارجي تاني = فشل،
   لأن وضع التجربة المفروض ميكلّمش Supabase ولا الـ API. تحذيرات WebGL (warning مش error) بتتجاهل. */
const FONT_HOSTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (FONT_HOSTS.test(r.request().url()) ? r.abort() : r.abort('failed')));
});

function watch(page) {
  const bad = [];
  const where = () => { try { return new URL(page.url()).hash || '(login)'; } catch (e) { return '?'; } };
  page.on('pageerror', (e) => bad.push(`pageerror @${where()}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const txt = m.text(), loc = m.location().url || '';
    if (/Failed to load resource/.test(txt) && FONT_HOSTS.test(loc)) return; // الخط المقفول عمدًا
    bad.push(`console.error @${where()}: ${txt}`);
  });
  page.on('requestfailed', (r) => { if (!FONT_HOSTS.test(r.url())) bad.push(`requestfailed @${where()}: ${r.url()} ${(r.failure() || {}).errorText || ''}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !FONT_HOSTS.test(r.url())) bad.push(`http ${r.status()} @${where()}: ${r.url()}`); });
  return bad;
}

async function open(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await expect(page.locator('#view')).not.toBeEmpty();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(250);
  expect((await page.locator('#view').innerText()).trim().length, `الصفحة ${hash} فاضية`).toBeGreaterThan(20);
}

test('دخول: شاشة الدخول والتسجيل بتتحمّل نضيفة', async ({ page }) => {
  const bad = watch(page);
  await page.goto('/');
  await expect(page.locator('#login-view')).toBeVisible();
  await page.locator('#t-up').click();
  await page.locator('#t-in').click();
  await page.waitForLoadState('networkidle');
  expect(bad).toEqual([]);
});

test('زائر: مكتبة، متجر، سوق، سلة (فاضية وفيها كتاب)، طلبات', async ({ page }) => {
  const bad = watch(page);
  await page.addInitScript(() => localStorage.setItem('kguest', '1'));
  await page.goto('/');
  for (const h of ['library', 'store', 'market', 'cart', 'orders']) await open(page, h);
  await open(page, 'store');
  const add = page.locator('#view [data-add]').first();
  if (await add.count()) { await add.click(); await open(page, 'cart'); }
  expect(bad).toEqual([]);
});

test('حساب عادي: مكتبة، متجر، سلة، طلبات، بيع من غير أخطاء', async ({ page }) => {
  const bad = watch(page);
  await page.goto('/');
  await page.locator('#t-up').click();
  await page.locator('#ln').fill('قارئ تجريبي');
  await page.locator('#li').fill('reader@example.com');
  await page.locator('#lp').fill('Passw0rd!123');
  await page.locator('#lgo').click();
  await expect(page.locator('#login-view')).toBeHidden();
  for (const h of ['library', 'store', 'cart', 'orders', 'sell', 'request', 'profile']) await open(page, h);
  expect(bad).toEqual([]);
});

test('أدمن (حساب admin@demo): كل أقسام اللوحة من غير أخطاء', async ({ page }) => {
  const bad = watch(page);
  await page.goto('/');
  await page.locator('#li').fill('admin@demo');
  await page.locator('#lp').fill('demo');
  await page.locator('#lgo').click();
  await expect(page.locator('#login-view')).toBeHidden();
  for (const s of ['', '/orders', '/listings', '/store', '/community', '/reviews', '/users', '/team', '/settings', '/audit']) {
    await open(page, 'admin' + s);
    await expect(page.locator('#view')).not.toContainText('مفيش صلاحية');
  }
  expect(bad).toEqual([]);
});
