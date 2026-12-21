"""Автоматическая проверка тест-кейсов Project Hub (practice 07).

Запуск из папки проекта:  python tests/e2e.py
Нужны: pip install playwright  и  playwright install chromium.
Скрипт сам поднимает http.server, проходит кейсы 01–18 из test-cases.md
и два теста индивидуального варианта (V1, V2), снимает скриншоты в screenshots/
и пишет итог в tests/results.md.
"""

import functools
import http.server
import socketserver
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
KEY = "project-hub:v1"


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/"


class Suite:
    def __init__(self, browser, url):
        self.browser, self.url, self.rows = browser, url, []

    def new(self, width=1440, height=900, scheme="light", storage=None):
        ctx = self.browser.new_context(viewport={"width": width, "height": height}, color_scheme=scheme)
        if storage is not None:
            ctx.add_init_script(f"if (!sessionStorage.getItem('seeded')) {{ localStorage.setItem('{KEY}', {storage!r}); sessionStorage.setItem('seeded', '1'); }}")
        page = ctx.new_page()
        page.errors = []
        page.on("pageerror", lambda e: page.errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and page.errors.append(m.text))
        return ctx, page

    def open(self, page):
        page.goto(self.url)
        page.wait_for_selector("#projects[aria-busy='false']", state="attached")

    def record(self, case, action, expected, fact, ok):
        self.rows.append((case, action, expected, fact, "✓ пройден" if ok else "✗ не пройден"))
        print(("OK  " if ok else "FAIL"), case, fact)


def stats(page):
    return tuple(page.inner_text(s) for s in ("#total", "#working", "#done"))


def cards(page):
    return page.locator("#projects .project").count()


def add(page, title, description):
    page.click("#add")
    page.fill("#form [name=title]", title)
    page.fill("#form [name=description]", description)
    page.click("#form button[type=submit]")


def card(page, title):
    return page.locator("#projects .project", has=page.locator(".project__title", has_text=title))


