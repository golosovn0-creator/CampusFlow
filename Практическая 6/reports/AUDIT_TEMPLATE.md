# 01. Аудит CSS-архитектуры

Автор / группа: Голосов Никита Максимович, 2024-ФГиИБ-ИС-1б
Репозиторий: https://github.com/golosovn0-creator/CampusFlow/tree/main/Практическая%206
Commit до правок: `baseline: inherited CSS conflicts` (первый коммит папки, затем ветка `fix/css-architecture`)

Доказательная база:

- **Трассировки каскада:** `reports/baseline/cascade-traces-before.md` (до) и `reports/cascade-traces-after.md` (после). Это выгрузка `CSS.getMatchedStylesForNode` через Chrome DevTools Protocol (`tools/cascade_trace.py`) — те же данные, что панели DevTools Styles / Computed / Layers. В таблицах указан селектор, файл, слой, специфичность и флаг важности каждого кандидата.
- **Фактические значения до/после:** `reports/MATRIX_TEMPLATE.csv`, колонки «Факт_до» и «Факт_после».
- **Исходные прогоны:**
  - `reports/baseline/npm-test-before.txt` — 4 из 18;
  - `reports/baseline/e2e-before.txt` — 1 из 6.

## Гипотеза о причине (до изменения кода)

`app.css` объявляет порядок слоёв, но `legacy.css` подключён без `layer()`. По правилам каскада обычные объявления **вне слоёв** сильнее обычных объявлений **любого** слоя. Поэтому селекторы подрядчика (`#workbench .ui-button`, `.ui-card p`, `button {}`, `input {}`, `.is-danger`) побеждают библиотеку независимо от специфичности. ID в их селекторах только добавляет шансов при сравнении внутри одного уровня.

**Что решает `@layer`.** Подключение файла в ранний слой `legacy` переносит его объявления ниже всех слоёв библиотеки. Порядок слоёв важнее специфичности, поэтому `.ui-button--primary` (0,1,0) в слое `components` выиграет у `#workbench .ui-button` (1,1,0) в слое `legacy`.

**Чего `@layer` не решает:**

1. **Объявление с `!important` в раннем слое становится сильнее.** Для важных объявлений порядок слоёв обратный, и `legacy … !important` побеждает всё, кроме важных стилей пользователя и UA.
2. **Конфликты внутри одного слоя.** Например, глобальный `.is-danger` в `states` против `.ui-tag--danger` в `components` — слой `states` позже, и он побеждает.
3. **Поведение и семантика:**
   - `display: none` у checkbox;
   - `dialog.show()` вместо `showModal()`;
   - ошибка поля по `:invalid` до взаимодействия.

   Это нужно исправлять в HTML и JS.
4. **Жёсткие размеры и цвета внутри компонентов:** `min-width: 20rem`, HEX вместо токенов.

## Инвентаризация дефектов (16 доказанных причин)

