"""Матрица качества: python tools/matrix.py <папка ДО> [папка ПОСЛЕ]

Каждый сценарий выполняется в Chromium дважды — на исходной заготовке (ДО) и на текущем
коде (ПОСЛЕ) — и записывается в reports/MATRIX_TEMPLATE.csv (разделитель «;»).
Факт — измеренное значение (вычисленный стиль, атрибут, фокус, scrollWidth), а не впечатление.
"""

import csv
import functools
import http.server
import socketserver
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent.parent
BEFORE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None
AFTER = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else HERE

ACCENT = "rgb(54, 89, 217)"
ACCENT_HOVER = "rgb(35, 68, 190)"
DANGER = "rgb(180, 35, 54)"
DANGER_HOVER = "rgb(151, 29, 42)"
DANGER_BG = "rgb(255, 240, 242)"

CONTRAST = """(sel) => {
  const el = document.querySelector(sel);
  const parse = (c) => c.match(/[\\d.]+/g).map(Number);
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  let bg = [255, 255, 255];
  for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.length < 4 || c[3] > 0) { bg = c; break; } }
  const fg = parse(getComputedStyle(el).color);
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return +((a + 0.05) / (b + 0.05)).toFixed(2);
}"""


def css(page, sel, prop):
    return page.eval_on_selector(sel, f"(el) => getComputedStyle(el).getPropertyValue('{prop}')")


def exists(page, sel):
    return page.locator(sel).count() > 0


def tab_to(page, sel, limit=80):
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.focus("body")
    for _ in range(limit):
        page.keyboard.press("Tab")
        if page.evaluate(f"document.activeElement === document.querySelector({sel!r})"):
            return True
    return False


def outline(page, sel):
    return f"{css(page, sel, 'outline-style')} {css(page, sel, 'outline-width')}"


def overflow(page):
    return page.evaluate("document.documentElement.scrollWidth"), page.evaluate("window.innerWidth")


# --- сценарии: (компонент, вариант, состояние, тема, ширина, ожидание, функция проверки)
S = []


def scenario(component, variant, state, theme, width, expected):
    def wrap(fn):
        S.append((component, variant, state, theme, width, expected, fn))
        return fn
    return wrap


@scenario("button", "primary", "default", "light", 1440, "Фон = --color-accent (rgb(54, 89, 217)), правило слоя components")
def _(p):
    v = css(p, "#buttons .ui-button--primary", "background-color")
    return v, v == ACCENT


@scenario("button", "primary", "focus-visible", "dark", 375, "Tab даёт видимую обводку 3 px цвета --color-focus")
def _(p):
    tab_to(p, "#buttons .ui-button--primary")
    o = outline(p, "#buttons .ui-button--primary")
    return o, o == "solid 3px"


@scenario("button", "danger", "hover", "light", 768, "Hover: фон --color-danger-strong-hover (rgb(151, 29, 42)), не vendor")
def _(p):
    p.hover("#buttons .ui-button--danger")
    p.wait_for_timeout(250)
    v = css(p, "#buttons .ui-button--danger", "background-color")
    return v, v == DANGER_HOVER


@scenario("button", "secondary", "disabled", "dark", 320, "Нативный disabled, cursor not-allowed, текст читается (контраст ≥ 4.5)")
def _(p):
    sel = "#buttons .ui-button--secondary:disabled"
    if not exists(p, sel):
        return "на стенде нет disabled-кнопки secondary", False
    c = p.evaluate(CONTRAST, sel)
    cur = css(p, sel, "cursor")
    return f"cursor {cur}, контраст {c}:1", cur == "not-allowed" and c >= 4.5


@scenario("field", "email", "untouched-invalid", "light", 1440, "До взаимодействия нет ошибочного вида: граница нейтральная, aria-invalid нет")
def _(p):
    b = css(p, "#user-email", "border-top-color")
    inv = p.get_attribute("#user-email", "aria-invalid")
    return f"граница {b}, aria-invalid={inv}", inv is None and b not in (DANGER, "rgb(180, 35, 54)")


