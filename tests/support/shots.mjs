/* لقطات شاشة للصفحات الرئيسية بـ 375/768/1440 → ../docs/screenshots/<page>-<width>.png
   تشغيل (من tests/): E2E_PORT=4173 node support/serve.mjs &  ثم  node support/shots.mjs */
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { PAGES, VIEWPORTS, blockExternal } from './pages.js';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots');
const BASE = `http://127.0.0.1:${process.env.E2E_PORT || 4173}`;
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const v of VIEWPORTS) for (const pg of PAGES) {
  const ctx = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', viewport: { width: v.w, height: v.h } });
  const page = await ctx.newPage(); await blockExternal(page);
  await pg.open(page);
  const file = path.join(OUT, `${pg.name}-${v.w}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log('shot', path.relative(process.cwd(), file));
  await ctx.close();
}
await browser.close();
