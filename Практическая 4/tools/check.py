"""Проверка практической работы № 4.

Запуск из папки «Практическая 4»:  python tools/check.py
Нужны: pip install playwright pillow numpy  и  playwright install chromium.

Что делает:
  * снимает страницу на шести контрольных ширинах (screenshots/01..06);
  * кладёт рядом макет и реализацию (screenshots/compare-*.png);
  * проверяет отсутствие горизонтальной прокрутки, число колонок,
    ширину карточек и композицию блока feature;
  * сравнивает вертикальные позиции блоков с PNG-макетом;
  * снимает стресс-тесты, feature в контейнерах 450/850 px,
    auto-fit против auto-fill, фокус с клавиатуры и масштаб 200 %;
  * пишет docs/test-matrix.md.
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
DOCS = ROOT / "docs"
WIDTHS = [320, 375, 768, 1024, 1440, 1920]
URL = (ROOT / "index.html").as_uri()

METRICS_JS = """() => {
  const r = (el) => el.getBoundingClientRect();
  const doc = document.documentElement;
  const cards = [...document.querySelectorAll('.project-card')];
  const tops = new Set(cards.map((c) => Math.round(r(c).top)));
  const cols = cards.filter((c) => Math.round(r(c).top) === Math.round(r(cards[0]).top)).length;
  const filters = r(document.querySelector('.filters'));
  const projects = r(document.querySelector('.projects'));
  const copy = r(document.querySelector('.feature-copy'));
  const panel = r(document.querySelector('.feature-panel'));
  const container = r(document.querySelector('main'));
  const overflow = [...document.querySelectorAll('body *')]
    .filter((el) => r(el).right > doc.clientWidth + 0.5 && getComputedStyle(el).position !== 'absolute')
    .map((el) => el.tagName.toLowerCase() + (el.className ? '.' + el.className : ''));
  return {
    scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, height: doc.scrollHeight,
    container: [Math.round(container.left), Math.round(container.width)],
    columns: cols, rows: tops.size,
    cardWidth: +r(cards[0]).width.toFixed(1),
    cardHeights: [...new Set(cards.slice(0, cols).map((c) => +r(c).height.toFixed(1)))],
    filtersSide: filters.right <= projects.left ? 'слева' : 'над каталогом',
    featureColumns: Math.abs(copy.top - panel.top) < 40 ? 2 : 1,
    h1: getComputedStyle(document.querySelector('h1')).fontSize,
    navVisible: [...document.querySelectorAll('.site-nav a')].filter((a) => a.offsetParent).length,
    overflow: overflow.slice(0, 5),
  };
}"""


def mockup(width):
    return Image.open(ROOT / "design" / f"maket-{width}.png").convert("RGB")


def mockup_metrics(width):
    """Колонки и ширина карточки на PNG-макете: по цветным обложкам в первом ряду."""
    a = np.asarray(mockup(width)).astype(int)
    cover = np.array([0xDB, 0xEA, 0xFE])  # голубой фон первой обложки
    mask = np.abs(a - cover).max(axis=2) < 3
    top = int(np.where(mask.sum(axis=1) > 100)[0].min())
    row = a[top + 20]
    nonwhite = np.abs(row - 255).max(axis=1) > 8
    runs, start = [], None
    for x, value in enumerate(nonwhite):
        if value and start is None:
            start = x
        if not value and start is not None:
            if x - start > 120:
                runs.append((start, x - 1))
            start = None
    if start is not None and len(row) - start > 120:
        runs.append((start, len(row) - 1))
    first = runs[0]
    same_row = [run for run in runs if run[0] >= first[0]]
    return {"columns": len(same_row), "cardWidth": first[1] - first[0] + 1, "height": a.shape[0]}


def bands(img, x0=0, x1=None):
    a = np.asarray(img).astype(int)[:, x0:x1]
    rows = (np.abs(a - 255).max(axis=2) > 45).any(axis=1)
    out, start = [], None
    for y, value in enumerate(rows):
        if value and start is None:
            start = y
        if not value and start is not None:
            out.append(start)
            start = None
    return out


def side_by_side(width, impl_path, out_path, label_left="Макет", label_right="Реализация"):
    left = mockup(width)
    right = Image.open(impl_path).convert("RGB")
    height = max(left.height, right.height)
    gap = 24
    canvas = Image.new("RGB", (width * 2 + gap, height + 34), "white")
    canvas.paste(left, (0, 34))
    canvas.paste(right, (width + gap, 34))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([width, 0, width + gap - 1, height + 34], fill="#e11d48")
    draw.text((8, 10), f"{label_left} {width} px", fill="black")
    draw.text((width + gap + 8, 10), f"{label_right} {width} px", fill="black")
    scale = min(1, 2400 / canvas.width)
    if scale < 1:
        canvas = canvas.resize((int(canvas.width * scale), int(canvas.height * scale)))
    canvas.save(out_path)


def anchors(width, impl_path):
    """Сравнение вертикальных позиций ключевых блоков по пикселям: шапка, h1,
    фильтры, заголовок каталога, первая обложка, блок feature, подвал."""
    m = np.asarray(mockup(width)).astype(int)
    r = np.asarray(Image.open(impl_path).convert("RGB")).astype(int)

    def navy_top(a):
        mask = np.abs(a - np.array([0x17, 0x27, 0x4D])).max(axis=2) < 6
        ys = np.where(mask.any(axis=1))[0]
        return int(ys.min()), int(ys.max())

    def cover_top(a):
        mask = np.abs(a - np.array([0xDB, 0xEA, 0xFE])).max(axis=2) < 3
        return int(np.where(mask.sum(axis=1) > 100)[0].min())

    def first_band_after(a, y, x0=0, x1=None):
        for b in bands(Image.fromarray(a.astype("uint8")), x0, x1):
            if b > y:
                return b
        return None

    result = {}
    result["Шапка (логотип)"] = (bands(Image.fromarray(m.astype("uint8")))[0], bands(Image.fromarray(r.astype("uint8")))[0])
    result["Надзаголовок hero"] = (first_band_after(m, 70), first_band_after(r, 70))
    result["Первая обложка"] = (cover_top(m), cover_top(r))
    fm, fr = navy_top(m), navy_top(r)
    result["Блок feature, верх"] = (fm[0], fr[0])
    result["Блок feature, высота"] = (fm[1] - fm[0] + 1, fr[1] - fr[0] + 1)
    result["Подвал (текст)"] = (first_band_after(m, fm[1] + 5), first_band_after(r, fr[1] + 5))
    result["Высота страницы"] = (m.shape[0], r.shape[0])
    return result


def main():
    SHOTS.mkdir(exist_ok=True)
    DOCS.mkdir(exist_ok=True)
    report = {"widths": {}, "stress": {}, "feature": {}, "grid": {}}
    with sync_playwright() as p:
        browser = p.chromium.launch()

        def open_page(width, query="", height=900, scale=1, css=None):
            page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=scale)
            page.goto(URL + query)
            if css:
                page.add_style_tag(content=css)
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(150)
            return page

        # 1. шесть контрольных ширин
        for i, width in enumerate(WIDTHS, 1):
            page = open_page(width)
            path = SHOTS / f"0{i}-{width}px.png"
            page.screenshot(path=path, full_page=True)
            metrics = page.evaluate(METRICS_JS)
            page.close()
            metrics["mockup"] = mockup_metrics(width)
            metrics["anchors"] = anchors(width, path)
            report["widths"][width] = metrics
            side_by_side(width, path, SHOTS / f"compare-{width}px.png")

        # 2. стресс-тесты длинного контента
        stress_cases = [
            ("title", 1440, "заголовки > 70 символов"),
            ("desc", 1024, "описание 500 символов"),
            ("url", 375, "заголовок-URL без пробелов"),
            ("button", 320, "длинные надписи кнопок"),
            ("all", 320, "всё сразу"),
            ("all", 768, "всё сразу"),
        ]
        for name, width, title in stress_cases:
            page = open_page(width, f"?stress={name}")
            data = page.evaluate(METRICS_JS)
            heights = page.evaluate(
                "[...document.querySelectorAll('.project-card')].slice(0,3).map(c=>Math.round(c.getBoundingClientRect().height))"
            )
            clip = page.evaluate(
                "(() => { const g = document.querySelector('.projects').getBoundingClientRect();"
                " return {x: 0, y: Math.max(0, g.top + scrollY - 20), width: innerWidth, height: Math.min(1500, g.height + 40)}; })()"
            )
            page.screenshot(path=SHOTS / f"stress-{name}-{width}px.png", clip=clip, full_page=True)
            page.close()
            report["stress"][f"{name}@{width}"] = {
                "title": title, "scrollWidth": data["scrollWidth"], "clientWidth": data["clientWidth"],
                "columns": data["columns"], "rowHeights": heights, "overflow": data["overflow"],
            }

        # 3. feature в контейнерах 450 и 850 px (страница 1440)
        for width in (450, 850):
            page = open_page(1440, f"?feature={width}")
            data = page.evaluate(METRICS_JS)
            box = page.evaluate(
                "(() => { const f = document.querySelector('.feature').getBoundingClientRect();"
                " return {x: f.left - 12, y: f.top + scrollY - 12, width: f.width + 24, height: f.height + 24}; })()"
            )
            page.screenshot(path=SHOTS / f"feature-{width}px.png", clip=box, full_page=True)
            page.close()
            report["feature"][width] = data["featureColumns"]

        # 4. auto-fit и auto-fill при одной карточке
        for mode, query in (("auto-fit", "?cards=1"), ("auto-fill", "?cards=1&grid=fill")):
            page = open_page(1440, query)
            width = page.evaluate("document.querySelector('.project-card').getBoundingClientRect().width")
            tracks = page.evaluate("getComputedStyle(document.querySelector('.cards-grid')).gridTemplateColumns")
            clip = page.evaluate(
                "(() => { const g = document.querySelector('.cards-grid').getBoundingClientRect();"
                " return {x: g.left - 10, y: g.top + scrollY - 10, width: g.width + 20, height: g.height + 20}; })()"
            )
            page.add_style_tag(content=".cards-grid{outline:2px dashed #e11d48;outline-offset:6px}")
            page.screenshot(path=SHOTS / f"grid-{mode}-1-card.png", clip=clip, full_page=True)
            page.close()
            report["grid"][mode] = {"cardWidth": round(width, 1), "tracks": tracks}

        # 5. фокус с клавиатуры: Tab до первой ссылки «Подробнее»
        page = open_page(1440)
        order = []
        for _ in range(40):
            page.keyboard.press("Tab")
            info = page.evaluate(
                "(() => { const a = document.activeElement; return (a.className || a.tagName) + ' | ' + (a.textContent || a.value || '').trim().slice(0, 30); })()"
            )
            order.append(info)
            if "card-link" in info:
                break
        page.evaluate("document.activeElement.scrollIntoView({block:'center'})")
        page.screenshot(path=SHOTS / "focus-keyboard-1440px.png")
        outline = page.evaluate("getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth")
        page.close()
        report["focus"] = {"order": order, "outline": outline}

        # 6. масштаб 200 %: окно 1440 px при zoom 200 % = 720 CSS px, плотность 2
        page = open_page(720, scale=2)
        report["zoom200"] = page.evaluate(METRICS_JS)
        page.screenshot(path=SHOTS / "zoom-200-percent.png")
        page.close()

        # 7. дефекты «до исправления»
        before = [
            ("defect-320-overflow-before.png", 320, ".filters{grid-template-columns:none}.sidebar-title{width:auto;flex-basis:100%}", ".filters"),
            ("defect-1440-card-min-250-before.png", 1440, ":root{--card-min:250px}", ".projects"),
            ("defect-768-container-600-before.png", 768, "@container (width >= 600px){.feature__inner{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:40px;padding:20px}}", ".feature"),
            ("defect-375-sidebar-title-before.png", 375, ".sidebar-title{width:auto;flex-basis:100%}", ".filters"),
        ]
        report["before"] = {}
        for name, width, css, selector in before:
            page = open_page(width, css=css)
            data = page.evaluate(METRICS_JS)
            clip = page.evaluate(
                f"(() => {{ const g = document.querySelector('{selector}').getBoundingClientRect();"
                " return {x: 0, y: Math.max(0, g.top + scrollY - 16), width: Math.max(innerWidth, document.documentElement.scrollWidth),"
                " height: Math.min(1100, g.height + 32)}; })()"
            )
            page.set_viewport_size({"width": max(width, data["scrollWidth"]), "height": 900})
            page.screenshot(path=SHOTS / name, clip=clip, full_page=True)
            page.close()
            report["before"][name] = {"scrollWidth": data["scrollWidth"], "columns": data["columns"], "featureColumns": data["featureColumns"]}

        browser.close()

    (DOCS / "check-results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    write_matrix(report)
    for width, m in report["widths"].items():
        print(width, "scroll", m["scrollWidth"], "cols", m["columns"], "/", m["mockup"]["columns"],
              "card", m["cardWidth"], "/", m["mockup"]["cardWidth"], "feature", m["featureColumns"],
              "filters", m["filtersSide"], "h", m["height"], "/", m["mockup"]["height"], m["overflow"])
    print(json.dumps({k: v for k, v in report.items() if k not in ("widths",)}, ensure_ascii=False, indent=1))


def write_matrix(report):
    lines = [
        "# Тестовая матрица",
        "",
        "Сгенерировано `tools/check.py` (Chromium, zoom 100 %). Макет — PNG из `design/`.",
        "",
        "| Ширина | Колонки (реализация / макет) | Ширина карточки, px | Фильтры | Feature | Горизонтальная прокрутка | Высота страницы (реализация / макет) |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for width, m in report["widths"].items():
        scroll = "нет" if m["scrollWidth"] <= m["clientWidth"] else f"ЕСТЬ ({m['scrollWidth']} px)"
        lines.append(
            f"| {width} px | {m['columns']} / {m['mockup']['columns']} | {m['cardWidth']} / {m['mockup']['cardWidth']} | "
            f"{m['filtersSide']} | {m['featureColumns']} кол. | {scroll} | {m['height']} / {m['mockup']['height']} |"
        )
    lines += ["", "## Положение блоков по вертикали, px (макет → реализация)", ""]
    names = list(next(iter(report["widths"].values()))["anchors"].keys())
    lines.append("| Блок | " + " | ".join(f"{w}" for w in report["widths"]) + " |")
    lines.append("| --- |" + " --- |" * len(report["widths"]))
    for name in names:
        cells = []
        for m in report["widths"].values():
            a, b = m["anchors"][name]
            cells.append(f"{a} → {b} ({b - a:+d})")
        lines.append(f"| {name} | " + " | ".join(cells) + " |")
    lines += ["", "## Стресс-тесты", "", "| Тест | Ширина | Колонки | Высоты карточек ряда | Прокрутка |", "| --- | --- | --- | --- | --- |"]
    for key, s in report["stress"].items():
        name, width = key.split("@")
        scroll = "нет" if s["scrollWidth"] <= s["clientWidth"] else "ЕСТЬ"
        lines.append(f"| {s['title']} (`?stress={name}`) | {width} px | {s['columns']} | {s['rowHeights']} | {scroll} |")
    lines += [
        "",
        "## Container Query и auto-fit",
        "",
        f"- Feature в контейнере 450 px: {report['feature'][450]} колонка; 850 px: {report['feature'][850]} колонки.",
        f"- Одна карточка, auto-fit: ширина {report['grid']['auto-fit']['cardWidth']} px (треки `{report['grid']['auto-fit']['tracks']}`).",
        f"- Одна карточка, auto-fill: ширина {report['grid']['auto-fill']['cardWidth']} px (треки `{report['grid']['auto-fill']['tracks']}`).",
        f"- Масштаб 200 % (720 CSS px): колонок {report['zoom200']['columns']}, прокрутка {'нет' if report['zoom200']['scrollWidth'] <= report['zoom200']['clientWidth'] else 'есть'}.",
        f"- Фокус: обводка `{report['focus']['outline']}`, до первой «Подробнее» {len(report['focus']['order'])} нажатий Tab.",
    ]
    (DOCS / "test-matrix.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