| ID | Симптом и шаги воспроизведения | Файл:строка | Применённое правило и выигравший каскад | Первопричина | Минимальное исправление | Регрессионный тест |
|---|---|---|---|---|---|---|
| A-01 | Все `.ui-button` в стенде одного цвета `rgb(41, 57, 168)`: primary, secondary, ghost и кнопки в карточках. Открыть `#buttons` (матрица M-01, M-22) | `css/app.css:3`, `css/legacy.css:3` | `#workbench .ui-button { background: #2939a8 }` **вне слоя** против `.ui-button--primary` в слое `components` (трасса 1). Обычное объявление вне слоя сильнее любого слоя | Импорт `legacy.css` без `layer(legacy)` | `@import url('./legacy.css') layer(legacy);` | `npm test` 02; e2e «primary button uses theme tokens»; M-01, M-15, M-22 |
| A-02 | Кнопка «Удалить» `rgb(164, 30, 36)`: не hover-цвет и не цвет темы (M-03, M-16) | `css/legacy.css:4` | `#workbench .ui-button.is-danger { background: #a41e24 !important }` (1,2,0), важное, вне слоя. Побеждает и `.ui-button--danger`, и hover (трасса 4) | `!important` у подрядчика; после переноса в ранний слой он стал бы ещё сильнее (важные: ранний слой > поздний) | Флаг удалён, правило ограничено `.legacy-widget`, класс `.is-danger` убран из HTML | `npm test` 03, 17; M-03, M-16 |
| A-03 | Глобальный `.is-danger` перекрасил метку «Риск», метку «Отклонено» и уведомление «Ошибка» в фон кнопки `rgb(193, 34, 54)` (жалоба UX-141, M-09, M-38) | `css/states.css:11`, `css/legacy.css:5`, `index.html` (4 элемента) | `.is-danger { background: #c12236 }` в слое `states` (0,1,0) против `.ui-tag--danger` в `components` (0,1,0). Специфичность равна, побеждает более поздний слой (трасса 2). `.is-danger { color: #fff }` подрядчика вне слоя | Служебный класс состояния без области действия, общий для трёх семейств | Удалить `.is-danger` из CSS и HTML; риск — модификатор семейства (`--danger`) | `npm test` 08, 17; e2e extra «danger … independent families»; M-09, M-38 |
| A-04 | У кнопок нет видимого фокуса с клавиатуры (M-02, M-20) | `css/states.css:6` | `.ui-button:focus { outline: none }` в `states` (0,2,0) перекрывает `:where(:focus-visible)` в `base` (0,0,0) и по слою, и по специфичности (трасса 5) | Сброс фокуса вместо стилизации `:focus-visible` | Удалить; `.ui-button:focus-visible { outline: 3px solid var(--color-focus) }` | `npm test` 05; M-02, M-20 |
| A-05 | У полей ввода нет обводки фокуса (M-27) | `css/legacy.css:7` | `input { outline: none }` вне слоя сильнее `:where(:focus-visible)` в `base` | Глобальный элементный селектор подрядчика | Ограничить `.legacy-widget input`; в библиотеке — `.ui-field__control:focus-visible` | `npm test` 18; M-27 |
| A-06 | Пустое required-поле красное сразу при загрузке (M-05, M-24) | `css/states.css:9-10` | `.ui-field:has(input:invalid) input` (0,2,2) совпадает с первой отрисовки: пустой required-input всегда `:invalid` (трасса 3) | Визуальное состояние привязано к валидности DOM, а не к взаимодействию. Сильнее селектором это не лечится: `:invalid` истинен с самого начала | Ошибка по `[aria-invalid='true']`; JS ставит атрибут на blur/submit | `npm test` 09; e2e «field does not display error…»; M-05, M-24 |
| A-07 | Ошибка не объясняет, что исправить; после исправления поле может остаться ошибочным; submit не переводит фокус (M-06, M-26) | `js/app.js:19-34`, `index.html` (поля) | Поведение, а не каскад: нет элемента сообщения и его связи `aria-describedby`; у поля имени подсказка не связана | Логика формы не сообщает причину и не управляет фокусом | Элементы `.ui-field__error`, тексты под `valueMissing` и `typeMismatch`, перепроверка на `input`, фокус на первом неверном поле | M-06, M-25, M-26 |
| A-08 | Переключатель недоступен с клавиатуры и для скринридера (UX-143, M-11, M-42) | `css/components.css:44` | `.ui-switch input { display: none }` убирает контрол из порядка Tab и дерева доступности (трасса 7) | Скрытие нативного checkbox вместо визуального скрытия | `position: absolute; opacity: 0` + `.ui-switch input:focus-visible + .ui-switch__track` | `npm test` 05, 06; e2e «switch is keyboard reachable…»; M-11, M-12, M-42 |
| A-09 | Окно не модальное: фон доступен по Tab, Escape не закрывает (UX-144, M-13, M-14, M-46) | `js/app.js:15` | Поведение JS: `dialog.show()` открывает немодальный диалог без `::backdrop`, без inert-фона и без закрытия по Escape | Неверный API | `showModal()`, возврат фокуса на открывшую кнопку в обработчике `close` | `npm test` 04; e2e «native dialog is truly modal…»; M-13, M-14, M-46, M-47 |
| A-10 | Горизонтальный скролл 380 px на 320 и 375 (UX-142, M-07, M-28, M-29, M-48, M-49) | `css/components.css:12, 17` | `.ui-field input { min-width: 20rem }` и `.ui-card { min-width: 22rem }` больше трека сетки | Фиксированный минимум у компонента, который вкладывают в узкие контейнеры | `min-width: 0`, ширину определяет сетка; `minmax(0, 1fr)` в одноколоночной раскладке | `npm test` 10; e2e «no horizontal viewport overflow…»; M-07, M-29, M-48, M-49 |
| A-11 | Цвета primary и danger не меняются в тёмной теме (M-15); текст уведомлений нечитаем в тёмной теме — контраст 1.87:1 (M-10) | `css/components.css:4, 7, 29, 45`; `css/states.css:5, 9, 11` | HEX `#3659d9`, `#b42336`, `color: #111827`, `#adb7c6` записаны в правилах компонентов, токены тёмной темы на них не действуют | Компоненты не используют семантические роли | Все цвета через токены, новые роли `--color-danger-strong`, `--color-disabled-*`, `--color-switch-*`, `--color-backdrop`; у alert текст `var(--_ink)` | `npm test` 07; e2e extra «contrast … dark theme»; M-10, M-15 |
| A-12 | Отступ меток 16 px вместо 10.4 px во всём стенде (M-34) | `css/states.css:12` | `:is(.ui-card, #workbench) .ui-tag`. `:is()` берёт специфичность самого сильного аргумента — ID (1,1,0), а не (0,2,0). Правило бьёт все метки в `#workbench` (трасса 2b) | Смешение ID и класса в `:is()` | Удалить; отступы — только в `.ui-tag` | `npm test` 13; M-34 |
| A-13 | Метка выглядит кнопкой: курсор-рука и затемнение при наведении, хотя действия нет (M-33) | `css/states.css:13` | `.ui-tag:hover { cursor: pointer; filter: brightness(.94) }` | Ложная интерактивная affordance у статуса | Удалить; у `.ui-tag` `cursor: default` | e2e extra; M-33 |
| A-14 | Текст карточек и **вложенного уведомления** 11.04 px (0.69rem) (M-08, M-31) | `css/legacy.css:6`, `css/components.css:21` | `.ui-card p { font-size: .69rem }` подрядчика вне слоя сильнее `.ui-alert p` (0,1,1) в `components` (трасса 6). `.ui-card p` библиотеки тоже бьёт всех потомков-`p`, в том числе чужие компоненты | Карточка владеет не своими слотами, а всеми потомками; подрядчик целит в класс библиотеки | Слоты `.ui-card__text`, `.ui-alert__text`; правило подрядчика ограничено `.legacy-widget` | `npm test` 18; M-08, M-30, M-31 |
| A-15 | Дублированный базовый блок `.ui-button`: `padding-inline` задан дважды, размеры sm/lg затираются вторым правилом (M-19) | `css/components.css:1, 3` | Второе `.ui-button { padding-inline: 1.25rem }` (0,1,0) позже первого и позже `.ui-button--sm` — порядок в файле | Дубли базового контракта | Один базовый блок; модификаторы меняют приватные `--_pad-inline`, `--_height` | `npm test` 11; M-19 |
| A-16 | Движение при hover не отключается при `prefers-reduced-motion` (M-56); disabled-кнопка с `pointer-events: none` без курсора not-allowed (M-21); тема не запоминается, подпись кнопки темы меняется вместе с `aria-pressed` (M-57) | `css/states.css:2, 8`; `js/app.js:5-11` | `transform: translateY(-1px)` без медиазапроса; `pointer-events: none` отключает курсор; переключатель меняет и подпись, и `aria-pressed` | Нет режима reduced motion; disabled реализован через отключение событий | `@media (prefers-reduced-motion: reduce)`; `cursor: not-allowed` у нативного `:disabled`; постоянная подпись «Тёмная тема» + `aria-pressed` + `localStorage` | `npm test` 12; e2e extra «reduced motion…»; M-21, M-56, M-57 |

