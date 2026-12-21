# ATLAS UI · CSS Architecture Rescue — практическая работа № 6

Выполнил: Голосов Никита Максимович, группа 2024-ФГиИБ-ИС-1б.

Заготовка с намеренными ошибками превращена в предсказуемую архитектуру. В ней:

- явный порядок `@layer`;
- изолированный CSS подрядчика;
- 7 семейств компонентов на токенах двух тем;
- доказательная база до и после.

## Запуск

1. Node.js 18+ (проверено на 22.23.5).
2. `npm run dev` → http://127.0.0.1:5173. Зависимости для запуска не нужны.
3. `npm test` — 18 структурных проверок.
4. Браузерные тесты:

   ```bash
   npm install
   npx playwright install chromium
   npm run test:e2e
   ```

Не открывайте HTML через `file://`.

## Результат

| Проверка | До (baseline) | После |
|---|---|---|
| `npm test` | 4 / 18 | **18 / 18** |
| `npm run test:e2e` | 1 / 6 | **6 / 6** + 6 дополнительных = 12 / 12 |
| Матрица качества (57 сценариев) | 41 FAIL | **0 FAIL** |
| Горизонтальный скролл на 320 / 375 px | 380 px | нет |

## Архитектура

```
@layer reset, legacy, tokens, base, components, states, utilities;
```

- **`reset`** — нормализация на `:where()`, специфичность 0.
- **`legacy`** — файл подрядчика. Подключён в слой, селекторы ограничены `.legacy-widget`, `!important` снят.
- **`tokens`** — семантические роли светлой и тёмной темы. HEX есть только здесь.
- **`base`** — каркас стенда.
- **`components`** — 7 семейств. Модификаторы меняют приватные `--_*`.
- **`states`** — hover, active, focus-visible, disabled, `aria-invalid`, checked, reduced motion.
- **`utilities`** — явные утилиты.

Решение и альтернативы описаны в `reports/ADR_TEMPLATE.md`, контракт компонентов — в `reports/CSS_API.md`.

## Отчётные материалы (`reports/`)

| Файл | Содержание |
|---|---|
| `AUDIT_TEMPLATE.md` | 16 доказанных первопричин, 3 трассировки каскада |
| `ADR_TEMPLATE.md` | ADR-001: варианты A–D, решение, риски, инварианты |
| `MATRIX_TEMPLATE.csv` | 57 сценариев: компонент × вариант × состояние × тема × ширина; факт до/после |
| `REGRESSION_TEMPLATE.md` | Окружение, результаты команд, доказательства, ограничения, до/после |
| `CSS_API.md` | Публичный API семейств (доп. задание) |
| `STRESS_TEST.md` | Конверт A «Приостановлено»: diff, тест, объяснение |
| `Отчёт ПР6 CSS Architecture Rescue - Голосов Никита.docx` | Отчёт по шаблону `04_Шаблон_отчета_студента` |
| `baseline/` | Вывод тестов до правок и CDP-трассы каскада «до» |
| `cascade-traces-after.md`, `npm-test-after.txt`, `e2e-after.txt` | То же после |
| `screenshots/before/` | 4 исходных снимка: 375 light, 375 dark, 1440 light, диалог |
| `screenshots/after/` | 6 ширин × 2 темы, диалог (1440 и 375 dark), фокус переключателя |

## Инструменты (`tools/`, Python + Playwright)

```bash
pip install playwright
playwright install chromium
python tools/matrix.py <папка baseline>        # матрица до/после → reports/MATRIX_TEMPLATE.csv
python tools/cascade_trace.py [папка] --out f.md # трасса кандидатов каскада через DevTools Protocol
python tools/screenshots.py before|after [папка]  # снимки для reports/screenshots
```

Папку baseline можно получить из истории:

```bash
git worktree add ../baseline <коммит "baseline: inherited CSS conflicts">
```

## История

- Первый коммит папки — `baseline: inherited CSS conflicts`, исходная заготовка без изменений.
- Ремонт выполнен в ветке `fix/css-architecture` отдельными коммитами: изоляция vendor, токены, компоненты, поведение JS, тесты, матрица, стресс-тест, отчёты.
- Ветка слита в `main` merge-коммитом.

GitHub Actions из `.github/workflows/ci.yml` запускает `npm test`. В общем репозитории этот файл лежит внутри папки практической, поэтому CI работает, только если проект — корень репозитория.

## Принцип честной проверки

- Виджет подрядчика и его стили сохранены.
- `overflow` у `body` не скрывался.
- Тесты не изменялись, только добавлены новые.
- `!important` и `display: none` у checkbox не использовались.
