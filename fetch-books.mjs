// Downloads the 3 external books into books/ and rewires data.js so they open in the site's own reader.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const DATA = join(ROOT, "data.js");
if (!existsSync(DATA)) { console.error("Run this inside the kitabi-site folder (next to data.js)."); process.exit(1); }
mkdirSync(join(ROOT, "books"), { recursive: true });

const ITEMS = [
  { name: "كليلة ودمنة", file: "e1.pdf",
    detail: "https://archive.org/details/kalila_201403",
    pdf: "https://archive.org/download/kalila_201403/%D9%83%D9%84%D9%8A%D9%84%D8%A9%20%D9%88%20%D8%AF%D9%85%D9%86%D8%A9.pdf" },
  { name: "مقدمة ابن خلدون", file: "e2.pdf",
    detail: "https://ar.wikisource.org/wiki/%D9%85%D9%82%D8%AF%D9%85%D8%A9_%D8%A7%D8%A8%D9%86_%D8%AE%D9%84%D8%AF%D9%88%D9%86",
    pdf: "https://commons.wikimedia.org/wiki/Special:FilePath/%D9%85%D9%82%D8%AF%D9%85%D8%A9_%D8%A7%D8%A8%D9%86_%D8%AE%D9%84%D8%AF%D9%88%D9%86.pdf" },
  { name: "عصارة المتنبي", file: "e3.pdf",
    detail: "https://archive.org/details/lis_m149",
    pdf: "https://archive.org/download/lis_m149/lisanarb.com_m4904.pdf" },
];
const MAX = 90 * 1024 * 1024; // GitHub rejects files over 100 MB

let data = readFileSync(DATA, "utf8");
let changed = 0;
for (const it of ITEMS) {
  const pair = `"${it.detail}","${it.pdf}"`;
  const dest = join(ROOT, "books", it.file);
  if (!data.includes(pair)) { console.log(`- ${it.name}: already local (or changed), skipping`); continue; }
  process.stdout.write(`- ${it.name}: downloading... `);
  try {
    if (process.env.KITABI_TEST) writeFileSync(dest, "%PDF-1.4 test");
    else {
      const r = await fetch(it.pdf, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX) throw new Error("file is " + Math.round(buf.length / 1048576) + " MB, too big for GitHub (limit 100 MB), keeping the external link");
      if (!buf.slice(0, 5).toString().startsWith("%PDF")) throw new Error("not a PDF");
      writeFileSync(dest, buf);
    }
    data = data.replace(pair, `"books/${it.file}","books/${it.file}"`);
    changed++;
    console.log("ok (" + Math.round(statSync(dest).size / 1024) + " KB)");
  } catch (e) {
    if (existsSync(dest)) unlinkSync(dest);
    console.log("failed: " + e.message);
  }
}
if (changed) { writeFileSync(DATA, data); console.log(`\nDone: ${changed} book(s) now open inside the site. Run publish-kitabi.bat to deploy.`); }
else console.log("\nNothing changed.");
