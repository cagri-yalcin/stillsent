// Random requests and random answers: a real browser and this tool have to agree on what arrives and what can be read.
import { spawnSync } from "node:child_process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { judge, method } from "../site/cors.js";

const total = Number(process.argv[2] ?? 3000), browser = process.argv[4] ?? "chromium";
let s = Number(process.argv[3] ?? 1) * 2654435761 >>> 0;
const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const pick = (l) => l[Math.floor(rnd() * l.length)], maybe = (p) => rnd() < p;
const ORIGIN = "http://localhost:8480";
const HEADERS = [["Content-Type", "application/json"], ["Content-Type", "application/x-www-form-urlencoded"], ["Content-Type", "text/plain"], ["Content-Type", "TEXT/PLAIN; charset=utf-8"], ["Content-Type", "text/plain; x=\"1\""], ["Content-Type", "multipart/form-data; boundary=x"], ["Content-Type", "text/html"],
  ["Accept", "application/json"], ["Accept", "a(b)"], ["Accept-Language", "tr-TR, en;q=0.5"], ["Accept-Language", "tr_TR"], ["Authorization", "Bearer x"], ["X-Requested-With", "XMLHttpRequest"], ["X-CSRF-Token", "1"], ["Range", "bytes=0-10"], ["Range", "bytes=-5"], ["Range", "bytes=0-1,3-4"], ["Accept", "x".repeat(129)]];
const METHODS = ["GET", "POST", "POST", "POST", "PUT", "DELETE", "PATCH", "patch", "delete", "HEAD", "post", "PURGE"];

const cors = () => {
  const h = [];
  if (maybe(0.85)) h.push(["Access-Control-Allow-Origin", pick(["*", "*", ORIGIN, ORIGIN, ORIGIN, ORIGIN, `${ORIGIN}/`, "http://other.example", "null", `${ORIGIN}, http://other.example`, "HTTP://LOCALHOST:8480"])]);
  if (maybe(0.03)) h.push(["Access-Control-Allow-Origin", ORIGIN]);
  if (maybe(0.5)) h.push(["Access-Control-Allow-Credentials", pick(["true", "true", "true", "True", "false"])]);
  if (maybe(0.7)) h.push(["Access-Control-Allow-Methods", pick(["GET, POST, PUT, DELETE, PATCH", "GET,POST,PUT,DELETE,PATCH,PURGE", "*", "GET, POST", "put, delete, patch", "DELETE", "PUT;DELETE", ""])]);
  if (maybe(0.7)) h.push(["Access-Control-Allow-Headers", pick(["Content-Type, Authorization", "content-type,authorization,x-requested-with,x-csrf-token,range,accept,accept-language", "*", "X-CSRF-Token", "Content-Type", "*, Authorization", "Content-Type Authorization"])]);
  if (maybe(0.05)) h.push(["Access-Control-Allow-Headers", "authorization"]);
  return h;
};
const cases = Array.from({ length: total }, () => {
  const m = pick(METHODS), headers = [];
  for (let n = Math.floor(rnd() * 3); n--;) { const h = pick(HEADERS); if (!headers.some(([k]) => k === h[0])) headers.push(h); }
  const h = cors();
  return {
    request: { method: m, headers, body: !["GET", "HEAD"].includes(method(m)) && maybe(0.6), cookies: maybe(0.4), quiet: maybe(0.08) },
    server: { headers: h, preflight: { status: pick([200, 204, 204, 200, 200, 401, 404, 405]), headers: maybe(0.85) ? h : cors() } },
  };
});
const run = spawnSync("python3", ["browser.py", browser], { cwd: dirname(fileURLToPath(import.meta.url)), input: JSON.stringify(cases), maxBuffer: 1 << 28 });
if (run.status) { console.error(run.stderr.toString().slice(-1500)); process.exit(2); }
const { version, answers } = JSON.parse(run.stdout.toString());
let bad = 0;
const wrong = [];
for (const what of ["asks", "arrives", "reads"]) {
  let same = 0;
  cases.forEach((c, i) => { const mine = judge(c.request, c.server, ORIGIN)[what]; if (mine === answers[i][what]) same++; else { bad++; wrong.push([JSON.stringify(c), what, answers[i][what]]); } });
  console.log(`${browser} ${version}  ${what.padEnd(8)}${same} of ${total} the same   (yes in ${answers.filter((a) => a[what]).length})`);
}
const silent = answers.filter((a) => a.arrives && !a.reads).length;
console.log(`an error in the page although the request arrived: ${silent} of ${answers.filter((a) => !a.reads).length} errors`);
wrong.sort((a, b) => a[0].length - b[0].length);
for (const w of wrong.slice(0, Number(process.env.SHOW ?? 8))) console.log("   ", w[1], "browser says", w[2], w[0]);
process.exit(bad ? 1 : 0);
