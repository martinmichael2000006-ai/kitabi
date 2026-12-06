import { test, expect } from '@playwright/test';

/* أي طلب لبره السيرفر المحلي (خطوط جوجل، Supabase...) بيتقفل عشان الاختبار ميعتمدش على نت ولا خدمات حقيقية.
   أخطاء "Failed to load resource" الناتجة عن ده بتتجاهل، وأي خطأ JS حقيقي بيفشّل الاختبار. */
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
});

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.url().startsWith('http://127.0.0.1') && r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); }); // أصول الموقع نفسه لازم تتحمّل
  return errors;
}

test('1) الصفحة الرئيسية بتتحمّل عربي RTL بالقائمة والـ hero من غير أخطاء JS', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => localStorage.setItem('kguest', '1')); // زائر راجع: يدخل الرئيسية على طول
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page).toHaveTitle(/كتابي/);
  await expect(page.locator('#view h1').first()).toContainText('كل كتاب ليه رف');
  const nav = page.locator('header a[href="#library"], header a[href="#store"], header a[href="#market"], header a[href="#community"]');
  await expect(nav.first()).toBeVisible();
  expect(await page.locator('header a[href="#library"]').count()).toBeGreaterThan(0);
  await expect(page.locator('#login-view')).toBeHidden();
  expect(errors).toEqual([]);
});

test('2) دخول الزائر: شاشة الدخول للزائر الجديد، و"كمّل كزائر" بيفتح الموقع وبيتفتكر بعد الريفرش', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#login-view')).toBeVisible();
  await expect(page.locator('#guest-btn')).toBeVisible();
  await expect(page.locator('#lgo')).toBeVisible(); // نموذج الدخول ظاهر برضه
  await page.locator('#guest-btn').click();
  await expect(page.locator('#login-view')).toBeHidden();
  await expect(page.locator('#view h1').first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('kguest'))).toBe('1');
  await expect(page.getByRole('link', { name: 'دخول' }).or(page.getByRole('button', { name: 'دخول' })).first()).toBeVisible(); // مفيش حساب
  await page.reload();
  await expect(page.locator('#login-view')).toBeHidden();
  await expect(page.locator('#view h1').first()).toBeVisible();
});

test('3) حماية الأدمن: الزائر على #admin بيشوف "محتاج حساب" ومفيش أي لوحة أدمن', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kguest', '1'));
  await page.goto('/#admin');
  await expect(page.locator('#view')).toContainText('محتاج حساب');
  await expect(page.locator('#view')).toContainText('سجّل دخولك بحساب الأدمن');
  await expect(page.locator('#view')).not.toContainText('لوحة الأدمن');
  await expect(page.locator('#view')).not.toContainText('نظرة عامة');
  await expect(page.locator('a[href="#admin"]')).toHaveCount(0); // مفيش رابط أدمن في القوائم
  // برضه بعد الانتقال من صفحة تانية
  await page.goto('/#library');
  await page.evaluate(() => { location.hash = '#admin'; });
  await expect(page.locator('#view')).toContainText('محتاج حساب');
});

test('4) حماية الأدمن: مستخدم عادي مسجّل (حساب تجريبي) على #admin = "مفيش صلاحية" مش لوحة الأدمن', async ({ page }) => {
  await page.goto('/');
  await page.locator('#t-up').click();
  await page.locator('#ln').fill('قارئ تجريبي');
  await page.locator('#li').fill('reader@example.com');
  await page.locator('#lp').fill('Passw0rd!123');
  await page.locator('#lgo').click();
  await expect(page.locator('#login-view')).toBeHidden();
  await page.evaluate(() => { location.hash = '#admin'; });
  await expect(page.locator('#view')).toContainText('مفيش صلاحية');
  await expect(page.locator('#view')).toContainText('الصفحة دي للأدمن بس');
  await expect(page.locator('#view')).not.toContainText('نظرة عامة');
  await expect(page.locator('a[href="#admin"]')).toHaveCount(0);
});
