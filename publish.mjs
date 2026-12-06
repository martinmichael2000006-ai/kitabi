// Kitabi: one-shot publish. GitHub + Cloudflare Pages + Supabase (DB, auth URLs, admin account).
import { spawn, execSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, rmSync, cpSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import readline from "node:readline/promises";

const ROOT = process.cwd();
const IS_WIN = process.platform === "win32";
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = async (q, def = "") => ((await rl.question(q + (def ? ` [${def}]` : "") + ": ")).trim() || def);
const log = (m = "") => console.log(m);
const step = (m) => log(`\n=== ${m} ===`);
const die = (m) => { console.error("\nX " + m); process.exit(1); };

function sh(cmd, { quiet = false } = {}) {
  return new Promise((res) => {
    const p = spawn(cmd, { shell: true, cwd: process.cwd(), stdio: ["inherit", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => { out += d; if (!quiet) process.stdout.write(d); });
    p.stderr.on("data", (d) => { out += d; if (!quiet) process.stderr.write(d); });
    p.on("close", (code) => res({ code, out }));
  });
}
const has = async (c) => (await sh(IS_WIN ? `where ${c}` : `command -v ${c}`, { quiet: true })).code === 0;

async function ensureTool(cmd, wingetId, extraPath) {
  if (await has(cmd)) return;
  if (!IS_WIN) die(`Install ${cmd} first, then run again.`);
  log(`Installing ${cmd}...`);
  await sh(`winget install --id ${wingetId} -e --accept-source-agreements --accept-package-agreements`);
  process.env.PATH += ";" + extraPath;
  if (!(await has(cmd))) die(`${cmd} was installed. Close this window and run the file again.`);
}

// ---------- read project config ----------
if (!existsSync(join(ROOT, "index.html"))) die("Put this file inside the kitabi-site folder (next to index.html).");
const cfg = readFileSync(join(ROOT, "config.js"), "utf8");
const SB_URL = (cfg.match(/SUPABASE_URL:\s*"([^"]+)"/) || [])[1];
const REF = (SB_URL || "").match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
if (!REF) die("Could not read SUPABASE_URL from config.js");

const major = Number(process.versions.node.split(".")[0]);
if (major < 18) die("Node 18+ is required. Update Node.js from nodejs.org");

// ---------- ask everything up front ----------
log("Kitabi: automatic publish. Answer these once, then it runs by itself.");
log("(A browser will open 2 times to approve GitHub and Cloudflare login.)\n");
const REPO = await ask("GitHub repo name", "kitabi");
const SITE_ONLY = process.argv.includes("--site-only");
let PAT = "", FULL = false, SECRET = "", ADMIN_EMAIL = "", ADMIN_PASS = "";
if (!SITE_ONLY) {
log("\nSupabase access token (full automation): https://supabase.com/dashboard/account/tokens");
log("Press Enter to skip it if you do not have one (limited mode, uses the secret key instead).");
PAT = await ask("Access token (sbp_...) or Enter");

if (PAT.startsWith("sbp_")) {
  try {
    const r0 = await fetch("https://api.supabase.com/v1/projects/" + REF, { headers: { Authorization: "Bearer " + PAT } });
    if (r0.ok) FULL = true;
    else log("\n! Token rejected for this project (" + r0.status + "): it is probably from a different Supabase account/organization, or has low permissions. Switching to limited mode.");
  } catch { log("\n! Could not reach Supabase to check the token. Switching to limited mode."); }
}

if (!FULL) {
  log("\nLimited mode needs the project secret key (Settings > API Keys > Secret keys, starts with sb_secret_).");
  SECRET = await ask("Secret key");
  if (!/^(sb_secret_|eyJ)/.test(SECRET)) die("That does not look like a Supabase secret/service_role key.");
}
ADMIN_EMAIL = (await ask("Your admin email for the site (new or existing account)")).toLowerCase();
ADMIN_PASS = await ask("Admin password (min 8 chars; used only if the account is new)");
if (!ADMIN_EMAIL.includes("@") || ADMIN_PASS.length < 8) die("Invalid admin email or password too short.");

}
rl.close();

await ensureTool("git", "Git.Git", "C:\\Program Files\\Git\\cmd");
await ensureTool("gh", "GitHub.cli", "C:\\Program Files\\GitHub CLI");

// ---------- Supabase helpers ----------
const MGMT = "https://api.supabase.com/v1/projects/" + REF;
async function mgmt(path, opts = {}) {
  const r = await fetch(MGMT + path, {
    ...opts,
    headers: { Authorization: "Bearer " + PAT, "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  if (!r.ok) throw new Error(`${r.status} ${typeof body === "string" ? body : JSON.stringify(body)}`);
  return body;
}
const sql = (query) => mgmt("/database/query", { method: "POST", body: JSON.stringify({ query }) });

// ---------- 1) GitHub ----------
step("1/4 GitHub");
const st = await sh("gh auth status", { quiet: true });
if (st.code !== 0) {
  log("Browser will open: log in to GitHub, type the code shown here, and approve.");
  if ((await sh("gh auth login -w -p https -s workflow")).code !== 0) die("GitHub login failed.");
} else if (!/workflow/.test(st.out)) {
  log("Adding the 'workflow' permission (needed to upload .github/workflows). Type the code shown here in the browser and approve.");
  if ((await sh("gh auth refresh -h github.com -s workflow")).code !== 0) die("Could not add the workflow permission.");
}
const login = (await sh("gh api user --jq .login", { quiet: true })).out.trim();
if (!login) die("Could not read GitHub username.");
if (!existsSync(join(ROOT, ".git"))) await sh("git init -b main", { quiet: true });
await sh("git branch -M main", { quiet: true });
if (!(await sh("git config user.email", { quiet: true })).out.trim()) {
  await sh(`git config user.email "${login}@users.noreply.github.com"`, { quiet: true });
  await sh(`git config user.name "${login}"`, { quiet: true });
}
try {
  const gi = join(ROOT, ".gitignore");
  const cur = existsSync(gi) ? readFileSync(gi, "utf8") : "";
  if (!cur.includes("backups/")) writeFileSync(gi, cur + "\n# publish script output\nbackups/\nkitabi-links.txt\n");
} catch {}
await sh("git add .", { quiet: true });
await sh('git commit -m "kitabi: publish"', { quiet: true });
const exists = (await sh(`gh repo view ${login}/${REPO}`, { quiet: true })).code === 0;
if (!exists) {
  if ((await sh(`gh repo create ${REPO} --private --source=. --remote=origin --push`)).code !== 0) die("GitHub repo creation failed.");
} else {
  if ((await sh("git remote get-url origin", { quiet: true })).code !== 0)
    await sh(`git remote add origin https://github.com/${login}/${REPO}.git`, { quiet: true });
  if ((await sh("git push -u origin main")).code !== 0) die("git push failed.");
}
const GH_LINK = `https://github.com/${login}/${REPO}`;
log("OK: " + GH_LINK);

// ---------- 2) Cloudflare Pages ----------
step("2/4 Cloudflare Pages (site + functions)");
const STAGE = join(tmpdir(), "kitabi_stage");
rmSync(STAGE, { recursive: true, force: true });
const skipDirs = new Set(["server", "supabase", "tests", "docs", "frontend", ".git", ".github", "node_modules", "patches", "backups", ".wrangler"]);
const skipFiles = new Set(["render.yaml", "CONTRACT.md", "README.md", "DEPLOY.md", "publish.mjs", "publish-kitabi.bat"]);
cpSync(ROOT, STAGE, {
  recursive: true,
  filter: (src) => {
    const rel = src.slice(ROOT.length).replace(/^[\\/]/, "");
    if (!rel) return true;
    const first = rel.split(/[\\/]/)[0];
    if (skipDirs.has(first)) return false;
    if (rel.indexOf("/") < 0 && rel.indexOf("\\") < 0 && (skipFiles.has(rel) || /^supabase_.*\.sql$/.test(rel))) return false;
    return true;
  },
});
process.chdir(STAGE);
log("Browser may open: log in to Cloudflare and approve.");
const who = await sh("npx --yes wrangler whoami", { quiet: true });
if (who.code !== 0 || /not authenticated/i.test(who.out)) {
  if ((await sh("npx --yes wrangler login")).code !== 0) die("Cloudflare login failed.");
}
const created = await sh(`npx --yes wrangler pages project create ${REPO} --production-branch main`);
let SITE = (created.out.match(/https:\/\/[a-z0-9.-]+\.pages\.dev/) || [])[0] || `https://${REPO}.pages.dev`;
const dep = await sh(`npx --yes wrangler pages deploy . --project-name ${REPO} --branch main`);
if (dep.code !== 0) die("Cloudflare deploy failed.");
const DEP_URL = (dep.out.match(/https:\/\/[a-z0-9.-]+\.pages\.dev/g) || []).pop();
process.chdir(ROOT);
// The real production URL comes from the deploy output (Cloudflare may add a suffix like kitabi-65l when the plain name is taken by someone else).
const mProd = DEP_URL && DEP_URL.match(/^https:\/\/[a-f0-9]{8}\.([a-z0-9-]+\.pages\.dev)$/);
if (mProd) SITE = "https://" + mProd[1];
else if (DEP_URL) SITE = DEP_URL;

async function up(url) { try { return (await fetch(url, { redirect: "follow" })).ok; } catch { return false; } }
let live = false;
for (let i = 0; i < 12 && !live; i++) { live = await up(SITE); if (!live) await new Promise((r) => setTimeout(r, 5000)); }
if (!live && DEP_URL && (await up(DEP_URL))) { SITE = DEP_URL; live = true; }
log(live ? "OK: " + SITE : "Deployed, but could not confirm the site URL yet: " + SITE);

const MANUAL = [];
if (!SITE_ONLY) {
// ---------- Supabase ----------
const migDir = join(ROOT, "supabase", "migrations");
const files = readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
let service = SECRET;
const authHeaders = (k) => (k.startsWith("eyJ") ? { apikey: k, Authorization: "Bearer " + k } : { apikey: k });

if (FULL) {
  step("3/4 Supabase database");
  try {
    const tables = await sql("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'");
    if (tables.length) {
      const dir = join(ROOT, "backups", new Date().toISOString().replace(/[:.]/g, "-"));
      mkdirSync(dir, { recursive: true });
      let n = 0;
      for (const { table_name } of tables) {
        const rows = await sql(`select coalesce(json_agg(t), '[]'::json) as j from public."${table_name}" t`);
        const data = rows[0]?.j ?? [];
        if (data.length) { writeFileSync(join(dir, table_name + ".json"), JSON.stringify(data, null, 1)); n++; }
      }
      log(n ? `Backup of ${n} tables saved in ${dir}` : "No existing data to back up.");
    }
  } catch (e) { log("Backup skipped: " + e.message); }

  await sql("create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);");
  for (const f of files) {
    process.stdout.write("Applying " + f + " ... ");
    try { await sql(readFileSync(join(migDir, f), "utf8")); }
    catch (e) { die("\nMigration " + f + " failed: " + e.message); }
    const [ver, ...nm] = f.replace(/\.sql$/, "").split("_");
    await sql(`insert into supabase_migrations.schema_migrations (version, name) values ('${ver}', '${nm.join("_")}') on conflict (version) do nothing`);
    log("ok");
  }

  step("4/4 Supabase login URLs");
  const authCfg = await mgmt("/config/auth");
  const allow = new Set(String(authCfg.uri_allow_list || "").split(",").map((s) => s.trim()).filter(Boolean));
  [SITE, SITE + "/**", ...(DEP_URL ? [DEP_URL, DEP_URL + "/**"] : [])].forEach((u) => allow.add(u));
  await mgmt("/config/auth", { method: "PATCH", body: JSON.stringify({ site_url: SITE, uri_allow_list: [...allow].join(",") }) });
  log("OK: Site URL + Redirect URLs set to " + SITE);
  const keys = await mgmt("/api-keys?reveal=true");
  service = (Array.isArray(keys) ? keys : []).find((k) => k.name === "service_role")?.api_key;
  if (!service) die("Could not get the service key for creating the admin account.");
} else {
  step("3/4 Supabase (limited mode)");
  const combined = files.map((f) => `-- ===== ${f} =====\n` + readFileSync(join(migDir, f), "utf8")).join("\n\n");
  writeFileSync(join(ROOT, "supabase-all-in-one.sql"), combined);
  const probe = await fetch(SB_URL + "/rest/v1/kitabi_admins?select=user_id&limit=1", { headers: authHeaders(service) });
  log(probe.ok ? "Database tables already exist in the project." : "Database tables not found yet (status " + probe.status + ").");
  MANUAL.push("Open Supabase > SQL Editor > New query, paste the whole file supabase-all-in-one.sql (it is safe to re-run) and press Run.");
  MANUAL.push(`Open Supabase > Authentication > URL Configuration: set Site URL = ${SITE} and add ${SITE}/** to Redirect URLs.`);
}

step("Admin account");
const r = await fetch(SB_URL + "/auth/v1/admin/users", {
  method: "POST",
  headers: { ...authHeaders(service), "Content-Type": "application/json" },
  body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASS, email_confirm: true }),
});
let uid = null;
if (r.ok) { uid = (await r.json()).id; log("OK: admin account created"); }
else if (r.status === 422 || r.status === 409) {
  log("Account already exists, making it admin.");
  for (let page = 1; page <= 25 && !uid; page++) {
    const lr = await fetch(`${SB_URL}/auth/v1/admin/users?page=${page}&per_page=200`, { headers: authHeaders(service) });
    if (!lr.ok) break;
    const list = (await lr.json()).users || [];
    uid = list.find((u) => (u.email || "").toLowerCase() === ADMIN_EMAIL)?.id || null;
    if (list.length < 200) break;
  }
} else die("Could not create the admin account: " + r.status + " " + (await r.text()));
if (!uid) die("Could not find the admin user id.");
if (FULL) {
  await sql(`insert into kitabi_admins (user_id, role) values ('${uid}', 'owner') on conflict (user_id) do update set role = 'owner'`);
  log("OK: " + ADMIN_EMAIL + " is Owner/Admin");
} else {
  const ins = await fetch(SB_URL + "/rest/v1/kitabi_admins?on_conflict=user_id", {
    method: "POST",
    headers: { ...authHeaders(service), "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ user_id: uid, role: "owner" }),
  });
  if (ins.ok) log("OK: " + ADMIN_EMAIL + " is Owner/Admin");
  else {
    MANUAL.push(`After running the SQL file, run this once in SQL Editor: insert into kitabi_admins (user_id, role) values ('${uid}', 'owner') on conflict (user_id) do update set role = 'owner';`);
    log("Admin row not added yet (tables may be missing). The exact SQL is printed at the end.");
  }
}

}

// ---------- verify ----------
step("Final check");
try {
  const h = await fetch(SITE + "/api/health");
  log("/api/health -> " + h.status + " " + (await h.text()).slice(0, 120));
} catch { log("/api/health not reachable yet (try again in a minute)"); }

const summary = `Kitabi links\nSite   : ${SITE}\nGitHub : ${GH_LINK}\nAdmin  : ${ADMIN_EMAIL}\n`;
writeFileSync(join(ROOT, "kitabi-links.txt"), summary);
log("\n===== DONE =====\n" + summary);
if (MANUAL.length) { log("Still needed (limited mode, 1-2 minutes):"); MANUAL.forEach((m, i) => log((i + 1) + ") " + m)); log(""); }
try {
  if (IS_WIN) { execSync(`echo ${SITE}| clip`); execSync(`start "" "${SITE}"`); }
  else if (process.platform === "darwin") { execSync(`echo ${SITE} | pbcopy`); execSync(`open "${SITE}"`); }
  log("Site link copied to clipboard and opened.");
} catch {}