Сгруппированные жалобы:

- UX-141 → A-03;
- UX-142 → A-10;
- UX-143 → A-08;
- UX-144 → A-09.

Несколько симптомов одной причины объединены: A-01 ломает и primary, и secondary, и кнопки карточек.

## Три трассировки каскада

Формат: **элемент → свойство → кандидаты (происхождение / важность / слой / специфичность / порядок) → победитель**. Полные таблицы — в `reports/baseline/cascade-traces-before.md`.

### 1. Primary button в legacy workbench

`#buttons .ui-button--primary` → `background-color`.

| Кандидат | Происхождение | Важность | Слой | Специфичность |
|---|---|---|---|---|
| `.ui-button--primary { background: #3659d9 }` | author | normal | `components` | (0,1,0) |
| `#workbench .ui-button { background: #2939a8 }` | author | normal | **без слоя** | (1,1,0) |

**Победитель:** `#workbench .ui-button`, вычислено `rgb(41, 57, 168)`. Сравнение заканчивается на шаге «слой»: для обычных объявлений стили вне слоёв сильнее любого именованного слоя, до специфичности дело не доходит.

**После исправления:** правило подрядчика лежит в слое `legacy` и ограничено `.legacy-widget`, поэтому вообще не совпадает. Победитель — `.ui-button { background: var(--_bg) }` с `--_bg: var(--color-accent)` из `.ui-button--primary`, итог `rgb(54, 89, 217)`. В тёмной теме — `rgb(144, 166, 255)`.

