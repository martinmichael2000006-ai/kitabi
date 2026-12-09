import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4173);

// الـ E2E ضد سيرفر ملفات ثابتة (support/serve.mjs) بإعداد "وضع تجربة" من غير Supabase ولا API. Chromium بس، بلغة مصرية.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, locale: 'ar-EG', viewport: { width: 1100, height: 800 }, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], locale: 'ar-EG', viewport: { width: 1100, height: 800 } } }],
  webServer: { command: 'node support/serve.mjs', url: `http://127.0.0.1:${PORT}/index.html`, env: { E2E_PORT: String(PORT) }, reuseExistingServer: !process.env.CI, timeout: 20_000 },
});
