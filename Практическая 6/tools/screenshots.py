"""Скриншоты стенда: python tools/screenshots.py [before|after] [папка проекта]

before — 4 исходных снимка (375 light/dark, 1440 light, открытый диалог);
after  — 6 ширин × 2 темы + открытый диалог + фокус на переключателе.
Нужны: pip install playwright; playwright install chromium.
"""

import functools
import http.server
import socketserver
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

MODE = sys.argv[1] if len(sys.argv) > 1 else "after"
ROOT = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent
OUT = Path(__file__).resolve().parent.parent / "reports" / "screenshots" / MODE


def serve(root):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server, url = serve(ROOT)
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def shot(width, theme, name, dialog=False, full=True):
            page = browser.new_page(viewport={"width": width, "height": 900})
            page.goto(url)
            page.evaluate("localStorage.clear()")
            page.reload()
            if theme == "dark":
                page.click("#theme-toggle")
                page.wait_for_timeout(300)
            if dialog:
                page.click("#open-dialog")
                page.wait_for_timeout(300)
            sw = page.evaluate("document.documentElement.scrollWidth")
            page.screenshot(path=OUT / name, full_page=full and not dialog)
            page.close()
            print(f"{name}: scrollWidth {sw} при ширине {width}")

        if MODE == "before":
            shot(375, "light", "before-375-light.png")
            shot(375, "dark", "before-375-dark.png")
            shot(1440, "light", "before-1440-light.png")
            shot(1440, "light", "before-dialog-open.png", dialog=True)
        else:
            for width in (320, 375, 768, 1024, 1440, 1920):
                for theme in ("light", "dark"):
                    shot(width, theme, f"after-{width}-{theme}.png")
            shot(1440, "light", "after-dialog-open.png", dialog=True)
            shot(375, "dark", "after-dialog-open-375-dark.png", dialog=True)
            page = browser.new_page(viewport={"width": 1024, "height": 900})
            page.goto(url)
            page.focus("#switch-autosave")
            page.keyboard.press("Space")
            page.locator("#switches").screenshot(path=OUT / "after-switch-focus.png")
            page.close()
        browser.close()
    server.shutdown()


if __name__ == "__main__":
    main()
