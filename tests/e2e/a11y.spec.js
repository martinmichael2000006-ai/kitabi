import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import { PAGES, VIEWPORTS, blockExternal } from '../support/pages.js';

/* axe-core على الصفحات الرئيسية بـ 375/768/1440 في وضع التجربة.
   AXE_REPORT=<ملف.json>: بيكتب كل المخالفات ومبيفشلش (للمقارنة قبل/بعد).
   من غيره: بيفشل على أي مخالفة critical/serious ما عدا color-contrast (إصلاحها بيغيّر الألوان = قرار صاحب المشروع، موثّق في docs/ACCESSIBILITY.md). */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
const results = [];
/* مخالفات معروفة متوثّقة في docs/ACCESSIBILITY.md (قاعدة + عنصر) */
const KNOWN = [['label-content-name-mismatch', '#acctbtn'], ['label-content-name-mismatch', /^g\[data-gost=/]]; // الثانية: أعمدة رسمة الحالات (شوف docs/ACCESSIBILITY.md بند 5)
const isKnown = (v) => v.targets.every((t) => KNOWN.some(([id, sel]) => id === v.id && (sel instanceof RegExp ? sel.test(t) : t === sel)));

for (const v of VIEWPORTS) for (const pg of PAGES) {
  test(`axe: ${pg.name} @${v.w}`, async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: `http://127.0.0.1:${process.env.E2E_PORT || 4173}`, locale: 'ar-EG', viewport: { width: v.w, height: v.h } });
    const page = await ctx.newPage(); await blockExternal(page);
    await pg.open(page);
    const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const viol = r.violations.map((x) => ({ page: pg.name, w: v.w, id: x.id, impact: x.impact, help: x.help, nodes: x.nodes.length, targets: x.nodes.map((n) => n.target.join(' ')), sample: x.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n')[1]) }));
    results.push(...viol);
    if (process.env.AXE_REPORT) fs.writeFileSync(process.env.AXE_REPORT + '.' + pg.name + '-' + v.w, JSON.stringify(viol));
    await ctx.close();
    if (!process.env.AXE_REPORT) {
      const bad = viol.filter((x) => (x.impact === 'critical' || x.impact === 'serious') && x.id !== 'color-contrast' && !isKnown(x));
      expect(bad, JSON.stringify(bad, null, 1)).toEqual([]);
    }
  });
}
