# Help Desk — семантический HTML-каркас

Практическая работа №2 «Семантический каркас двух страниц, клавиатурная навигация и HTML Validator».
Выполнил: Голосов Никита Максимович, группа 2024-ФГиИБ-ИС-1б.

Проект намеренно сделан **без CSS**: страницы должны оставаться понятными только за счёт разметки.

## Как открыть

Откройте `index.html` в браузере двойным щелчком. Сервер и сборка не нужны.

## Структура

```text
semantic-html/
├── index.html                 # список обращений
├── create-ticket.html         # форма создания обращения
├── broken.html                # копия формы с 7 намеренными ошибками (исправлены)
├── broken-self.html           # самостоятельная валидация: 3 новые ошибки (исправлены)
├── refactoring/
│   ├── support-before.html    # исходный фрагмент из задания 1 (как есть)
│   └── support-after.html     # фрагмент после семантического рефакторинга
└── assets/
    ├── images/
    │   ├── help-desk.svg      # схема жизненного цикла обращения
    │   └── support.svg        # декоративная иллюстрация
    └── js/
        └── filters.js         # раскрывающийся блок «Фильтры» (уровень 3)
```

## Что сделано

| Уровень / задание | Где |
| --- | --- |
| Уровень 1: обе страницы, 4 `article`, форма с обязательными полями | `index.html`, `create-ticket.html` |
| Уровень 2: хлебные крошки (`nav aria-label="Хлебные крошки"`) | `create-ticket.html` |
| Уровень 2: таблица истории статусов с `caption` и `th scope` | `index.html` |
| Уровень 2: подсказки к полям через `aria-describedby` | `create-ticket.html` |
| Уровень 3: кнопка «Фильтры» с `aria-expanded` и `aria-controls` | `index.html`, `assets/js/filters.js` |
| Изображение-схема: `figure`, `figcaption`, текстовый эквивалент | `index.html` |
| Самостоятельная 1: семантический рефакторинг | `refactoring/` |
| Самостоятельная 2: группа «Предпочтительный способ связи» | `create-ticket.html` |
| Самостоятельная 3: видимая подсказка в доступном описании поля | `create-ticket.html` |
| Самостоятельная 5: 3 новые ошибки валидации | `broken-self.html` |
| Вариант A — FAQ на `details` / `summary` | `index.html` |

## Проверка

HTML проверен валидатором Nu Html Checker (тот же движок, что и validator.w3.org/nu):

```bash
npx vnu-jar --also-check-svg index.html create-ticket.html broken.html broken-self.html refactoring/support-after.html assets/images/*.svg
```

Результат после исправлений: `Document checking completed. No errors found.`
Файл `refactoring/support-before.html` оставлен без изменений как пример «до» и содержит ошибки намеренно.
