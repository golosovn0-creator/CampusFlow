# Трассировки каскада — после рефакторинга

## 1. Primary-кнопка в #workbench

Элемент `#buttons .ui-button--primary`, свойство `background-color`, вычислено: **rgb(54, 89, 217)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-button` | components.css | components | (0,1,0) |  | `var(--color-surface)` |
| 2 | `.ui-button` | components.css | components | (0,1,0) |  | `var(--_bg)` |
| 3 | `.ui-button--primary` | components.css | components | (0,1,0) |  | `var(--color-accent)` |

## 2. Danger-метка во вложенной карточке

Элемент `#cards .ui-card:nth-child(3) .ui-tag`, свойство `background-color`, вычислено: **rgb(255, 240, 242)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-tag` | components.css | components | (0,1,0) |  | `var(--color-surface-alt)` |
| 2 | `.ui-tag` | components.css | components | (0,1,0) |  | `var(--_bg)` |
| 3 | `.ui-tag--danger` | components.css | components | (0,1,0) |  | `var(--color-danger-bg)` |

## 2b. Danger-метка: горизонтальный отступ

Элемент `#cards .ui-card:nth-child(3) .ui-tag`, свойство `padding-left`, вычислено: **10.4px**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-tag` | components.css | components | (0,1,0) |  | `.25rem .65rem` |

## 3. Поле email с required до взаимодействия

Элемент `#user-email`, свойство `border-top-color`, вычислено: **rgb(122, 134, 157)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-field__control` | components.css | components | (0,1,0) |  | `1px solid var(--color-border-strong)` |

## 4. Кнопка «Удалить» (danger) в #workbench

Элемент `#buttons .ui-button--danger`, свойство `background-color`, вычислено: **rgb(180, 35, 54)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-button` | components.css | components | (0,1,0) |  | `var(--color-surface)` |
| 2 | `.ui-button` | components.css | components | (0,1,0) |  | `var(--_bg)` |
| 3 | `.ui-button--danger` | components.css | components | (0,1,0) |  | `var(--color-danger-strong)` |

## 5. Фокус кнопки (outline при :focus)

Элемент `#buttons .ui-button--primary`, свойство `outline-style`, вычислено: **solid**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `:focus-visible` | user-agent | UA | (0,1,0) |  | `auto` |
| 2 | `:where(:focus-visible)` | base.css | base | (0,0,0) |  | `3px solid var(--color-focus)` |
| 3 | `.ui-button:focus-visible` | states.css | states | (0,2,0) |  | `3px solid var(--color-focus)` |

## 6. Абзац уведомления внутри карточки

Элемент `#cards .ui-alert p`, свойство `font-size`, вычислено: **13.28px**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-alert__text` | components.css | components | (0,1,0) |  | `.83rem` |

## 7. Checkbox переключателя

Элемент `#switch-autosave`, свойство `display`, вычислено: **block**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `input` | user-agent | UA | (0,0,1) |  | `inline-block` |

