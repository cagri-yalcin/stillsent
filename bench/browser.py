"""Lets a real browser send the requests, from one website to another. Reads cases as JSON, prints what happened.

python bench/browser.py chromium|firefox
"""

from __future__ import annotations

import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

CASES: list[dict] = []
SEEN: dict[int, list[str]] = {}
RUN = """async ([at, cases]) => Promise.all(cases.map(async ({ i, request: r }) => {
  const init = { method: r.method, headers: r.headers, credentials: r.cookies ? "include" : "omit", mode: r.quiet ? "no-cors" : "cors", cache: "no-store" };
  if (r.body) init.body = "a=1";
  try { const a = await fetch(`${at}/${i}`, init); return a.type !== "opaque"; } catch { return false; }
}))"""


class Site(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def answer(self) -> None:
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        name = self.path.strip("/").split("?")[0]
        body, status, headers = b"ok", 200, []
        if name.isdigit():
            server = CASES[int(name)]["server"]
            asked = self.command == "OPTIONS" and self.headers.get("Access-Control-Request-Method")
            SEEN.setdefault(int(name), []).append("asked" if asked else self.command)
            headers = server["preflight"]["headers"] if asked else server["headers"]
            status = server["preflight"]["status"] if asked else 200
        self.send_response(status)
        for key, value in headers:
            self.send_header(key, value)
        if status == 204 or self.command == "HEAD":
            body = b""
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def __getattr__(self, name: str) -> object:
        if name.startswith("do_"):
            return self.answer
        raise AttributeError(name)

    def log_message(self, *_: object) -> None:
        pass


def main() -> None:
    CASES.extend(json.load(sys.stdin))
    server = ThreadingHTTPServer(("127.0.0.1", 8480), Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    out = []
    with sync_playwright() as play:
        browser = getattr(play, sys.argv[1]).launch()
        page = browser.new_page()
        page.goto("http://localhost:8480/page")
        for start in range(0, len(CASES), 60):
            part = [{"i": i, "request": CASES[i]["request"]} for i in range(start, min(start + 60, len(CASES)))]
            reads = page.evaluate(RUN, ["http://127.0.0.1:8480", part])
            for c, read in zip(part, reads, strict=True):
                seen = SEEN.get(c["i"], [])
                out.append({"asks": "asked" in seen, "arrives": any(s != "asked" for s in seen), "reads": read})
        print(json.dumps({"version": browser.version, "answers": out}))
        browser.close()


if __name__ == "__main__":
    main()
