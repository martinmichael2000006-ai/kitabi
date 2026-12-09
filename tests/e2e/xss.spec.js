import { test, expect } from '@playwright/test';

/* اختبار رجعي: قيم خبيثة في التخزين المحلي (kset) ما تتحوّلش لـ HTML/JS في نافذة الإعدادات.
   الإعدادات بتتحمّل من localStorage (وبتتزامن من السيرفر)، فلازم تتهرّب قبل ما تدخل attribute. */
test.beforeEach(async ({ page }) => { await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); });

test('إعدادات: ttsRate/ttsPitch/flipVol خبيثة ما بتنفّذش سكريبت ولا بتكسر الـ attribute', async ({ page }) => {
  const evil = '1"><img src=x onerror="window.__xss=1"><b a="';
  await page.addInitScript((v) => {
    localStorage.setItem('kguest', '1');
    localStorage.setItem('kset', JSON.stringify({ ttsRate: v, ttsPitch: v, flipVol: v }));
  }, evil);
  await page.goto('/');
  await page.locator('#gear').click();
  await expect(page.locator('.modal')).toBeVisible();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(await page.locator('.modal img[src="x"]').count()).toBe(0);
});
