import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => { await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); });

test('دخول: validation لحظي للإيميل والباسورد (رسالة + aria-invalid + data-bad) وبيتشال أول ما يتصلّح', async ({ page }) => {
  await page.goto('/');
  const em = page.locator('#li'), fe = page.locator('#fe-li');
  await expect(fe).toHaveCount(0); // مفيش رسالة قبل ما المستخدم يكتب
  await em.fill('مش-إيميل'); await em.blur();
  await expect(fe).toBeVisible();
  await expect(em).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#w-li')).toHaveAttribute('data-bad', '1');
  await em.fill('a@b.com'); // مع الكتابة بيتشال من غير blur
  await expect(fe).toBeHidden();
  await expect(em).not.toHaveAttribute('aria-invalid', 'true');
  await page.locator('#t-up').click();
  await page.locator('#lp').fill('123');
  await expect(page.locator('#fe-lp')).toBeVisible(); // تسجيل: 8 حروف على الأقل لحظيًا
  await page.locator('#lp').fill('12345678');
  await expect(page.locator('#fe-lp')).toBeHidden();
  await page.locator('#lgo').click(); // الاسم فاضي
  await expect(page.locator('#fe-ln')).toBeVisible();
  await expect(page.locator('#ln')).toBeFocused();
});

test('بيع: validation لحظي + الإرسال الفاضي بيعلّم كل الحقول وينقل الفوكس لأول حقل', async ({ page }) => {
  await page.goto('/');
  await page.locator('#t-up').click();
  await page.locator('#ln').fill('بائع تجريبي'); await page.locator('#li').fill('seller@example.com'); await page.locator('#lp').fill('Passw0rd!123');
  await page.locator('#lgo').click();
  await expect(page.locator('#login-view')).toBeHidden();
  await page.evaluate(() => { location.hash = 'sell'; });
  const price = page.locator('#sform [name=price]');
  await expect(price).toBeVisible();
  await expect(page.locator('#fe-s-price')).toHaveCount(0);
  await price.fill('abc'); await price.blur();
  await expect(page.locator('#fe-s-price')).toBeVisible();
  await expect(price).toHaveAttribute('aria-invalid', 'true');
  await price.fill('120');
  await expect(page.locator('#fe-s-price')).toBeHidden();
  await page.locator('#sgo').click();
  await expect(page.locator('#sform [name=title]')).toBeFocused();
  for (const n of ['title', 'photo', 'ok']) await expect(page.locator('#fe-s-' + n)).toBeVisible();
  await expect(page.locator('#fe-s-price')).toBeHidden(); // السعر 120 صح
});
