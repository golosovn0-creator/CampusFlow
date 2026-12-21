"""Трассировка каскада через Chrome DevTools Protocol (CSS.getMatchedStylesForNode).

python tools/cascade_trace.py [папка проекта] [--out файл.md]

Для каждого элемента и свойства печатает всех кандидатов: селектор, файл,
слой (@layer), специфичность, !important и итоговое вычисленное значение —
то же, что показывает DevTools → Elements → Styles / Computed / Layers.
"""

import functools
import http.server
import socketserver
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
ROOT = Path(args[0]).resolve() if args else Path(__file__).resolve().parent.parent
OUT = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else None

TRACES = [
    ("1. Primary-кнопка в #workbench", "#buttons .ui-button--primary", "background-color", None),
    ("2. Danger-метка во вложенной карточке", "#cards .ui-card:nth-child(3) .ui-tag", "background-color", None),
    ("2b. Danger-метка: горизонтальный отступ", "#cards .ui-card:nth-child(3) .ui-tag", "padding-left", None),
    ("3. Поле email с required до взаимодействия", "#user-email", "border-top-color", None),
    ("4. Кнопка «Удалить» (danger) в #workbench", "#buttons .ui-button--danger", "background-color", None),
    ("5. Фокус кнопки (outline при :focus)", "#buttons .ui-button--primary", "outline-style", "focus"),
    ("6. Абзац уведомления внутри карточки", "#cards .ui-alert p", "font-size", None),
    ("7. Checkbox переключателя", "#switch-autosave", "display", None),
]


def serve(root):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/"


def spec(selector_list, index):
    try:
        s = selector_list["selectors"][index]["specificity"]
        return f"({s['a']},{s['b']},{s['c']})"
    except (KeyError, IndexError):
        return "?"


def main():
    server, url = serve(ROOT)
    lines = [f"# Трассировки каскада — `{ROOT.name}`", ""]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(url)
        cdp = page.context.new_cdp_session(page)
        cdp.send("DOM.enable")
        cdp.send("CSS.enable")
        sheets = {}
        cdp.on("CSS.styleSheetAdded", lambda e: sheets.update({e["header"]["styleSheetId"]: e["header"]["sourceURL"]}))
        page.reload()
        page.wait_for_timeout(300)
        for title, selector, prop, pseudo in TRACES:
            doc = cdp.send("DOM.getDocument", {"depth": -1})
            node = cdp.send("DOM.querySelector", {"nodeId": doc["root"]["nodeId"], "selector": selector})["nodeId"]
            if pseudo:
                cdp.send("CSS.forcePseudoState", {"nodeId": node, "forcedPseudoClasses": [pseudo, "focus-visible"]})
            matched = cdp.send("CSS.getMatchedStylesForNode", {"nodeId": node})
            computed = {c["name"]: c["value"] for c in cdp.send("CSS.getComputedStyleForNode", {"nodeId": node})["computedStyle"]}
            lines += [f"## {title}", "", f"Элемент `{selector}`, свойство `{prop}`, вычислено: **{computed.get(prop)}**", "",
                      "| # | Селектор | Файл | Слой | Специфичность | !important | Значение |", "|---|---|---|---|---|---|---|"]
            short = prop.replace("-top", "").replace("-left", "-inline").replace("-color", "")
            n = 0
            for rule_match in matched.get("matchedCSSRules", []):
                rule = rule_match["rule"]
                if rule.get("origin") == "user-agent" and prop not in ("display", "outline-style"):
                    continue
                for decl in rule["style"].get("cssProperties", []):
                    name = decl["name"]
                    private = {"background-color": "--_bg", "color": "--_ink", "border-top-color": "--_border"}.get(prop)
                    if name not in (prop, short, prop.split("-")[0], private) and not (prop == "padding-left" and name == "padding-inline"):
                        continue
                    if "value" not in decl or decl.get("disabled") or ("range" not in decl and rule.get("origin") != "user-agent"):
                        continue  # пропускаем неявные longhand-свойства, раскрытые из shorthand
                    layers = [l.get("text", "") for l in rule.get("layers", [])] if rule.get("layers") else []
                    sel_index = rule_match["matchingSelectors"][0]
                    n += 1
                    lines.append(
                        f"| {n} | `{rule['selectorList']['selectors'][sel_index]['text']}` | "
                        f"{Path(sheets.get(rule['style'].get('styleSheetId'), rule.get('origin', ''))).name or rule.get('origin')} | "
                        f"{'.'.join(layers) or ('UA' if rule.get('origin') == 'user-agent' else 'без слоя')} | "
                        f"{spec(rule['selectorList'], sel_index)} | {'да' if decl.get('important') else ''} | `{decl['value']}` |"
                    )
            lines.append("")
        browser.close()
    server.shutdown()
    text = "\n".join(lines)
    if OUT:
        Path(OUT).write_text(text + "\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
