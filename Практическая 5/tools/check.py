"""Проверка ATLAS UI Kit (практическая работа № 5).

Запуск из папки проекта:  python tools/check.py
Нужны: pip install playwright  и  playwright install chromium.
Скрипт сам поднимает http.server на свободном порту, снимает скриншоты
в screenshots/ и печатает таблицу проверок (её же пишет в docs/checks.md).
"""

import functools
import http.server
import socketserver
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
DOCS = ROOT / "docs"


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(Quiet, directory=str(ROOT))
    server = socketserver.TCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/"


CONTRAST_JS = """(pairs) => {
  const parse = (c) => c.match(/[\\d.]+/g).slice(0, 4).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c.length < 4 || c[3] > 0) return c.slice(0, 3);
    }
    return [255, 255, 255];
  };
  return pairs.map(([name, selector, prop]) => {
    const el = document.querySelector(selector);
    const fg = parse(getComputedStyle(el)[prop || 'color']).slice(0, 3);
    return [name, +ratio(fg, bgOf(prop ? el.parentElement : el)).toFixed(2)];
  });
}"""

PAIRS = [
    ["Основной текст", "h1", None],
    ["Приглушённый текст", ".hero__lead", None],
    ["Ссылка/акцент (Help Desk)", "h1 span", None],
    ["Primary-кнопка", "#demo-action", None],
    ["Secondary-кнопка", ".button--secondary", None],
    ["Ghost-кнопка", ".button--ghost", None],
    ["Текст в поле", "#email", None],
    ["Граница поля (3:1)", "#name", "borderTopColor"],
    ["Граница ошибки (3:1)", "#email", "borderTopColor"],
    ["Текст ошибки поля", "#email-error", None],
    ["Info", ".alert--info p", None],
    ["Success", ".alert--success p", None],
    ["Error", ".alert--error p", None],
    ["Warning", ".alert--warning p", None],
]


