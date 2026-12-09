import { test, expect } from '@playwright/test';
import { seedDb } from '../support/seed.js';

/* لوحة الأدمن في وضع التجربة ببيانات مزروعة (support/seed.js): الرسمتين، الترقيم، الفلاتر. */
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.addInitScript(seedDb);
  await page.goto('/');
  await page.locator('#li').fill('admin@demo');
  await page.locator('#lp').fill('demo');
  await page.locator('#lgo').click();
  await expect(page.locator('#login-view')).toBeHidden();
});
const go = async (page, h) => { await page.evaluate((x) => { location.hash = x; }, h); };

test('نظرة عامة: الرسمة الخطية + رسمة الحالات (5 أعمدة) + رسمة المبيعات بتتعرض ببيانات حقيقية', async ({ page }) => {
  await go(page, 'admin');
  await expect(page.locator('#view svg.spark')).toBeVisible();
  const status = page.locator('#view svg.chart').first();
  await expect(status).toBeVisible();
  await expect(status.locator('rect.b')).toHaveCount(5);
  const heights = await status.locator('rect.b').evaluateAll((r) => r.map((x) => +x.getAttribute('height')));
  expect(heights.every((h) => h > 0), 'كل حالة في السيد عندها طلبات').toBe(true);
  await expect(page.locator('#view svg.chart').nth(1).locator('rect.b-cat').first()).toBeVisible(); // مبيعات حسب الفئة (عروض sold)
  // الضغط على عمود الحالة بيفتح الطلبات بنفس الفلتر
  await status.locator('.cbar[data-gost="new"]').click();
  await expect(page).toHaveURL(/#admin\/orders/);
  await expect(page.locator('[data-ost="new"]')).toHaveAttribute('aria-pressed', 'true');
});

test('طلبات: الترقيم (20/صفحة افتراضيًا) والانتقال للصفحة 2 وتغيير حجم الصفحة لـ 10', async ({ page }) => {
  await go(page, 'admin/orders');
  await expect(page.locator('#olist .ocard').first()).toBeVisible();
  await expect(page.locator('#olist .ocard')).toHaveCount(20);
  await expect(page.locator('#opg .pager')).toBeVisible();
  const first1 = await page.locator('#olist .ocard').first().getAttribute('data-oid');
  await page.locator('#opg [data-pg="2"]').first().click();
  await expect(page.locator('#opg [data-pg="2"]').first()).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#olist .ocard')).toHaveCount(5); // 25 = 20 + 5
  await expect(page.locator('#olist .ocard').first()).not.toHaveAttribute('data-oid', first1);
  await page.locator('#opg [data-limit]').selectOption('10');
  await expect(page.locator('#olist .ocard')).toHaveCount(10);
  await expect(page.locator('#opg [data-pg="3"]').first()).toBeVisible(); // 25 على 10 = 3 صفحات
});

test('طلبات: فلتر الحالة والبحث والنوع بيقلّلوا النتايج صح وبيرجع "مفيش نتايج"', async ({ page }) => {
  await go(page, 'admin/orders');
  await expect(page.locator('#olist .ocard').first()).toBeVisible();
  await page.locator('[data-ost="delivered"]').click();
  await expect(page.locator('#olist .ocard')).toHaveCount(5); // 25 طلب موزّعين على 5 حالات
  expect(await page.locator('#olist .ocard .statpill.delivered').count()).toBe(5);
  await page.locator('[data-ost=""]').click();
  await page.locator('#oq').fill('عميل 7');
  await expect(page.locator('#olist .ocard')).toHaveCount(1);
  await page.locator('#oq').fill('مش موجود أبدًا');
  await expect(page.locator('#olist .empty')).toBeVisible();
  await expect(page.locator('#olist .ocard')).toHaveCount(0);
});

test('عروض: الفلتر الافتراضي "قيد المراجعة"، وبعدين الكل بترقيم 20/5، وفلتر "اتباع"', async ({ page }) => {
  await go(page, 'admin/listings');
  await expect(page.locator('#llist .ocard').first()).toBeVisible();
  await expect(page.locator('#llist .ocard')).toHaveCount(5); // pending بس: 5 من 25
  expect(await page.locator('#llist .ocard .statpill.pending').count()).toBe(5);
  await page.locator('[data-lst=""]').click();
  await expect(page.locator('#llist .ocard')).toHaveCount(20);
  await page.locator('#lpg [data-pg="2"]').first().click();
  await expect(page.locator('#llist .ocard')).toHaveCount(5);
  await page.locator('[data-lst="sold"]').click();
  await expect(page.locator('#llist .ocard')).toHaveCount(5);
  expect(await page.locator('#llist .ocard .statpill.sold').count()).toBe(5);
});