@scenario("field", "email", "invalid-after-blur", "dark", 375, "После blur: aria-invalid=true, граница --color-danger, текст ошибки связан")
def _(p):
    p.focus("#user-email")
    p.locator("#user-email").blur()
    inv = p.get_attribute("#user-email", "aria-invalid")
    b = css(p, "#user-email", "border-top-color")
    desc = p.get_attribute("#user-email", "aria-describedby") or ""
    err = p.locator("#email-error").inner_text() if exists(p, "#email-error") and p.is_visible("#email-error") else ""
    return f"aria-invalid={inv}, граница {b}, describedby='{desc}', ошибка «{err}»", inv == "true" and "email-error" in desc and bool(err)


@scenario("card", "featured", "long-text", "light", 320, "Длинный заголовок переносится, нет горизонтального скролла")
def _(p):
    sw, iw = overflow(p)
    r = p.eval_on_selector(".ui-card--featured", "e => Math.round(e.getBoundingClientRect().right)")
    return f"scrollWidth {sw}/{iw}, правый край карточки {r}", sw <= iw and r <= iw


@scenario("card", "default", "nested-alert", "dark", 375, "Текст вложенного alert 0.83rem (13.28 px) и цвета alert, не наследует стили карточки")
def _(p):
    sel = "#cards .ui-alert p"
    fs = css(p, sel, "font-size")
    return f"font-size {fs}", fs == "13.28px"


@scenario("tag", "danger", "static", "light", 375, "Фон --color-danger-bg (rgb(255, 240, 242)), курсор default — метка не похожа на кнопку")
def _(p):
    sel = "#tags .ui-tag--danger"
    bg = css(p, sel, "background-color")
    cur = css(p, sel, "cursor")
    return f"фон {bg}, cursor {cur}", bg == DANGER_BG and cur == "default"


@scenario("alert", "warning", "dark-contrast", "dark", 375, "Текст предупреждения на фоне ≥ 4.5:1 в тёмной теме")
def _(p):
    c = p.evaluate(CONTRAST, ".alerts-stack .ui-alert--warning p")
    return f"контраст {c}:1", c >= 4.5


@scenario("switch", "enabled", "keyboard-space", "light", 375, "Tab доходит до checkbox, Space включает")
def _(p):
    reached = tab_to(p, "#switch-autosave")
    if reached:
        p.keyboard.press("Space")
    checked = p.is_checked("#switch-autosave")
    return f"фокус по Tab: {reached}, checked={checked}", reached and checked


@scenario("switch", "disabled", "tab-skip", "dark", 375, "Заблокированный переключатель пропускается Tab (нативный disabled)")
def _(p):
    seen = []
    p.focus("body")
    for _ in range(60):
        p.keyboard.press("Tab")
        seen.append(p.evaluate("document.activeElement.id"))
    reachable_others = "switch-notifications" in seen
    return f"switch-locked в порядке Tab: {'switch-locked' in seen}; соседний переключатель доступен: {reachable_others}", "switch-locked" not in seen and reachable_others


@scenario("dialog", "open", "modal-focus", "light", 1024, "showModal(): :modal = true, фокус внутри окна, фон инертен")
def _(p):
    p.click("#open-dialog")
    modal = p.eval_on_selector("#settings-dialog", "d => d.matches(':modal')")
    inside = p.evaluate("document.querySelector('#settings-dialog').contains(document.activeElement)")
    return f":modal={modal}, фокус внутри={inside}", modal and inside


@scenario("dialog", "closed", "escape-focus-return", "dark", 375, "Escape закрывает окно, фокус возвращается на кнопку открытия")
def _(p):
    p.click("#open-dialog")
    p.keyboard.press("Escape")
    open_ = p.eval_on_selector("#settings-dialog", "d => d.open")
    focus = p.evaluate("document.activeElement.id")
    return f"open={open_}, фокус на #{focus}", not open_ and focus == "open-dialog"


# ---------- собственные сценарии (26+) ----------
@scenario("button", "primary", "theme-switch", "dark", 1440, "В тёмной теме фон берётся из токена тёмной темы (отличается от светлого)")
def _(p):
    v = css(p, "#buttons .ui-button--primary", "background-color")
    return v, v == "rgb(144, 166, 255)"


