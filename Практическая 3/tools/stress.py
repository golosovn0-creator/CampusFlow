"""
Стресс-тесты переполнения (этап E) и проверка ширины на 20 % меньше макета.

Делает скриншоты в screenshots/ и проверяет, что у страницы нет горизонтальной
прокрутки. Режимы стресс-теста задаются параметром ?stress= (см. js/dev-tools.js).

Запуск из папки «Практическая 3»:  python tools/stress.py
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'index.html').as_uri()
SHOTS = ROOT / 'screenshots'

CASES = [
    ('02-stress-title', '?stress=title', 1440, 1024),
    ('03-stress-name', '?stress=name', 1440, 1024),
    ('04-stress-url', '?stress=url', 1440, 1024),
    ('05-stress-empty', '?stress=empty', 1440, 1024),
    ('06-stress-numbers', '?stress=numbers', 1440, 1024),
    ('07-width-1152', '', 1152, 1024),  # на 20 % уже макета
    ('08-width-1152-stress', '?stress=all', 1152, 1024),
    ('09-width-768', '', 768, 1024),
    ('10-width-375', '?stress=all', 375, 900),
]

with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, query, width, height in CASES:
        page = browser.new_page(viewport={'width': width, 'height': height})
        page.goto(PAGE + query)
        page.evaluate('document.fonts.ready')
        scroll = page.evaluate('document.documentElement.scrollWidth')
        page.screenshot(path=str(SHOTS / f'{name}.png'), full_page=width < 1000)
        print(f'{name:24} viewport {width:>4}  scrollWidth {scroll:>4}  {"OK" if scroll <= width else "ПЕРЕПОЛНЕНИЕ"}')
        page.close()
    browser.close()
