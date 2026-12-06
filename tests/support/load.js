/* بيحمّل سكريبتات الموقع الكلاسيكية (IIFE على window) داخل بيئة jsdom بالترتيب زي index.html. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

export function loadScripts(files) {
  for (const f of files) (0, eval)(read(f) + `\n//# sourceURL=${f}`);
}