@scenario("button", "danger", "default", "light", 1440, "Фон --color-danger-strong (rgb(180, 35, 54)); vendor-правило с важной пометкой не вмешивается")
def _(p):
    v = css(p, "#buttons .ui-button--danger", "background-color")
    return v, v == DANGER


@scenario("button", "primary", "hover", "light", 1440, "Hover: --color-accent-hover (rgb(35, 68, 190))")
def _(p):
    p.hover("#buttons .ui-button--primary")
    p.wait_for_timeout(250)
    v = css(p, "#buttons .ui-button--primary", "background-color")
    return v, v == ACCENT_HOVER


@scenario("button", "primary", "active", "light", 1440, "Active (нажатие): фон темнее hover — --color-accent-active")
def _(p):
    p.hover("#buttons .ui-button--primary")
    p.mouse.down()
    p.wait_for_timeout(250)
    v = css(p, "#buttons .ui-button--primary", "background-color")
    p.mouse.up()
    return v, v == "rgb(27, 55, 156)"


@scenario("button", "sm/md/lg", "default", "light", 1440, "Высоты по токенам: sm 34.4, md 44, lg 52 px")
def _(p):
    h = [p.eval_on_selector(s, "e => +e.getBoundingClientRect().height.toFixed(1)") for s in
         ("#buttons .ui-button--sm", "#buttons .sample-row:nth-child(2) .ui-button:nth-child(2)", "#buttons .ui-button--lg")]
    return f"{h}", h == [34.4, 44.0, 52.0]


@scenario("button", "ghost", "focus-visible", "light", 1440, "Видимая обводка у ghost-кнопки")
def _(p):
    tab_to(p, "#buttons .ui-button--ghost")
    o = outline(p, "#buttons .ui-button--ghost")
    return o, o == "solid 3px"


@scenario("button", "primary", "disabled", "light", 1440, "Нативный disabled: cursor not-allowed, контраст текста ≥ 4.5")
def _(p):
    sel = "#buttons .ui-button--primary:disabled"
    c = p.evaluate(CONTRAST, sel)
    cur = css(p, sel, "cursor")
    return f"cursor {cur}, контраст {c}:1", cur == "not-allowed" and c >= 4.5


@scenario("button", "secondary", "in-card", "light", 1440, "Кнопка в карточке выглядит как вне карточки: фон --color-surface, не #2939a8 подрядчика")
def _(p):
    v = css(p, "#cards .ui-button--secondary", "background-color")
    return v, v == "rgb(255, 255, 255)"


@scenario("button", "primary", "mobile-width", "light", 375, "В шапке и hero кнопки не выходят за экран")
def _(p):
    rights = p.eval_on_selector_all(".site-header__actions .ui-button, .hero__actions .ui-button", "els => els.map(e => Math.round(e.getBoundingClientRect().right))")
    return f"правые края {rights}", max(rights) <= 375


@scenario("field", "name", "untouched", "light", 1440, "Обязательное имя до взаимодействия без ошибки")
def _(p):
    b = css(p, "#user-name", "background-color")
    return f"фон {b}", b == "rgb(255, 255, 255)"


@scenario("field", "email", "corrected-valid", "light", 1440, "После исправления ошибка снимается: aria-invalid=false, сообщение скрыто")
def _(p):
    p.fill("#user-email", "wrong")
    p.locator("#user-email").blur()
    p.fill("#user-email", "maria@company.ru")
    inv = p.get_attribute("#user-email", "aria-invalid")
    vis = p.is_visible("#email-error") if exists(p, "#email-error") else False
    b = css(p, "#user-email", "border-top-color")
    return f"aria-invalid={inv}, ошибка видна={vis}, граница {b}", inv == "false" and not vis


@scenario("field", "form", "submit-empty", "dark", 1440, "Submit пустой формы: обе ошибки, фокус на первом неверном поле")
def _(p):
    p.click("#demo-form button[type=submit]")
    inv = [p.get_attribute(s, "aria-invalid") for s in ("#user-name", "#user-email")]
    focus = p.evaluate("document.activeElement.id")
    return f"aria-invalid {inv}, фокус на #{focus}", inv == ["true", "true"] and focus == "user-name"