### 2. Danger tag во вложенной карточке

`#cards .ui-card:nth-child(3) .ui-tag` → `background-color` и `padding-inline`.

`background-color`:

| Кандидат | Слой | Специфичность |
|---|---|---|
| `.ui-tag--danger { background: var(--color-danger-bg) }` | `components` | (0,1,0) |
| `.is-danger { background: #c12236 }` | `states` | (0,1,0) |

**Победитель:** `.is-danger`, итог `rgb(193, 34, 54)`. Специфичность равна, решает порядок слоёв: `states` объявлен позже `components`. Цвет текста белый — от `.is-danger { color: #fff }` подрядчика вне слоя.

`padding-inline`:

| Кандидат | Слой | Специфичность |
|---|---|---|
| `.ui-tag { padding: .25rem .65rem }` | `components` | (0,1,0) |
| `:is(.ui-card, #workbench) .ui-tag { padding-inline: 1rem }` | `states` | (1,1,0) |

**Победитель:** `:is(…)`, итог 16 px. Он побеждает и слоем, и специфичностью: `:is()` берёт специфичность аргумента с ID.

**После исправления:** глобального класса и `:is()` с ID нет. Единственный кандидат — `.ui-tag` с `--_bg` из `.ui-tag--danger`: фон `rgb(255, 240, 242)`, отступ 10.4 px.

### 3. Input с required до взаимодействия

`#user-email` → `border-top-color` (и `background-color`).

| Кандидат | Слой | Специфичность |
|---|---|---|
| `.ui-field input { border: 1px solid var(--color-border) }` | `components` | (0,1,1) |
| `.ui-field:has(input:invalid) input { border-color: #b42336; background: #fff0f2 }` | `states` | (0,2,2) |

**Победитель:** правило `states`. Пустое required-поле удовлетворяет `:invalid` уже при загрузке, поэтому `:has()` совпадает до любого действия пользователя.

**Почему не лечится более сильным селектором.** Каскад выбирает только между **совпавшими** правилами. Чтобы скрыть ошибку до взаимодействия, пришлось бы написать ещё более специфичное «нейтральное» правило. Тогда оно перекрыло бы ошибку и после blur — нужен дополнительный признак, а каскад его не знает. Признак «пользователь взаимодействовал» существует только в JS.

**После исправления:** JS на blur/submit ставит `aria-invalid`, CSS реагирует на `.ui-field:has(input[aria-invalid='true'])`. До взаимодействия совпадает только `.ui-field__control`, граница `rgb(122, 134, 157)`.

## Вывод

**Проблемы архитектуры каскада:**

- A-01, A-02, A-05, A-14 — порядок слоёв и неизолированный vendor CSS;
- A-03, A-12 — глобальные состояния и `:is()` с ID;
- A-04 — сброс фокуса в позднем слое;
- A-11 — HEX вместо токенов;
- A-10 — жёсткие `min-width`;
- A-15 — дубли базового блока.

Их исправляет структура: слои, токены, контракт семейств с приватными переменными, запрет ID и глобальных модификаторов.

**Проблемы поведения JS и семантики HTML:**

- A-06 и A-07 — когда показывать ошибку и как её объяснить;
- A-08 — `display: none` у нативного контрола;
- A-09 — `show()` вместо `showModal()`;
- фокус после закрытия уведомления;
- подпись кнопки темы.

Их нельзя исправить специфичностью: нужен другой API или атрибут состояния, на который CSS только реагирует.
