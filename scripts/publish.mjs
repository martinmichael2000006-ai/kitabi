#!/usr/bin/env node
// كتابي: فحص ثم نشر. الاستعمال من الـ .bat أو:  node scripts/publish.mjs [خيارات]
//
//   (من غير خيارات)  فحص كامل (server + e2e) ثم commit + push للفرع الحالي
//   --quick          فحص سريع: server (اختبارات + lint) من غير e2e ولا قاعدة بيانات
//   --db             ضيف فحوصات قاعدة البيانات (migrations + seed + اختبار 0007 + قياس الأداء). محتاج TEST_DATABASE_URL
//   --no-push        فحص بس، من غير git
//   --no-checks      نشر بس، من غير أي فحص
//   --smoke          بعد الـ push شغّل scripts/smoke.sh على FRONT_URL و API_URL (استنى الـ deploy يخلص الأول)
//   --smoke-only     smoke بس
//   --yes            من غير أسئلة
//   -m "رسالة"       رسالة الـ commit
//   --allow-remote   اسمح لفحوصات الـ DB بسيرفر مش محلي (مش Supabase أبدًا)
//
// الإعدادات (متغيرات بيئة أو ملف scripts/.env.publish، شوف publish.env.example):
//   TEST_DATABASE_URL  سيرفر Postgres محلي للفحص (بيعمل ويمسح قواعد kitabi_chk_* بنفسه)
//   FRONT_URL, API_URL روابط الموقع الحي للـ smoke
//
// الخرج كله بيتحفظ في scripts/last-run.log (ابعته لو حاجة فشلت).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };

