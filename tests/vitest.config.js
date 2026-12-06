import { defineConfig } from 'vitest/config';

// اختبارات الوحدات للواجهة: core.js و i18n.js بتتحمّل في jsdom زي ما المتصفح بيحمّلها (سكريبتات كلاسيكية على window)
export default defineConfig({
  test: { environment: 'jsdom', include: ['unit/**/*.test.js'], environmentOptions: { jsdom: { url: 'http://localhost/' } } },
});
