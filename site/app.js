import { judge, method, parse } from "./cors.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const ME = "https://other.example";
const TRY = {
  json: { method: "POST", type: "application/json", headers: "", cookies: false, status: "204", answers: `Access-Control-Allow-Origin: ${ME}\nAccess-Control-Allow-Methods: POST, DELETE\nAccess-Control-Allow-Headers: content-type` },
  star: { method: "POST", type: "application/x-www-form-urlencoded", headers: "", cookies: true, status: "204", answers: "Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true" },
  delete: { method: "DELETE", type: "", headers: "", cookies: false, status: "204", answers: `Access-Control-Allow-Origin: ${ME}\nAccess-Control-Allow-Methods: GET, POST` },
};
const lane = (kind, cut, text) => el("div", { className: `lane ${kind}${cut ? " cut" : ""}` }, el("div", { className: "bar" }, text));

function go() {
  const type = $("type").value, verb = method($("method").value), headers = parse($("headers").value).filter(([k]) => k.toLowerCase() !== "content-type");
  if (type) headers.push(["Content-Type", type]);
  const answers = parse($("answers").value), origin = $("origin").value.trim() || ME;
  const r = judge({ method: verb, headers, body: false, cookies: $("cookies").checked, quiet: $("quiet").checked }, { headers: answers, preflight: { status: Number($("status").value), headers: answers } }, origin);
  $("from").textContent = origin.replace(/^https?:\/\//, "");
  const lanes = [];
  if (r.asks) lanes.push(lane("go", false, `OPTIONS  may I ${verb}?`), lane("back", !r.arrives, r.arrives ? "yes" : "not allowed"));
  if (r.arrives) lanes.push(lane("go", false, `${verb}  arrives`), lane("back", !r.reads, r.reads ? "the answer" : "the answer is held back"));
  if (!r.asks && !r.arrives) lanes.push(lane("go", true, verb));
  $("lanes").replaceChildren(...lanes);
  $("answer").textContent = r.reads ? "It arrives, and the page can read the answer." : r.arrives ? $("quiet").checked ? "No error, no answer. But it arrives." : "The console shows an error. The request arrived anyway." : r.asks ? "Stopped. Only the question arrived." : "Nothing is sent.";
  const asked = r.asks ? `The browser asks first, because ${r.reason}. ` : r.arrives ? "The browser does not ask first, because a plain form could send this too. " : "";
  $("why").textContent = asked + (r.why ?? "") + (r.arrives && !r.reads && !$("quiet").checked ? " By then your server has carried it out, unless it checks for itself." : "") + (r.dropped?.length ? ` These headers are left out: ${r.dropped.join(", ")}.` : "");
}

for (const b of document.querySelectorAll("[data-n]")) b.addEventListener("click", () => {
  const t = TRY[b.dataset.n];
  for (const k of ["method", "type", "headers", "answers", "status"]) $(k).value = t[k];
  $("cookies").checked = t.cookies; $("quiet").checked = false; $("origin").value = ME;
  go();
});
$("ask").addEventListener("input", go);
$("ask").addEventListener("submit", (e) => e.preventDefault());
go();