def main():
    SHOTS.mkdir(exist_ok=True)
    server, url = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        s = Suite(browser, url)

        # 01–04: загрузка, поиск, фильтр, сброс
        ctx, page = s.new()
        page.goto(url)
        loading = page.inner_text("#message")
        page.wait_for_selector("#projects[aria-busy='false']", state="attached")
        s.record("01", "Первый запуск без сохранения", "8 / 3 / 2, восемь карточек",
                 f"{'/'.join(stats(page))}, карточек {cards(page)}; сначала «{loading}»",
                 stats(page) == ("8", "3", "2") and cards(page) == 8 and "Загрузка" in loading)
        page.screenshot(path=SHOTS / "01-desktop-1440.png", full_page=True)
        page.fill("#query", "ПОРТАЛ")
        s.record("02", "Поиск ПОРТАЛ", "Одна карточка", f"карточек {cards(page)}: {page.inner_text('.project__title')}", cards(page) == 1)
        page.select_option("#filter", "new")
        empty = page.inner_text("#message")
        s.record("03", "Поиск ПОРТАЛ + статус new", "Empty, кнопка сброса",
                 f"карточек {cards(page)}, «{empty}», сброс виден: {page.is_visible('#reset')}",
                 cards(page) == 0 and page.is_visible("#reset"))
        page.screenshot(path=SHOTS / "04-empty-filtered.png")
        page.click("#reset")
        s.record("04", "Сброс", "8 карточек",
                 f"карточек {cards(page)}, поиск «{page.input_value('#query')}», фильтр {page.input_value('#filter')}",
                 cards(page) == 8 and page.input_value("#query") == "" and page.input_value("#filter") == "all")

        # 05–10: форма, статусы, удаление
        add(page, "     ", "     ")
        err = page.inner_text("#form-error")
        page.screenshot(path=SHOTS / "06-dialog-error.png")
        s.record("05", "Ввод пробелов", "Ошибка, данные не добавлены",
                 f"«{err}», диалог открыт: {page.is_visible('#dialog')}, всего {stats(page)[0]}",
                 bool(err) and page.is_visible("#dialog") and stats(page)[0] == "8")
        page.keyboard.press("Escape")
        page.fill("#query", "магазин")
        page.select_option("#filter", "in_progress")  # активный фильтр перед созданием
        add(page, "Новый тестовый проект", "Проверка создания проекта")
        focus = page.evaluate("document.activeElement.id")
        s.record("06", "Создание валидного проекта", "9 / 3 / 2",
                 f"{'/'.join(stats(page))}, фильтры сброшены: {page.input_value('#filter') == 'all' and page.input_value('#query') == ''}, фокус на #{focus}",
                 stats(page) == ("9", "3", "2") and page.input_value("#filter") == "all" and focus == "add")
        new_card = card(page, "Новый тестовый проект")
        new_card.locator("select").select_option("in_progress")
        s.record("07", "Новый проект в работе", "9 / 4 / 2, 50%",
                 f"{'/'.join(stats(page))}, {new_card.locator('.project__percent').inner_text()}",
                 stats(page) == ("9", "4", "2") and "50%" in new_card.locator(".project__percent").inner_text())
        page.select_option("#filter", "in_progress")  # то же при активном фильтре
        new_card.locator("select").select_option("done")
        visible_after = card(page, "Новый тестовый проект").count()
        page.select_option("#filter", "all")
        s.record("08", "Завершение проекта (при фильтре «В работе»)", "9 / 3 / 3, 100%",
                 f"{'/'.join(stats(page))}, {card(page, 'Новый тестовый проект').locator('.project__percent').inner_text()}, "
                 f"карточка ушла из фильтра: {visible_after == 0}",
                 stats(page) == ("9", "3", "3") and visible_after == 0)
        page.once("dialog", lambda d: d.dismiss())
        card(page, "Новый тестовый проект").locator("[data-action=delete]").click()
        s.record("09", "Отмена удаления", "9 проектов", f"всего {stats(page)[0]}", stats(page)[0] == "9")
        page.once("dialog", lambda d: d.accept())
        card(page, "Новый тестовый проект").locator("[data-action=delete]").click()
        focus = page.evaluate("document.activeElement.getAttribute('aria-label') || document.activeElement.id")
        s.record("10", "Подтверждение удаления", "8 / 3 / 2",
                 f"{'/'.join(stats(page))}, фокус: {focus}", stats(page) == ("8", "3", "2"))

        # 11: перезагрузка
        card(page, "Личный кабинет").locator("select").select_option("in_progress")
        page.reload()
        page.wait_for_selector("#projects[aria-busy='false']", state="attached")
        s.record("11", "Перезагрузка после изменения", "Данные сохранены",
                 f"{'/'.join(stats(page))}, «Личный кабинет»: {card(page, 'Личный кабинет').locator('select').input_value()}",
                 stats(page) == ("8", "4", "2"))
        ctx.close()

        # 12: повреждённые данные
        ctx, page = s.new(storage="{broken json")
        s.open(page)
        warn = page.inner_text("#warning") if page.is_visible("#warning") else ""
        s.record("12", "Повреждённый JSON в storage", "Предупреждение и исходные данные",
                 f"«{warn}», {'/'.join(stats(page))}", bool(warn) and stats(page) == ("8", "3", "2"))
        ctx.close()
        ctx, page = s.new(storage='{"projects":[{"id":1}],"theme":"dark"}')
        s.open(page)
        ok_struct = page.is_visible("#warning") and stats(page) == ("8", "3", "2")
        ctx.close()

        # 13: ошибка fetch
        ctx, page = s.new()
        page.route("**/data/projects.json", lambda r: r.fulfill(status=404, body="not found"))
        page.goto(url)
        page.wait_for_selector("#retry:not([hidden])")
        msg = page.inner_text("#message")
        focus = page.evaluate("document.activeElement.id")
        page.screenshot(path=SHOTS / "05-error.png")
        page.unroute("**/data/projects.json")
        page.click("#retry")
        page.wait_for_selector("#projects[aria-busy='false'] .project")
        s.record("13", "Ошибка fetch без сохранения", "Error и повтор",
                 f"«{msg}», фокус на #{focus}; после «Повторить»: {cards(page)} карточек",
                 "404" in msg and cards(page) == 8)
        ctx.close()

        # 14: Escape в диалоге
        ctx, page = s.new()
        s.open(page)
        page.click("#add")
        page.fill("#form [name=title]", "Черновик")
        page.keyboard.press("Escape")
        s.record("14", "Escape в диалоге", "Закрытие, фокус возвращён",
                 f"диалог открыт: {page.is_visible('#dialog')}, фокус на #{page.evaluate('document.activeElement.id')}, всего {stats(page)[0]}",
                 not page.is_visible("#dialog") and page.evaluate("document.activeElement.id") == "add" and stats(page)[0] == "8")

        # 15: тема
        page.click("#theme")
        page.reload()
        page.wait_for_selector("#projects[aria-busy='false']", state="attached")
        theme = page.evaluate("document.documentElement.dataset.theme")
        pressed = page.get_attribute("#theme", "aria-pressed")
        page.screenshot(path=SHOTS / "03-dark-1440.png", full_page=True)
        s.record("15", "Тёмная тема и перезагрузка", "Тема сохранена", f"data-theme={theme}, aria-pressed={pressed}",
                 theme == "dark" and pressed == "true")
        ctx.close()
        ctx, page = s.new(scheme="dark")
        s.open(page)
        sys_dark = page.get_attribute("#theme", "aria-pressed") == "true" and page.evaluate("document.documentElement.dataset.theme") is None
        ctx.close()

        # 16: ширины
        overflow = []
        for width in (320, 375, 768, 1024, 1440, 1920):
            ctx, page = s.new(width=width)
            s.open(page)
            sw = page.evaluate("document.documentElement.scrollWidth")
            cols = page.evaluate("getComputedStyle(document.querySelector('#projects')).gridTemplateColumns.split(' ').length")
            if sw > width:
                overflow.append(f"{width}: {sw}")
            if width == 375:
                page.screenshot(path=SHOTS / "02-mobile-375.png", full_page=True)
            if width == 320:
                add(page, "Очень длинное название проекта для проверки переноса " * 1 + "x" * 25, "Описание с длинным словом " + "y" * 60)
                sw2 = page.evaluate("document.documentElement.scrollWidth")
                if sw2 > width:
                    overflow.append(f"320 с длинным текстом: {sw2}")
            print(" ", width, "колонок", cols, "scrollWidth", sw)
            ctx.close()
        s.record("16", "320/375/768/1024/1440/1920 px", "Нет горизонтального переполнения",
                 "; ".join(overflow) or "на всех 6 ширинах scrollWidth = ширине окна (и с длинным текстом на 320)", not overflow)

        # 17: удалить все и перезагрузить
        ctx, page = s.new()
        s.open(page)
        page.on("dialog", lambda d: d.accept())
        while cards(page):
            page.locator("#projects [data-action=delete]").first.click()
        page.reload()
        page.wait_for_selector("#projects[aria-busy='false']", state="attached")
        s.record("17", "Удалить все и перезагрузить", "Пустой список сохранён",
                 f"карточек {cards(page)}, {'/'.join(stats(page))}, «{page.inner_text('#message')}»",
                 cards(page) == 0 and stats(page) == ("0", "0", "0"))
        page.screenshot(path=SHOTS / "07-empty-all-deleted.png")
        ctx.close()

        # 18: HTML в названии
        ctx, page = s.new()
        s.open(page)
        add(page, "<b>текст</b>", "<img src=x onerror=alert(1)> описание")
        c = card(page, "<b>текст</b>")
        s.record("18", "Ввести <b>текст</b> в название", "Отображается как текст",
                 f"заголовок «{c.locator('.project__title').inner_text()}», элементов <b> в карточке: {c.locator('b').count()}",
                 c.count() == 1 and c.locator("b").count() == 0 and not page.errors)

        # V1, V2: индивидуальный вариант 8 — отмена последнего удаления
        page.once("dialog", lambda d: d.accept())
        card(page, "Аналитическая панель").locator("[data-action=delete]").click()
        undo_text = page.inner_text("#undo-text")
        page.screenshot(path=SHOTS / "08-undo-notice.png")
        page.click("#undo-button")
        titles = page.locator(".project__title").all_inner_texts()
        page.reload()
        page.wait_for_selector("#projects[aria-busy='false']", state="attached")
        persisted = page.locator(".project__title").all_inner_texts()
        s.record("V1", "Удалить «Аналитическая панель» и нажать «Отменить удаление»",
                 "Проект возвращается на прежнее (3-е) место, счётчики 9 / 3 / 2, восстановление сохранено",
                 f"«{undo_text}»; позиция {titles.index('Аналитическая панель') + 1}, {'/'.join(stats(page))}, после F5 на месте: {persisted[2] == 'Аналитическая панель'}",
                 titles[2] == "Аналитическая панель" and stats(page) == ("9", "3", "2") and persisted[2] == "Аналитическая панель")
        page.once("dialog", lambda d: d.accept())
        card(page, "База знаний").locator("[data-action=delete]").click()
        page.once("dialog", lambda d: d.accept())
        card(page, "Личный кабинет").locator("[data-action=delete]").click()
        page.click("#undo-button")
        has_kb = card(page, "База знаний").count()
        has_lk = card(page, "Личный кабинет").count()
        s.record("V2", "Удалить два проекта подряд и нажать «Отменить»",
                 "Возвращается только последний удалённый, кнопка отмены скрывается",
                 f"«Личный кабинет» вернулся: {bool(has_lk)}, «База знаний» вернулась: {bool(has_kb)}, панель отмены видна: {page.is_visible('#undo')}",
                 has_lk == 1 and has_kb == 0 and not page.is_visible("#undo"))
        ctx.close()
        browser.close()
    server.shutdown()

    extra = [f"- Повреждённая структура (`projects:[{{id:1}}]`): предупреждение и исходные данные — {'✓' if ok_struct else '✗'}",
             f"- Без сохранённого выбора тема следует `prefers-color-scheme: dark` — {'✓' if sys_dark else '✗'}"]
    lines = ["# Результаты автоматической проверки", "", "`python tests/e2e.py` (Chromium, Playwright).", "",
             "| ID | Действие | Ожидаемый результат | Факт | Статус |", "|---|---|---|---|---|"]
    lines += [f"| {a} | {b} | {c} | {d} | {e} |".replace("<b>", "&lt;b&gt;").replace("</b>", "&lt;/b&gt;").replace("<img", "&lt;img")
              for a, b, c, d, e in s.rows]
    lines += ["", "Дополнительно:", ""] + extra
    (ROOT / "tests" / "results.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    failed = [r for r in s.rows if r[4].startswith("✗")]
    print(f"\n{len(s.rows) - len(failed)} из {len(s.rows)} пройдено", extra)
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
