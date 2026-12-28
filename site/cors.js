// A page of one website sends a request to another. Does it arrive, and may the page read the answer?
// Follows the Fetch standard, the way browsers carry it out.

const lower = (s) => s.toLowerCase();
const SIMPLE = ["GET", "HEAD", "POST"];
export const FORM_TYPES = ["application/x-www-form-urlencoded", "multipart/form-data", "text/plain"];

// "delete" becomes "DELETE", but "patch" stays as it is
export const method = (m) => (/^(delete|get|head|options|post|put)$/i.test(m) ? m.toUpperCase() : m);

const odd = /[\x00-\x08\x0a-\x1f"():<>?@[\\\]{}\x7f]/;

// Headers that a page may send without asking first
function plain([name, value]) {
  const v = value.trim();
  if (v.length > 128) return false;
  switch (lower(name)) {
    case "accept": return !odd.test(v);
    case "accept-language": case "content-language": return /^[0-9A-Za-z *,\-.;=]*$/.test(v);
    case "content-type": return !odd.test(v) && FORM_TYPES.includes(lower(v.split(";")[0].trim()));
    case "range": return /^bytes=\d+-\d*$/.test(v) && !(/-\d/.test(v) && Number(v.match(/=(\d+)/)[1]) > Number(v.match(/-(\d+)/)[1]));
    default: return false;
  }
}

const all = (headers, name) => headers.filter(([k]) => lower(k) === name).map(([, v]) => v.trim());
const list = (headers, name) => all(headers, name).join(",").split(",").map((x) => x.trim()).filter(Boolean);
const TOKEN = /^[!#$%&'*+.^_`|~\w-]+$/;

// May a page from this origin read an answer with these headers? Returns null, or why not
export function unreadable(headers, origin, cookies) {
  const allow = all(headers, "access-control-allow-origin");
  if (!allow.length) return "There is no Access-Control-Allow-Origin.";
  const value = allow.join(", ");
  if (value === "*") return cookies ? "Access-Control-Allow-Origin: * does not count when cookies go along." : null;
  if (value !== origin) return allow.length > 1 || value.includes(",") ? "Access-Control-Allow-Origin names more than one origin. Only one is allowed." : lower(value.replace(/\/$/, "")) === lower(origin) ? `Access-Control-Allow-Origin has to be exactly ${origin}, letter by letter and without a / at the end.` : `Access-Control-Allow-Origin is for ${value} and not for ${origin}.`;
  if (cookies && all(headers, "access-control-allow-credentials").join(", ") !== "true") return "Cookies go along, and Access-Control-Allow-Credentials: true is missing.";
  return null;
}

// request: { method, headers: [[name, value]], body: is there a text as body, cookies: credentials "include", quiet: mode "no-cors" }
// server: { headers: [[name, value]], preflight: { status, headers } }
export function judge(request, server, origin) {
  const verb = method(request.method), headers = request.headers.map(([k, v]) => [k, v]);
  if (request.body && !all(headers, "content-type").length) headers.push(["Content-Type", "text/plain;charset=UTF-8"]);
  const special = headers.filter((h) => !plain(h)).map(([k]) => lower(k));
  if (request.quiet) {
    if (!SIMPLE.includes(verb)) return { asks: false, arrives: false, reads: false, why: `mode: "no-cors" allows GET, HEAD and POST only. The browser does not even try.` };
    return { asks: false, arrives: true, reads: false, dropped: [...new Set(special)], why: `mode: "no-cors" hides the error and the answer. The request goes out all the same.` };
  }
  const asks = !SIMPLE.includes(verb) || special.length > 0;
  const reason = !SIMPLE.includes(verb) ? `${verb} is not a method that a form can send` : special.includes("content-type") ? "a form cannot send this Content-Type" : `a form cannot send the header ${special[0]}`;
  if (asks) {
    const p = server.preflight, no = unreadable(p.headers, origin, request.cookies);
    const stop = (why) => ({ asks, reason, arrives: false, reads: false, why });
    if (no) return stop(no);
    if (p.status < 200 || p.status > 299) return stop(`The answer to OPTIONS has the status ${p.status}. It has to be 200 to 299.`);
    const methods = list(p.headers, "access-control-allow-methods"), names = list(p.headers, "access-control-allow-headers");
    if (![...methods, ...names].every((x) => TOKEN.test(x))) return stop("Access-Control-Allow-Methods or -Headers cannot be read.");
    if (!SIMPLE.includes(verb) && !methods.includes(verb) && !(methods.includes("*") && !request.cookies)) return stop(methods.some((m) => lower(m) === lower(verb)) ? `Access-Control-Allow-Methods is read letter by letter, and ${verb} is not the same as ${methods.find((m) => lower(m) === lower(verb))}.` : `Access-Control-Allow-Methods does not name ${verb}.`);
    const any = names.includes("*") && !request.cookies, missing = special.find((h) => !names.some((n) => lower(n) === h) && !any);
    if (missing) return stop(`Access-Control-Allow-Headers does not name ${missing}.`);
  }
  const no = unreadable(server.headers, origin, request.cookies);
  return { asks, reason: asks ? reason : null, arrives: true, reads: !no, why: no };
}

// "Name: value" lines
export const parse = (text) => text.split(/\r?\n/).map((l) => /^\s*([!#$%&'*+.^_`|~\w-]+)\s*:\s*(.*?)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]);
