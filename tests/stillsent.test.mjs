import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { judge, method, parse } from "../site/cors.js";

const ME = "https://app.example.com";
const run = (request, headers = "", status = 200) => { const h = parse(headers), r = judge({ headers: [], ...request }, { headers: h, preflight: { status, headers: h } }, ME); return [r.asks && "asks", r.arrives && "arrives", r.reads && "reads"].filter(Boolean).join(" "); };
const JSON_TYPE = [["Content-Type", "application/json"]];

test("a form arrives whatever the server says", () => {
  assert.equal(run({ method: "POST", headers: [["Content-Type", "application/x-www-form-urlencoded"]], body: true }), "arrives");
  assert.equal(run({ method: "POST", body: true }), "arrives");
  assert.equal(run({ method: "GET" }, "Access-Control-Allow-Origin: *"), "arrives reads");
});

test("others are asked for first", () => {
  assert.equal(run({ method: "DELETE" }), "asks");
  assert.equal(run({ method: "POST", headers: JSON_TYPE }), "asks");
  const ok = `Access-Control-Allow-Origin: ${ME}\nAccess-Control-Allow-Methods: DELETE\nAccess-Control-Allow-Headers: content-type`;
  assert.equal(run({ method: "DELETE" }, ok), "asks arrives reads");
  assert.equal(run({ method: "POST", headers: JSON_TYPE }, ok), "asks arrives reads");
  assert.equal(run({ method: "DELETE" }, ok, 401), "asks");
  assert.equal(run({ method: "GET", headers: [["X-Api-Key", "1"]] }, ok), "asks");
});

test("small things that stop it", () => {
  const ok = `Access-Control-Allow-Origin: ${ME}\nAccess-Control-Allow-Methods: *\nAccess-Control-Allow-Headers: *`;
  assert.equal(run({ method: "PUT", headers: JSON_TYPE }, ok), "asks arrives reads");
  assert.equal(run({ method: "PUT", cookies: true }, `${ok}\nAccess-Control-Allow-Credentials: true`), "asks");
  assert.equal(run({ method: "GET", cookies: true }, "Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true"), "arrives");
  assert.equal(run({ method: "GET" }, `Access-Control-Allow-Origin: ${ME}/`), "arrives");
  assert.equal(method("delete") + method("patch"), "DELETEpatch");
  assert.equal(run({ method: "patch" }, `Access-Control-Allow-Origin: *\nAccess-Control-Allow-Methods: PATCH`), "asks");
});

test("no-cors", () => {
  assert.equal(run({ method: "POST", headers: JSON_TYPE, quiet: true }, "Access-Control-Allow-Origin: *"), "arrives");
  assert.equal(run({ method: "DELETE", quiet: true }), "");
});

test("the command line sends OPTIONS only", async () => {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(req.method);
    res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-methods": "PUT", "access-control-allow-headers": "content-type" }).end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const cli = (...a) => new Promise((done) => { let out = ""; const p = spawn(process.execPath, [fileURLToPath(new URL("../bin/stillsent.mjs", import.meta.url)), ...a]); p.stdout.on("data", (d) => { out += d; }); p.on("close", (code) => done({ code, out })); });
  const r = await cli(`http://127.0.0.1:${server.address().port}/x`, "--json");
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.out).requests.map((x) => x.arrives), [true, true, false, true, false]);
  assert.deepEqual([...new Set(seen)], ["OPTIONS"]);
  assert.equal((await cli("nothing")).code, 2);
  assert.equal((await cli("https://a.example", "--origin", "https://a.example/x")).code, 2);
  server.close();
});