if (has('--help') || has('-h')) {
  const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  console.log(src.slice(1, src.findIndex((l, i) => i > 0 && !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

// ── إعدادات من ملف (لو موجود) ───────────────────────────────────────────────
const envFile = path.join(ROOT, 'scripts', '.env.publish');
if (fs.existsSync(envFile)) {
  for (const l of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

// ── لوج + تشغيل أوامر ──────────────────────────────────────────────────────
const LOG = path.join(ROOT, 'scripts', 'last-run.log');
fs.writeFileSync(LOG, `# ${new Date().toISOString()}  node ${process.version}  ${args.join(' ')}\n`);
const out = (s) => { process.stdout.write(s); fs.appendFileSync(LOG, s); };

function run(cmd, cmdArgs, { cwd = ROOT, env = {} } = {}) {
  return new Promise((resolve) => {
    out(`\n$ ${cmd} ${cmdArgs.join(' ')}   [${path.relative(ROOT, cwd) || '.'}]\n`);
    const shell = isWin && (cmd === 'npm' || cmd === 'npx');
    const p = spawn(cmd, cmdArgs, { cwd, env: { ...process.env, ...env }, shell });
    p.stdout.on('data', (d) => out(d.toString()));
    p.stderr.on('data', (d) => out(d.toString()));
    p.on('error', (e) => { out(`مقدرتش أشغّل "${cmd}": ${e.message}\n`); resolve(127); });
    p.on('close', (c) => resolve(c ?? 1));
  });
}
function cap(cmd, cmdArgs, cwd = ROOT) {
  const r = spawnSync(cmd, cmdArgs, { cwd, encoding: 'utf8' });
  return { code: r.status ?? 127, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
async function ask(q) {
  if (has('--yes')) return true;
  if (!process.stdin.isTTY) return false;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const a = (await rl.question(q + ' (y/N) ')).trim().toLowerCase();
  rl.close();
  return a === 'y' || a === 'yes';
}

// ── خطوات + ملخص ───────────────────────────────────────────────────────────
const results = [];
function finish(code) {
  out('\n══════════ الملخص ══════════\n');
  for (const r of results) out(`${{ ok: '✔ نجح  ', fail: '✘ فشل  ', skip: '– اتخطّى' }[r.status]}  ${r.name}  (${r.sec}s)\n`);
  out(code === 0 ? '\nكله تمام.\n' : '\nوقفت عند أول فشل. اللوج: scripts/last-run.log\n');
  process.exit(code);
}
async function step(name, fn) {
  out(`\n━━ ${name}\n`);
  const t = Date.now();
  let status;
  try { status = (await fn()) || 'ok'; } catch (e) { out(`استثناء: ${e.stack || e.message}\n`); status = 'fail'; }
  results.push({ name, status, sec: ((Date.now() - t) / 1000).toFixed(0) });
  if (status === 'fail') finish(1);
}

async function ensureInstall(dir) {
  const stamp = path.join(dir, 'node_modules', '.package-lock.json');
  const lock = path.join(dir, 'package-lock.json');
  if (fs.existsSync(stamp) && fs.statSync(stamp).mtimeMs >= fs.statSync(lock).mtimeMs) {
    out(`${path.basename(dir)}/node_modules محدّثة، بتخطّى npm ci\n`);
    return true;
  }
  return (await run('npm', ['ci'], { cwd: dir })) === 0;
}

// ── قاعدة البيانات (محلي بس) ───────────────────────────────────────────────
function findBash() {
  if (!isWin) return 'bash';
  const cands = ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Git', 'bin', 'bash.exe')];
  const w = cap('where', ['git']);
  if (w.code === 0) { // git.exe في ...\Git\cmd أو ...\Git\mingw64\bin
    const g = w.out.split(/\r?\n/)[0];
    cands.push(path.resolve(path.dirname(g), '..', 'bin', 'bash.exe'), path.resolve(path.dirname(g), '..', '..', 'bin', 'bash.exe'));
  }
  return cands.find((p) => fs.existsSync(p)) || null;
}
const dbUrl = (base, name) => { const u = new URL(base); u.pathname = '/' + name; return u.toString(); };

async function dbStep(name, script, extra = []) {
  const base = process.env.TEST_DATABASE_URL;
  const host = new URL(base).hostname;
  const admin = dbUrl(base, 'postgres');
  const db = `kitabi_chk_${name}`;
  const bash = findBash();
  if (!bash) { out('محتاج Git Bash (بييجي مع Git for Windows) عشان سكريبتات الـ .sh. نزّل Git من git-scm.com.\n'); return 'fail'; }
  const psql = (sql) => run('psql', [admin, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', sql]);
  try {
    if ((await psql(`DROP DATABASE IF EXISTS ${db}`)) !== 0 || (await psql(`CREATE DATABASE ${db}`)) !== 0) {
      out(`مقدرتش أعمل قاعدة ${db} على ${host}. اتأكد إن اليوزر عنده CREATEDB.\n`);
      return 'fail';
    }
    return (await run(bash, [script, ...extra], { env: { DATABASE_URL: dbUrl(base, db) } })) === 0 ? 'ok' : 'fail';
  } finally {
    await psql(`DROP DATABASE IF EXISTS ${db}`);
  }
}
function dbGuard() {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) { out('محتاج TEST_DATABASE_URL (Postgres محلي). مثال بـ Docker:\n  docker run -d --name kitabi-pg -p 5432:5432 -e POSTGRES_PASSWORD=pg postgres:16\n  TEST_DATABASE_URL=postgres://postgres:pg@localhost:5432/postgres\nحطه في scripts/.env.publish.\n'); return false; }
  let host;
  try { host = new URL(base).hostname; } catch { out('TEST_DATABASE_URL مش رابط صحيح.\n'); return false; }
  if (/supabase\.(co|com)$/i.test(host) || /pooler/i.test(host)) { out(`رفضت: ${host} ده Supabase. الفحوصات بتعمل shim وبتمسح قواعد، ماتتشغّلش على الإنتاج أبدًا.\n`); return false; }
  const local = /^(localhost|127\.0\.0\.1|\[?::1\]?|host\.docker\.internal)$/.test(host);
  if (!local && !has('--allow-remote')) { out(`رفضت: ${host} مش محلي. استخدم Postgres على جهازك (أو --allow-remote لو متأكد إنه سيرفر تجارب).\n`); return false; }
  if (cap('psql', ['--version']).code !== 0) { out('psql مش موجود في PATH. نزّل PostgreSQL client (postgresql.org/download).\n'); return false; }
  return true;
}

// ── git ────────────────────────────────────────────────────────────────────
function scanStaged() {
  const bad = [];
  for (const f of cap('git', ['diff', '--cached', '--name-only']).out.split('\n').filter(Boolean)) {
    if (/(^|\/)\.env(\.[^/]*)?$/.test(f) && !/\.env\.example$/.test(f)) bad.push(f);
    if (/\.(pem|key|p12|pfx)$/.test(f) || /(^|\/)(credentials|service-account)[^/]*\.json$/.test(f)) bad.push(f);
  }
  const diff = cap('git', ['diff', '--cached', '-U0']).out;
  for (const m of diff.matchAll(/^\+.*?(eyJ[\w-]{10,})\.(eyJ[\w-]{10,})\.[\w-]+/gm)) {
    try { if (JSON.parse(Buffer.from(m[2], 'base64url').toString()).role === 'service_role') bad.push('JWT بدور service_role جوه محتوى الملفات'); } catch { /* مش JWT */ }
  }
  if (/^\+.*sb_secret_[\w-]{10,}/m.test(diff)) bad.push('مفتاح sb_secret_ جوه محتوى الملفات');
  return [...new Set(bad)];
}
async function gitPublish() {
  if (cap('git', ['rev-parse', '--is-inside-work-tree']).out !== 'true') {
    out('الفولدر ده مش git repo. اعمل git init أو clone للريبو، وضيف origin، وبعدين شغّل تاني.\n'); return 'fail';
  }
  const branch = cap('git', ['symbolic-ref', '--short', 'HEAD']).out; // شغّال حتى قبل أول commit
  if (!branch) { out('مش على فرع (detached HEAD). اعمل git checkout -b feature/<اسم> الأول.\n'); return 'fail'; }
  if (!cap('git', ['remote']).out.split('\n').includes('origin')) { out('مفيش remote اسمه origin. git remote add origin <رابط الريبو>\n'); return 'fail'; }
  if (/^(main|master)$/.test(branch)) {
    out('تنبيه: الـ rubric بيحسب الفروع والـ Pull Requests. الأحسن تشتغل على فرع feature/* وتعمل PR.\n');
    if (!(await ask(`هتنشر على ${branch} مباشرة (ده بيعمل deploy). كمّل؟`))) { out('اتلغى.\n'); return 'fail'; }
  }
  if ((await run('git', ['add', '-A'])) !== 0) return 'fail';
  const bad = scanStaged();
  if (bad.length) { out('وقفت: ملفات/أسرار ماينفعش تترفع:\n  - ' + bad.join('\n  - ') + '\n'); await run('git', ['reset', '-q']); return 'fail'; }
  if (cap('git', ['diff', '--cached', '--quiet']).code !== 0) {
    const msg = val('-m') || `update: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
    if ((await run('git', ['commit', '-m', msg])) !== 0) return 'fail';
  } else out('مفيش تعديلات جديدة للـ commit.\n');
  if ((await run('git', ['push', '-u', 'origin', branch])) !== 0) return 'fail';
  out(`\nاترفع على origin/${branch}. اللي بيحصل بعد كده:\n  - Cloudflare Pages بيبني الموقع (دقيقة أو اتنين)\n  - Render بينشر الـ API بعد ما الـ CI على GitHub يعدّي (checksPass)\n  - لما الاتنين يخلصوا: node scripts/publish.mjs --smoke-only\n`);
  return 'ok';
}

// ── الخطوات بالترتيب ───────────────────────────────────────────────────────
const smokeOnly = has('--smoke-only');
const quick = has('--quick');
const skipChecks = has('--no-checks') || smokeOnly;
const server = path.join(ROOT, 'server');
const tests = path.join(ROOT, 'tests');

if (!smokeOnly) {
  await step('Node >= 20.6', () => {
    const [maj, min] = process.versions.node.split('.').map(Number);
    if (maj < 20 || (maj === 20 && min < 6)) { out(`Node ${process.version} قديم، لازم 20.6 أو أحدث.\n`); return 'fail'; }
  });
  await step('بناء supabase/all-in-one.sql', async () => ((await run('node', [path.join('scripts', 'build-all-in-one.mjs')])) === 0 ? 'ok' : 'fail'));
}

if (!skipChecks) {
  await step('server: npm ci', async () => ((await ensureInstall(server)) ? 'ok' : 'fail'));
  await step('server: npm run test:all', async () => ((await run('npm', ['run', 'test:all'], { cwd: server })) === 0 ? 'ok' : 'fail'));
  await step('server: npm run lint', async () => ((await run('npm', ['run', 'lint'], { cwd: server })) === 0 ? 'ok' : 'fail'));
  if (quick) results.push({ name: 'tests/ e2e (Playwright)', status: 'skip', sec: '0' });
  else {
    await step('tests: npm ci', async () => ((await ensureInstall(tests)) ? 'ok' : 'fail'));
    await step('tests: playwright install chromium', async () => ((await run('npx', ['playwright', 'install', 'chromium'], { cwd: tests })) === 0 ? 'ok' : 'fail'));
    await step('tests: playwright test (3 إلى 5 دقايق)', async () => ((await run('npx', ['playwright', 'test'], { cwd: tests })) === 0 ? 'ok' : 'fail'));
  }
}

if (has('--db') && !smokeOnly) {
  await step('قاعدة البيانات: فحص الإعدادات', () => (dbGuard() ? 'ok' : 'fail'));
  await step('DB: migrations + seed (run.sh)', () => dbStep('setup', 'supabase/test/run.sh'));
  await step('DB: migrations + seed + اختبار 0007 (run-migration-tests.sh)', () => dbStep('mig', 'supabase/test/run-migration-tests.sh'));
  await step('DB: قياس الأداء (run_perf.sh، النتايج في perf-out/)', () => dbStep('perf', 'supabase/test/perf/run_perf.sh', ['perf-out']));
  out('\nنتايج الأداء في perf-out/ (before.txt و after.txt). ابعتهم عشان تتملا جداول docs/PERFORMANCE.md.\n');
}

if (!has('--no-push') && !smokeOnly) await step('git: commit + push', gitPublish);

if (has('--smoke') || smokeOnly) {
  await step('smoke test على الموقع الحي', async () => {
    if (!process.env.FRONT_URL || !process.env.API_URL) { out('محتاج FRONT_URL و API_URL (في scripts/.env.publish).\n'); return 'fail'; }
    const bash = findBash();
    if (!bash) { out('محتاج Git Bash.\n'); return 'fail'; }
    return (await run(bash, ['scripts/smoke.sh'])) === 0 ? 'ok' : 'fail';
  });
}
finish(0);
