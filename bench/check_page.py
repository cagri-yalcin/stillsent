"""Uses the page in Chromium, on a desk and on a phone, and asks axe-core about it.

python bench/check_page.py [axe.min.js] [--pictures]
"""

from __future__ import annotations

import functools
import pathlib
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import Page, expect, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CARD = """
  form, footer, .lead, section { display: none !important }
  body { height: 630px; overflow: hidden } header, main { max-width: none; padding: 0 60px }
  h1 { font-size: 108px; padding-top: 58px } #road { grid-template-columns: 220px 1fr 220px; margin-top: 66px } .end b { font-size: 30px } .end span { font-size: 16px } .lane { height: 64px; font-size: 23px } .lanes { min-height: 214px }
"""
WIDE = """w => [...document.querySelectorAll("body *")].filter(e => e.getBoundingClientRect().right > w)
  .map(e => e.outerHTML.slice(0, 120)).slice(-3)"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_: object) -> None:
        pass


def use(page: Page, address: str) -> None:
    answer, why = page.locator("#answer"), page.locator("#why")
    page.goto(address)
    expect(answer).to_have_text("The console shows an error. The request arrived anyway.")
    expect(page.locator(".lane")).to_have_count(2)
    page.get_by_role("button", name="JSON, all in order").click()
    expect(answer).to_have_text("It arrives, and the page can read the answer.")
    expect(page.locator(".lane")).to_have_count(4)
    page.get_by_role("button", name="* with cookies").click()
    expect(why).to_contain_text("does not count when cookies go along")
    page.get_by_role("button", name="a DELETE").click()
    expect(answer).to_have_text("Stopped. Only the question arrived.")
    expect(why).to_contain_text("does not name DELETE")
    page.get_by_label('with mode: "no-cors"').check()
    expect(answer).to_have_text("Nothing is sent.")
    page.select_option("#method", "POST")
    expect(answer).to_have_text("No error, no answer. But it arrives.")
    page.fill("#origin", "<img src=x>")
    expect(page.locator("#from")).to_have_text("<img src=x>")


def main() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT / "site")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    address = f"http://127.0.0.1:{server.server_port}/"
    axe = [a for a in sys.argv[1:] if a.endswith(".js")]
    with sync_playwright() as play:
        browser = play.chromium.launch()
        for width, height in ((1280, 900), (390, 844), (320, 640)):
            page = browser.new_context(viewport={"width": width, "height": height}, bypass_csp=bool(axe)).new_page()
            said: list[str] = []
            page.on("console", lambda m, said=said: said.append(m.text))
            page.on("pageerror", lambda e, said=said: said.append(str(e)))
            outside: list[str] = []
            page.on("request", lambda r, o=outside: None if r.url.startswith((address, "data:")) else o.append(r.url))
            use(page, address)
            page.goto("about:blank")
            page.goto(address)
            for text in (None, "Access-Control-Allow-Origin: https://" + "w" * 90, "x"):
                if text:
                    page.fill("#answers", text)
                wide = page.evaluate(WIDE, width)
                assert page.evaluate("document.documentElement.scrollWidth") <= width, f"wider than {width}: {wide}"
                if axe:
                    page.evaluate(pathlib.Path(axe[0]).read_text("utf-8"))
                    found = page.evaluate("axe.run().then(r => r.violations.map(v => [v.id, v.nodes[0].html]))")
                    assert not found, found
            assert not said, said
            assert not outside, outside
            print(f"{width} x {height}: fine")
        if "--pictures" in sys.argv:
            card = browser.new_context(viewport={"width": 1200, "height": 630}, bypass_csp=True).new_page()
            card.goto(address)
            card.add_style_tag(content=CARD)
            card.evaluate("document.fonts.ready")
            card.screenshot(path=str(ROOT / "site" / "card.png"))
            demo = browser.new_page(viewport={"width": 1280, "height": 1310})
            demo.goto(address)
            demo.evaluate("document.fonts.ready")
            demo.screenshot(path=str(ROOT / "docs" / "demo.png"))
        browser.close()


if __name__ == "__main__":
    main()
