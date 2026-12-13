// Usage: node scripts/check-links.mjs  -> writes link-report.json. Free: plain HTTP HEAD/GET.
import fs from "node:fs";
import path from "node:path";
const files = ["src/lib/curriculum", "src/lib/dsa", "src/lib/videos", "src/lib/projects", "src/app"].flatMap((d) => walk(d));
function walk(d) { if (!fs.existsSync(d)) return []; return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(d, e.name)] : []); }
const urls = new Map();
for (const f of files) for (const m of fs.readFileSync(f, "utf8").matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) { const u = m[0].replace(/[.,;]+$/, ""); if (/\$\{|<slug>|localhost|w3\.org|example/.test(u)) continue; (urls.get(u) ?? urls.set(u, []).get(u)).push(f); }
const bad = []; let i = 0; const list = [...urls.keys()];
async function check(u) {
  for (const method of ["HEAD", "GET"]) {
    try { const r = await fetch(u, { method, redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "user-agent": "Mozilla/5.0 link-check" } }); if (r.status < 400) return { ok: true, status: r.status }; if (method === "GET") return { ok: false, status: r.status }; }
    catch (e) { if (method === "GET") return { ok: false, status: String(e.cause?.code ?? e.name) }; }
  }
}
await Promise.all(Array.from({ length: 12 }, async () => { while (i < list.length) { const u = list[i++]; const r = await check(u); if (!r.ok) bad.push({ url: u, status: r.status, files: [...new Set(urls.get(u))] }); } }));
fs.writeFileSync("link-report.json", JSON.stringify({ checked: list.length, failed: bad }, null, 1));
console.log(`checked ${list.length}, failed ${bad.length}`);