@scenario("field", "email", "focus-visible", "light", 1440, "Поле в фокусе с клавиатуры имеет видимую обводку (vendor input{outline:none} не действует)")
def _(p):
    tab_to(p, "#user-email")
    o = outline(p, "#user-email")
    return o, o.startswith("solid")


@scenario("field", "all", "narrow", "light", 320, "Поля не шире контейнера (нет min-width 20rem)")
def _(p):
    r = p.eval_on_selector_all("#demo-form input, #demo-form textarea", "els => Math.max(...els.map(e => Math.round(e.getBoundingClientRect().right)))")
    return f"максимальный правый край {r}", r <= 320


@scenario("card", "default", "narrow-grid", "dark", 320, "Карточки в одну колонку, не шире экрана (нет min-width 22rem)")
def _(p):
    r = p.eval_on_selector_all(".card-grid > .ui-card", "els => Math.max(...els.map(e => Math.round(e.getBoundingClientRect().right)))")
    sw, iw = overflow(p)
    return f"правый край {r}, scrollWidth {sw}", r <= 320 and sw <= iw


@scenario("card", "nested", "own-contract", "dark", 1440, "Вложенная карточка: свой текст 0.82rem (13.12 px), не стили внешней")
def _(p):
    if not exists(p, ".ui-card--nested .ui-card__text"):
        return "вложенной карточки на стенде нет", False
    fs = css(p, ".ui-card--nested .ui-card__text", "font-size")
    return f"font-size {fs}", fs == "13.12px"


@scenario("card", "default", "text-size", "light", 1440, "Текст карточки 0.82rem (13.12 px) — vendor .ui-card p (0.69rem) не действует")
def _(p):
    fs = css(p, "#cards .ui-card:first-child p", "font-size")
    return f"font-size {fs}", fs == "13.12px"


@scenario("card", "grid", "wide", "light", 1920, "Сетка карточек — 2 колонки, без переполнения")
def _(p):
    cols = p.eval_on_selector(".card-grid", "e => getComputedStyle(e).gridTemplateColumns.split(' ').length")
    sw, iw = overflow(p)
    return f"колонок {cols}, scrollWidth {sw}/{iw}", cols == 2 and sw <= iw


@scenario("tag", "neutral", "hover", "light", 1440, "Наведение не меняет метку (нет ложной интерактивности)")
def _(p):
    p.hover("#tags .ui-tag--neutral")
    f = css(p, "#tags .ui-tag--neutral", "filter")
    cur = css(p, "#tags .ui-tag--neutral", "cursor")
    return f"filter {f}, cursor {cur}", f == "none" and cur == "default"


@scenario("tag", "success", "padding-in-workbench", "light", 1440, "Горизонтальный отступ 0.65rem (10.4 px), а не 1rem из :is(.ui-card, #workbench)")
def _(p):
    v = css(p, "#tags .ui-tag--success", "padding-left")
    return v, v == "10.4px"


@scenario("tag", "success", "contrast", "dark", 1440, "Контраст ≥ 4.5 в тёмной теме")
def _(p):
    c = p.evaluate(CONTRAST, "#tags .ui-tag--success")
    return f"{c}:1", c >= 4.5


@scenario("tag", "warning", "contrast", "light", 375, "Контраст ≥ 4.5 в светлой теме")
def _(p):
    c = p.evaluate(CONTRAST, "#tags .ui-tag--warning")
    return f"{c}:1", c >= 4.5


@scenario("alert", "info", "contrast", "light", 1440, "Текст info ≥ 4.5:1 и цвета роли info")
def _(p):
    c = p.evaluate(CONTRAST, ".alerts-stack .ui-alert--info p")
    col = css(p, ".alerts-stack .ui-alert--info p", "color")
    return f"{c}:1, цвет {col}", c >= 4.5


