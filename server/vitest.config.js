import { defineConfig } from 'vitest/config';

// اختبارات Vitest + supertest في vitest/*.spec.js. ملفات node:test القديمة في test/ بتفضل بـ `npm test` ومش بيلقطها Vitest.
export default defineConfig({
  test: { environment: 'node', include: ['vitest/**/*.spec.js'], testTimeout: 15000, hookTimeout: 15000 },
});
