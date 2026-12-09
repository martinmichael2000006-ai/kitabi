// كتابي: بيجمّع كل supabase/migrations/*.sql في ملف واحد (supabase/all-in-one.sql) تلزقه في Supabase > SQL Editor.
// من غير seed.sql (الـ seed بيعمل حسابات تجريبية، ماينفعش على الإنتاج). كل الـ migrations آمنة تتشغّل أكتر من مرة.
// الاستعمال:  node scripts/build-all-in-one.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'supabase', 'migrations');
const files = fs.readdirSync(dir).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
if (!files.length) { console.error('مفيش migrations في ' + dir); process.exit(1); }

const body = files
  .map((f) => `-- ===== ${f} =====\n` + fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\uFEFF/, '').trimEnd() + '\n')
  .join('\n');
fs.writeFileSync(path.join(root, 'supabase', 'all-in-one.sql'), body);
console.log(`supabase/all-in-one.sql: ${files.length} migrations (${files[0]} .. ${files[files.length - 1]})`);
