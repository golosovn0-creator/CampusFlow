"""
Контроль расхождения вёрстки с макетом (этап F).

Скрипт открывает в Chromium макет design/catalog-1440.svg и страницу index.html
при одинаковом viewport 1440 × 1024 и zoom 100 %, берёт координаты ключевых элементов
(getBBox у элементов макета, getBoundingClientRect / Range у вёрстки) и пишет:
  docs/measurements.md          — таблицу «макет → реализация → отклонение»
  screenshots/01-maket-vs-implementation.png, 11-overlay.png, 12-diff.png
  docs/zoom-and-subpixels.md    — проверка zoom 90/100/110 % и дробных размеров

Запуск из папки «Практическая 3»:
  pip install playwright pillow && python -m playwright install chromium
  python tools/compare.py
"""
from pathlib import Path

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / 'design' / 'catalog-1440.svg'
PAGE = (ROOT / 'index.html').as_uri()
VIEWPORT = {'width': 1440, 'height': 1024}
TOLERANCE = 5

# (название, индекс элемента в SVG, выражение для вёрстки, какие координаты сравнивать, комментарий)
ITEMS = [
    ('Шапка (высота с нижней линией)', 1, "box('.site-header')", 'h', ''),
    ('Логотип CF', 3, "box('.logo__mark')", 'xywh', ''),
    ('Пункт меню «Каталог» (текст)', 6, "txt('.site-nav__link[aria-current]')", 'xywh', ''),
    ('Поиск в шапке', 10, "box('.site-search__input')", 'xywh', ''),
    ('Аватар', 12, "box('.avatar')", 'xywh', ''),
    ('Заголовок h1 (текст)', 14, "txt('.page-header__title')", 'xywh', ''),
    ('Подзаголовок (текст)', 15, "txt('.page-header__lead')", 'xywh', ''),
    ('Поле поиска', 16, "box('.toolbar__search')", 'xywh', ''),
    ('Сортировка', 18, "box('.toolbar__sort')", 'xywh', ''),
    ('Кнопка «Сбросить»', 20, "box('.toolbar__reset')", 'xywh', ''),
    ('Карточка 1', 34, "box('.event-card', 0)", 'xywh', ''),
    ('Карточка 3 (правая колонка)', 58, "box('.event-card', 2)", 'xywh', ''),
    ('Карточка 5 (второй ряд)', 82, "box('.event-card', 4)", 'xywh', ''),
    ('Обложка карточки', 35, "box('.event-card__cover')", 'xywh', ''),
    ('Кнопка «Избранное»', 39, "box('.favorite')", 'xywh', ''),
    ('Тег категории', 41, "box('.event-card__tag')", 'xywh', ''),
    ('Заголовок карточки (текст)', 43, "txt('.event-card__link')", 'xywh', ''),
    ('Места (текст)', 45, "txt('.event-card__seats')", 'xywh', ''),
    ('Панель «Мои фильтры»', 106, "box('.filter-panel')", 'xywh', ''),
    ('Select «Дата»', 109, "box('#filter-date')", 'xywh', ''),
    ('Чекбокс «Очно»', 112, "box('.option__input')", 'xywh', ''),
    ('Кнопка «Применить»', 124, "box('.filter-panel__submit')", 'xywh', ''),
    # Элементы, где макет противоречит сам себе (см. docs/measurements.md, раздел «Дефекты макета»)
    ('Чип «Все»', 23, "box('.chip')", 'xywh', 'дефект макета 1'),
    ('Счётчик «24 события» (текст)', 33, "txt('.filter-row__count')", 'xywh', 'дефект макета 2'),
    ('Пагинация «1»', 128, "box('.pagination__item[aria-current]')", 'xywh', 'дефект макета 3'),
]

HELPERS = """
window.r2 = (r) => ({x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1)});
window.box = (s, i = 0) => r2(document.querySelectorAll(s)[i].getBoundingClientRect());
window.txt = (s, i = 0) => {
  const el = document.querySelectorAll(s)[i];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {acceptNode: (n) => (n.textContent.trim() ? 1 : 3)});
  const node = walker.nextNode();
  const t = node.textContent;
  const range = document.createRange();
  range.setStart(node, t.length - t.trimStart().length);
  range.setEnd(node, t.trimEnd().length);
  return r2(range.getClientRects()[0]);
};
"""


def mockup_boxes(page):
    svg = SVG.read_text(encoding='utf-8')
    page.set_content('<body style="margin:0">' + svg[svg.index('<svg'):] + '</body>')
    page.screenshot(path=str(ROOT / 'design' / 'catalog-1440.png'))
    return page.evaluate(
        """() => [...document.querySelectorAll('svg rect, svg text, svg circle, svg line')].map((e) => {
             const b = e.getBBox();
             return {x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1)};
           })"""
    )


def implementation_boxes(page, url=PAGE):
    page.goto(url)
    page.wait_for_load_state('networkidle')
    page.evaluate('document.fonts.ready')
    page.add_script_tag(content=HELPERS)
    return page.evaluate('(items) => items.map((e) => eval(e))', [item[2] for item in ITEMS])