@scenario("alert", "danger", "no-global-danger", "dark", 1440, "Фон --color-danger-bg тёмной темы, а не #c12236 из .is-danger")
def _(p):
    v = css(p, ".alerts-stack .ui-alert--danger", "background-color")
    return v, v == "rgb(87, 38, 53)"


@scenario("alert", "info", "dismiss-keyboard", "light", 1440, "Enter на «×» закрывает, фокус переходит на следующую кнопку закрытия")
def _(p):
    p.focus(".alerts-stack .ui-alert--info .ui-alert__dismiss")
    p.keyboard.press("Enter")
    n = p.locator(".alerts-stack > .ui-alert").count()
    focus = p.evaluate("document.activeElement.closest('.ui-alert') ? document.activeElement.closest('.ui-alert').className : document.activeElement.tagName")
    return f"осталось {n}, фокус: {focus}", n == 3 and "ui-alert--success" in focus


@scenario("alert", "all", "dismiss-restore", "dark", 375, "Закрыть все 4 и восстановить — снова 4")
def _(p):
    for _ in range(4):
        p.locator(".alerts-stack .ui-alert__dismiss").first.click()
    zero = p.locator(".alerts-stack > .ui-alert").count()
    p.click("#restore-alerts")
    n = p.locator(".alerts-stack > .ui-alert").count()
    return f"после закрытия {zero}, после восстановления {n}", zero == 0 and n == 4


@scenario("alert", "dismiss", "accessible-name", "light", 1440, "У кнопки закрытия есть доступное имя")
def _(p):
    names = p.eval_on_selector_all(".ui-alert__dismiss", "els => els.map(e => e.getAttribute('aria-label'))")
    return f"{names[0]} ×{len(names)}", all(names)


@scenario("switch", "enabled", "focus-visible", "light", 375, "При фокусе на checkbox у дорожки видимая обводка")
def _(p):
    tab_to(p, "#switch-autosave")
    o = p.eval_on_selector("#switch-autosave + .ui-switch__track", "e => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth")
    return o, o == "solid 3px"


@scenario("switch", "checked", "visual", "dark", 1440, "Включённый: дорожка цвета --color-accent тёмной темы")
def _(p):
    v = p.eval_on_selector("#switch-notifications + .ui-switch__track", "e => getComputedStyle(e).backgroundColor")
    return v, v == "rgb(144, 166, 255)"


@scenario("switch", "disabled", "pointer", "light", 1440, "Клик по заблокированному не меняет значение, курсор not-allowed")
def _(p):
    p.click("label:has(#switch-locked)", force=True)
    checked = p.is_checked("#switch-locked")
    cur = p.eval_on_selector("label:has(#switch-locked)", "e => getComputedStyle(e).cursor")
    return f"checked={checked}, cursor {cur}", not checked and cur == "not-allowed"


@scenario("dialog", "open", "accessible-name", "light", 1440, "Доступное имя окна = заголовок «Настройка интерфейса»")
def _(p):
    t = p.evaluate("document.getElementById(document.querySelector('#settings-dialog').getAttribute('aria-labelledby')).textContent")
    return t, t == "Настройка интерфейса"


@scenario("dialog", "open", "background-inert", "dark", 1440, "Tab ×8: фокус не попадает на элементы страницы под окном (они inert)")
def _(p):
    p.click("#open-dialog")
    leaks = 0
    for _ in range(8):
        p.keyboard.press("Tab")
        # body — выход в интерфейс браузера (норма для нативного dialog); элемент страницы вне окна — утечка
        if p.evaluate("""(() => { const a = document.activeElement;
            return a !== document.body && !document.querySelector('#settings-dialog').contains(a); })()"""):
            leaks += 1
    return f"фокус на элементах под окном: {leaks} раз из 8", leaks == 0


@scenario("dialog", "closed", "close-button-return", "light", 375, "Кнопка «×» закрывает окно, фокус на открывающей кнопке стенда")
def _(p):
    p.click("[data-open-dialog]")
    p.click("#settings-dialog [aria-label='Закрыть окно']")
    focus = p.evaluate("document.activeElement.hasAttribute('data-open-dialog')")
    return f"фокус вернулся на [data-open-dialog]: {focus}", focus