def main():
    SHOTS.mkdir(exist_ok=True)
    DOCS.mkdir(exist_ok=True)
    server, url = serve()
    rows, contrast = [], {}
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def page_for(width=1440, scheme="light", storage=None, height=900):
            ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme=scheme)
            if storage:
                ctx.add_init_script(
                    "".join(f"localStorage.setItem('{k}', '{v}');" for k, v in storage.items())
                )
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(url)
            page.wait_for_timeout(100)
            return ctx, page, errors

        def attr(page, name):
            return page.evaluate(f"document.documentElement.getAttribute('{name}')")

        def page_bg(page):
            return page.evaluate("getComputedStyle(document.body).backgroundColor")

        # --- скриншоты для сдачи
        for name, scheme, storage, width in [
            ("01-light-1440", "light", {"atlas-theme": "light"}, 1440),
            ("02-dark-1440", "light", {"atlas-theme": "dark"}, 1440),
            ("03-dark-compact-1440", "light", {"atlas-theme": "dark", "atlas-density": "compact"}, 1440),
            ("04-light-320", "light", {"atlas-theme": "light"}, 320),
            ("05-light-compact-1440", "light", {"atlas-theme": "light", "atlas-density": "compact"}, 1440),
            ("06-dark-320", "light", {"atlas-theme": "dark"}, 320),
        ]:
            ctx, page, _ = page_for(width, scheme, storage)
            page.screenshot(path=SHOTS / f"{name}.png", full_page=True)
            ctx.close()

        # --- темы и приоритет ручного выбора
        ctx, page, errors = page_for(scheme="dark")
        rows.append(("Auto + ОС dark", f"data-theme={attr(page, 'data-theme')}, фон {page_bg(page)}",
                     attr(page, "data-theme") is None and page_bg(page) == "rgb(16, 25, 35)"))
        page.select_option("#theme-select", "light")
        rows.append(("Ручной light при ОС dark", f"фон {page_bg(page)}", page_bg(page) == "rgb(246, 248, 252)"))
        page.reload()
        page.wait_for_timeout(100)
        rows.append(("Перезагрузка после выбора light",
                     f"select={page.input_value('#theme-select')}, atlas-theme={page.evaluate('localStorage.getItem(`atlas-theme`)')}",
                     page.input_value("#theme-select") == "light"))
        page.select_option("#theme-select", "auto")
        rows.append(("Возврат в auto", f"data-theme={attr(page, 'data-theme')}, фон {page_bg(page)}",
                     attr(page, "data-theme") is None and page_bg(page) == "rgb(16, 25, 35)"))
        ctx.close()

        ctx, page, _ = page_for(scheme="light", storage={"atlas-theme": "dark"})
        rows.append(("Ручной dark при ОС light", f"фон {page_bg(page)}", page_bg(page) == "rgb(16, 25, 35)"))
        ctx.close()

        ctx, page, _ = page_for(storage={"atlas-theme": "purple", "atlas-density": "huge"})
        rows.append(("Неизвестные значения в localStorage",
                     f"тема={page.input_value('#theme-select')}, плотность={page.input_value('#density-select')}",
                     page.input_value("#theme-select") == "auto" and page.input_value("#density-select") == "normal"))
        ctx.close()

        # localStorage недоступен
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        ctx.add_init_script("Object.defineProperty(window, 'localStorage', {get() { throw new Error('denied'); }});")
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(url)
        page.select_option("#theme-select", "dark")
        rows.append(("localStorage недоступен", f"ошибок JS: {len(errs)}, data-theme={attr(page, 'data-theme')}",
                     not errs and attr(page, "data-theme") == "dark"))
        ctx.close()

        # --- плотность
        ctx, page, errors = page_for(storage={"atlas-theme": "dark"})
        height = lambda: page.evaluate("document.querySelector('#demo-action').getBoundingClientRect().height")
        h_normal = height()
        page.select_option("#density-select", "compact")
        h_compact = height()
        rows.append(("Компактная плотность без перезагрузки", f"кнопка {h_normal:.0f} → {h_compact:.0f} px",
                     h_compact < h_normal))
        rows.append(("Плотность не меняет тему", f"data-theme={attr(page, 'data-theme')}, фон {page_bg(page)}",
                     attr(page, "data-theme") == "dark"))
        page.reload()
        page.wait_for_timeout(100)
        rows.append(("Плотность сохраняется отдельно", f"atlas-density={page.evaluate('localStorage.getItem(`atlas-density`)')}",
                     attr(page, "data-density") == "compact" and attr(page, "data-theme") == "dark"))
        page.select_option("#theme-select", "light")
        rows.append(("Смена темы не меняет плотность", f"data-density={attr(page, 'data-density')}",
                     attr(page, "data-density") == "compact"))
        rows.append(("Ошибок JavaScript", str(len(errors)), not errors))
        ctx.close()

        # --- изменение --color-primary
        ctx, page, _ = page_for(storage={"atlas-theme": "light"})
        page.add_style_tag(content=":root { --color-primary: #7c3aed; }")
        page.wait_for_timeout(400)  # у кнопки transition 0.15 s
        got = page.evaluate("""[...document.querySelectorAll('#demo-action, .brand__mark, .swatch__color--primary')]
            .map(e => getComputedStyle(e).backgroundColor)""")
        rows.append(("Изменение --color-primary", ", ".join(got), all(c == "rgb(124, 58, 237)" for c in got)))
        ctx.close()

        # --- переполнение на ширинах × 4 сочетания
        bad = []
        for width in (320, 375, 768, 1024, 1440):
            for theme in ("light", "dark"):
                for density in ("normal", "compact"):
                    ctx, page, _ = page_for(width, storage={"atlas-theme": theme, "atlas-density": density})
                    sw = page.evaluate("document.documentElement.scrollWidth")
                    if sw > width:
                        bad.append(f"{width}/{theme}/{density}: {sw}")
                    ctx.close()
        rows.append(("Нет горизонтального скролла: 5 ширин × 2 темы × 2 плотности", "; ".join(bad) or "20 из 20 без скролла", not bad))

        # --- клавиатура
        ctx, page, _ = page_for(storage={"atlas-theme": "dark"})
        seen = []
        for _ in range(30):
            page.keyboard.press("Tab")
            if page.evaluate("document.activeElement === document.body"):
                break
            seen.append(page.evaluate("""(() => { const a = document.activeElement; const s = getComputedStyle(a);
              return (a.id || a.className || a.tagName) + ':' + s.outlineStyle + ' ' + s.outlineWidth; })()"""))
        page.keyboard.press("Shift+Tab")
        page.keyboard.press("Shift+Tab")
        back = page.evaluate("document.activeElement.id || document.activeElement.className")
        visible = [s for s in seen if "solid 3px" in s]
        rows.append(("Tab: видимый фокус", f"{len(visible)} из {len(seen)} элементов с обводкой 3 px", len(visible) == len(seen)))
        if len(visible) != len(seen):
            print("без обводки:", [s for s in seen if "solid 3px" not in s])
        rows.append(("Shift+Tab", f"фокус вернулся на {back}", bool(back)))
        page.focus("#demo-action")
        page.keyboard.press("Tab")
        page.locator(".demo-panel").screenshot(path=SHOTS / "07-focus-dark.png")
        ctx.close()

        # --- ошибка поля
        ctx, page, _ = page_for()
        info = page.evaluate("""(() => { const e = document.querySelector('#email'); const s = getComputedStyle(e);
          return [s.borderTopWidth, e.getAttribute('aria-describedby'), document.getElementById('email-error').textContent]; })()""")
        rows.append(("Ошибка поля", f"граница {info[0]}, aria-describedby={info[1]}, текст «{info[2]}»", info[0] == "2px" and info[1] == "email-error"))
        ctx.close()

        # --- контраст
        for theme in ("light", "dark"):
            ctx, page, _ = page_for(storage={"atlas-theme": theme})
            contrast[theme] = dict(page.evaluate(CONTRAST_JS, PAIRS))
            ctx.close()
        browser.close()
    server.shutdown()

    lines = ["# Результаты проверок", "", "Сгенерировано `tools/check.py` (Chromium).", "",
             "| Условие | Результат | Итог |", "| --- | --- | --- |"]
    lines += [f"| {a} | {b} | {'✓' if ok else '✗'} |" for a, b, ok in rows]
    lines += ["", "## Контраст (WCAG 2.2 AA: текст 4.5:1, границы контролов 3:1)", "",
              "| Пара | Светлая | Тёмная |", "| --- | --- | --- |"]
    for name, _, prop in PAIRS:
        need = 3 if prop else 4.5
        cell = lambda v: f"{v}:1 {'✓' if v >= need else '✗'}"
        lines.append(f"| {name} | {cell(contrast['light'][name])} | {cell(contrast['dark'][name])} |")
    (DOCS / "checks.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
