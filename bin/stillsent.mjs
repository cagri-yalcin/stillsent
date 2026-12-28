#!/usr/bin/env node
import { parseArgs } from "node:util";
import { judge } from "../site/cors.js";

const HELP = `stillsent ADDRESS [--origin SITE]     what can a page of another website send to your API?

  stillsent https://api.example.com/orders/7
  stillsent https://api.example.com/orders/7 --origin https://app.example.com

It asks the way a browser asks, with OPTIONS requests only. Nothing is ordered, changed or deleted.
From the answers it works out which requests of such a page would arrive.

  --origin SITE   the website that the page belongs to (default: https://other.example)
  --cookies       the page sends cookies along (credentials: "include")
  --json          print the result as JSON
  --help          show this

Exit code: 0 it ran, 2 could not run`;

const stop = (why) => { console.error(`stillsent: ${why}`); process.exit(2); };
const clean = (t) => t.replace(/[\p{Cc}\p{Cf}]/gu, "?");
let args;
try { args = parseArgs({ allowPositionals: true, options: { origin: { type: "string", default: "https://other.example" }, cookies: { type: "boolean" }, json: { type: "boolean" }, help: { type: "boolean" } } }); } catch (e) { stop(e.message); }
const { values: o, positionals } = args;
if (o.help) { console.log(HELP); process.exit(0); }
if (positionals.length !== 1) stop("give one address; --help shows how");
let url, origin;
try { url = new URL(positionals[0]); if (!/^https?:$/.test(url.protocol)) throw 0; } catch { stop("that is not an address; it starts with https://"); }
try { origin = new URL(o.origin).origin; } catch { stop("--origin takes a website, such as https://app.example.com"); }
if (origin === url.origin) stop("that is the same website; CORS is only about others");

const FORM = ["Content-Type", "application/x-www-form-urlencoded"], JSON_TYPE = ["Content-Type", "application/json"];
const TRY = [
  ["POST, as a form sends it", { method: "POST", headers: [FORM], body: true }],
  ["POST with JSON", { method: "POST", headers: [JSON_TYPE], body: true }],
  ["POST with JSON and a token", { method: "POST", headers: [JSON_TYPE, ["Authorization", "Bearer x"]], body: true }],
  ["PUT with JSON", { method: "PUT", headers: [JSON_TYPE], body: true }],
  ["DELETE", { method: "DELETE", headers: [] }],
];
const rows = [];
for (const [name, r] of TRY) {
  const request = { ...r, cookies: Boolean(o.cookies) }, simple = r.method === "POST" && r.headers.length === 1 && r.headers[0] === FORM;
  const special = r.headers.filter((h) => h !== FORM).map(([k]) => k.toLowerCase()).sort().join(",");
  let answer;
  try {
    const a = await fetch(url, { method: "OPTIONS", redirect: "manual", signal: AbortSignal.timeout(15000), headers: { origin, "access-control-request-method": r.method, ...(special ? { "access-control-request-headers": special } : {}), "user-agent": "stillsent (+https://github.com/cagri-yalcin/stillsent)" } });
    answer = { status: a.status, headers: [...a.headers] };
    await a.body?.cancel();
  } catch (e) { stop(`cannot reach ${url.origin}: ${e.cause?.code ?? e.message}`); }
  const j = judge(request, { headers: answer.headers, preflight: answer }, origin);
  rows.push({ request: name, asksFirst: j.asks, arrives: j.arrives, ...(simple ? {} : { status: answer.status }), why: j.arrives ? (j.asks ? "OPTIONS allows it" : "it is sent without asking") : j.why });
}
if (o.json) console.log(JSON.stringify({ address: url.href, origin, cookies: Boolean(o.cookies), requests: rows }, null, 2));
else {
  console.log(`A page of ${origin} sends to ${clean(url.href)}${o.cookies ? ", with cookies" : ""}\n`);
  for (const r of rows) console.log(`  ${r.request.padEnd(30)}${r.arrives ? "ARRIVES" : "stopped"}  ${clean(r.why)}`);
  console.log(`\nWhat arrives is carried out, even if the page then shows a CORS error.\nCORS is no protection for the first line. Your server has to look at the Origin header,\nat a token, or give the login cookie SameSite=Lax or Strict.`);
}