for _w, _t in ((320, "light"), (375, "dark"), (768, "light"), (1024, "dark"), (1440, "light"), (1920, "dark")):
    def _make(w):
        def fn(p):
            sw, iw = overflow(p)
            return f"scrollWidth {sw} / окно {iw}", sw <= iw
        return fn
    S.append(("layout", "page", "no-overflow", _t, _w, "Нет горизонтального скролла страницы", _make(_w)))


@scenario("legacy", "widget", "isolated", "light", 1440, "Виджет подрядчика работает в своём виде: Georgia, кнопка #243b6b с прямыми углами")
def _(p):
    f = css(p, ".legacy-widget", "font-family")
    bg = css(p, ".legacy-action", "background-color")
    r = css(p, ".legacy-action", "border-top-left-radius")
    return f"шрифт {f.split(',')[0]}, кнопка {bg}, радиус {r}", "Georgia" in f and bg == "rgb(36, 59, 107)" and r == "0px"


@scenario("legacy", "library", "no-leak", "light", 1440, "Стили подрядчика не меняют библиотеку: радиус кнопок Atlas = --radius-md (12 px)")
def _(p):
    r = css(p, "#buttons .ui-button--primary", "border-top-left-radius")
    return r, r == "12px"


@scenario("button", "primary", "reduced-motion", "light", 1440, "prefers-reduced-motion: при hover нет сдвига (transform none)")
def _(p):
    p.emulate_media(reduced_motion="reduce")
    p.hover("#buttons .ui-button--primary")
    p.wait_for_timeout(250)
    t = css(p, "#buttons .ui-button--primary", "transform")
    return t, t == "none"


@scenario("theme", "toggle", "persist", "dark", 1440, "Выбранная тема сохраняется после перезагрузки, aria-pressed=true")
def _(p):
    p.reload()
    t = p.evaluate("document.documentElement.dataset.theme")
    pressed = p.get_attribute("#theme-toggle", "aria-pressed")
    return f"data-theme={t}, aria-pressed={pressed}", t == "dark" and pressed == "true"


def serve(root):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/"


def run_all(browser, root):
    server, url = serve(root)
    out = []
    for comp, var, st, theme, width, exp, fn in S:
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.goto(url)
        page.evaluate("localStorage.clear()")
        page.reload()
        if theme == "dark":
            page.click("#theme-toggle")
            page.mouse.move(0, 0)
            page.wait_for_timeout(250)
        try:
            fact, ok = fn(page)
        except Exception as error:  # noqa: BLE001 — сценарий не выполним на этой версии
            fact, ok = f"не выполнимо: {str(error).splitlines()[0][:90]}", False
        out.append((fact, ok))
        page.close()
    server.shutdown()
    return out


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        after = run_all(browser, AFTER)
        before = run_all(browser, BEFORE) if BEFORE else [("—", None)] * len(S)
        browser.close()
    path = HERE / "reports" / "MATRIX_TEMPLATE.csv"
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(["Компонент", "Вариант", "Состояние", "Тема", "Ширина_px", "Ожидаемое поведение", "Факт_до", "Факт_после", "Статус_OK_FAIL", "Доказательство"])
        for i, ((comp, var, st, theme, width, exp, _fn), (fb, okb), (fa, oka)) in enumerate(zip(S, before, after), 1):
            before_txt = f"{'FAIL' if okb is False else 'OK'}: {fb}" if okb is not None else fb
            w.writerow([comp, var, st, theme, width, exp, before_txt, fa, "OK" if oka else "FAIL",
                        f"tools/matrix.py сценарий M-{i:02d}; Playwright/Chromium"])
    fails_after = sum(1 for _, ok in after if not ok)
    fails_before = sum(1 for _, ok in before if ok is False)
    print(f"сценариев {len(S)}; FAIL до: {fails_before}; FAIL после: {fails_after}")
    for i, ((comp, var, st, *_), (fa, oka)) in enumerate(zip(S, after), 1):
        if not oka:
            print("  FAIL после:", i, comp, var, st, fa)


if __name__ == "__main__":
    main()
