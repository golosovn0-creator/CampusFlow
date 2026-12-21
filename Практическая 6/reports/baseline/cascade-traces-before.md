# Трассировки каскада — исходная заготовка (baseline)

## 1. Primary-кнопка в #workbench

Элемент `#buttons .ui-button--primary`, свойство `background-color`, вычислено: **rgb(41, 57, 168)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-button--primary` | components.css | components | (0,1,0) |  | `#3659d9` |
| 2 | `#workbench .ui-button` | legacy.css | без слоя | (1,1,0) |  | `#2939a8` |

## 2. Danger-метка во вложенной карточке

Элемент `#cards .ui-card:nth-child(3) .ui-tag`, свойство `background-color`, вычислено: **rgb(193, 34, 54)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-tag--danger` | components.css | components | (0,1,0) |  | `var(--color-danger-bg)` |
| 2 | `.is-danger` | states.css | states | (0,1,0) |  | `#c12236` |

## 2b. Danger-метка: горизонтальный отступ

Элемент `#cards .ui-card:nth-child(3) .ui-tag`, свойство `padding-left`, вычислено: **16px**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-tag` | components.css | components | (0,1,0) |  | `.25rem .65rem` |
| 2 | `:is(.ui-card, #workbench) .ui-tag` | states.css | states | (1,1,0) |  | `1rem` |

## 3. Поле email с required до взаимодействия

Элемент `#user-email`, свойство `border-top-color`, вычислено: **rgb(180, 35, 54)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-field input` | components.css | components | (0,1,1) |  | `1px solid var(--color-border)` |

## 4. Кнопка «Удалить» (danger) в #workbench

Элемент `#buttons .ui-button--danger`, свойство `background-color`, вычислено: **rgb(164, 30, 36)**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-button--danger` | components.css | components | (0,1,0) |  | `#b42336` |
| 2 | `.is-danger` | states.css | states | (0,1,0) |  | `#c12236` |
| 3 | `#workbench .ui-button` | legacy.css | без слоя | (1,1,0) |  | `#2939a8` |
| 4 | `#workbench .ui-button.is-danger` | legacy.css | без слоя | (1,2,0) | да | `#a41e24 !important` |

## 5. Фокус кнопки (outline при :focus)

Элемент `#buttons .ui-button--primary`, свойство `outline-style`, вычислено: **none**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `:focus-visible` | user-agent | UA | (0,1,0) |  | `auto` |
| 2 | `:where(:focus-visible)` | base.css | base | (0,0,0) |  | `3px solid var(--color-focus)` |
| 3 | `.ui-button:focus` | states.css | states | (0,2,0) |  | `none` |

## 6. Абзац уведомления внутри карточки

Элемент `#cards .ui-alert p`, свойство `font-size`, вычислено: **11.04px**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `.ui-card p` | components.css | components | (0,1,1) |  | `.82rem` |
| 2 | `.ui-alert p` | components.css | components | (0,1,1) |  | `.83rem` |
| 3 | `.ui-card p` | legacy.css | без слоя | (0,1,1) |  | `.69rem` |

## 7. Checkbox переключателя

Элемент `#switch-autosave`, свойство `display`, вычислено: **none**

| # | Селектор | Файл | Слой | Специфичность | !important | Значение |
|---|---|---|---|---|---|---|
| 1 | `input` | user-agent | UA | (0,0,1) |  | `inline-block` |
| 2 | `.ui-switch input` | components.css | components | (0,1,1) |  | `none` |