def compare():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport=VIEWPORT)
        mock = mockup_boxes(page)
        impl = implementation_boxes(page)
        page.screenshot(path=str(ROOT / 'screenshots' / '00-implementation-1440.png'))
        zoom = zoom_check(browser)
        fractions = fractional_sizes(page)
        browser.close()

    rows, worst = [], 0
    for (name, idx, _, keys, note), real in zip(ITEMS, impl):
        ref = dict(mock[idx])
        if idx == 1:
            ref['h'] = 85  # прямоугольник 84 px + линия 1 px
        delta = {k: round(real[k] - ref[k], 1) for k in keys}
        dmax = max(abs(v) for v in delta.values())
        if not note:
            worst = max(worst, dmax)
        rows.append((name, keys, ref, real, delta, dmax, note))
    write_measurements(rows, worst)
    write_zoom(zoom, fractions)
    make_images()
    print(f'Максимальное отклонение ключевых элементов: {worst} px')


def fmt(ref, real, keys):
    return ' · '.join(f'{k} {ref[k]:g} → {real[k]:g}' for k in keys)


def write_measurements(rows, worst):
    lines = [
        '# Таблица измерений: макет → реализация',
        '',
        'Условия: viewport 1440 × 1024, zoom 100 %, Chromium, шрифт DejaVu Sans (как в макете).',
        'Координаты в CSS px от левого верхнего угла страницы. Для текста — рамка строки глифов,',
        'для остальных элементов — border-box. Файл создаётся скриптом `tools/compare.py`.',
        '',
        '| № | Элемент | Макет → реализация | Отклонение, px | Итог |',
        '| --- | --- | --- | --- | --- |',
    ]
    for i, (name, keys, ref, real, delta, dmax, note) in enumerate(rows, 1):
        d = ', '.join(f'{k} {v:+g}' for k, v in delta.items() if v) or '0'
        ok = note or ('✓' if dmax <= TOLERANCE else '✗')
        lines.append(f'| {i} | {name} | {fmt(ref, real, keys)} | {d} | {ok} |')
    lines += ['', f'**Максимальное отклонение ключевых элементов: {worst} px** (допуск 3–5 px).', '']
    (ROOT / 'docs' / 'measurements.md').write_text('\n'.join(lines), encoding='utf-8')


def zoom_check(browser):
    """Растеризация: тот же viewport в CSS px при разной плотности пикселей,
    и реальный zoom окна 1440 px (viewport в CSS px = 1440 / zoom)."""
    out = []
    for zoom in (0.9, 1.0, 1.1):
        page = browser.new_page(viewport=VIEWPORT, device_scale_factor=zoom)
        same = implementation_boxes(page)
        page.close()
        page = browser.new_page(viewport={'width': round(1440 / zoom), 'height': round(1024 / zoom)}, device_scale_factor=zoom)
        real = implementation_boxes(page)
        width = page.evaluate('document.documentElement.scrollWidth')
        page.screenshot(path=str(ROOT / 'screenshots' / f'14-zoom-{int(zoom * 100)}.png'))
        page.close()
        out.append((zoom, same, real, width))
    return out


def fractional_sizes(page):
    return page.evaluate(
        """() => [...document.querySelectorAll('.event-card, .filter-panel, .page-header__title, .chip, .toolbar__reset')]
          .slice(0, 9).map((e) => { const r = e.getBoundingClientRect();
            return {el: e.className.split(' ').at(-1), x: +r.x.toFixed(3), w: +r.width.toFixed(3)}; })
          .filter((r) => r.x % 1 || r.w % 1)"""
    )


def write_zoom(zoom, fractions):
    base = zoom[1][1]
    lines = ['# Zoom 90 / 100 / 110 % и дробные размеры', '',
             '## Плотность пикселей (тот же viewport 1440 CSS px)', '',
             '| Zoom | Наибольшее отличие координат от zoom 100 %, CSS px |', '| --- | --- |']
    for z, same, _, _ in zoom:
        diff = max(abs(a[k] - b[k]) for a, b in zip(same, base) for k in 'xywh')
        lines.append(f'| {int(z * 100)} % | {diff:g} |')
    lines += ['', '## Реальный zoom окна шириной 1440 px', '',
              '| Zoom | Viewport, CSS px | Горизонтальная прокрутка | Ширина карточки, CSS px |', '| --- | --- | --- | --- |']
    for z, _, real, width in zoom:
        vw = round(1440 / z)
        lines.append(f'| {int(z * 100)} % | {vw} | {"нет" if width <= vw else "есть"} | {real[10]["w"]:g} |')
    lines += ['', '## Элементы с дробными размерами при 1440 px', '', '| Элемент | x | ширина |', '| --- | --- | --- |']
    lines += [f'| {f["el"]} | {f["x"]:g} | {f["w"]:g} |' for f in fractions]
    (ROOT / 'docs' / 'zoom-and-subpixels.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')


def make_images():
    shots = ROOT / 'screenshots'
    mock = Image.open(ROOT / 'design' / 'catalog-1440.png').convert('RGB')
    impl = Image.open(shots / '00-implementation-1440.png').convert('RGB')
    side = Image.new('RGB', (1440, 2 * 1024 + 24), 'white')
    side.paste(mock, (0, 0))
    side.paste(impl, (0, 1024 + 24))
    side.save(shots / '01-maket-vs-implementation.png')
    Image.blend(mock, impl, 0.5).save(shots / '11-overlay.png')
    ImageChops.difference(mock, impl).save(shots / '12-diff.png')


if __name__ == '__main__':
    compare()
