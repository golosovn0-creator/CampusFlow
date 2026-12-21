# Atlas UI — CSS API для потребителей (доп. задание)

Документированный контракт семи семейств. Всё, чего нет в таблицах, — внутренняя реализация. На неё нельзя полагаться и нельзя переопределять снаружи.

## Общие правила

- **Корень** семейства — `.ui-<family>`. **Варианты** — `.ui-<family>--<variant>`. **Слоты** — `.ui-<family>__<part>`.
- **Состояния** — только нативные или ARIA: `:disabled`, `:checked`, `[aria-invalid]`, `[aria-pressed]`, `:focus-visible`, `dialog:modal`. Классов вида `.is-*` нет.
- **Приватные переменные** `--_*` (например, `--_bg`) меняют только модификаторы своего семейства. Потребитель настраивает компонент через **публичные токены**: `--color-*`, `--space-*`, `--radius-*`, `--control-height*`, `--motion-fast`.
- **Слой**: собственные правила проекта подключайте в слой не ниже `components` либо в новый слой после `utilities`. Стили сторонних библиотек — в `legacy` или в подслой `legacy.<имя>`.
- **Не допускается**: ID и `!important` в селекторах, HEX в компонентах, селекторы вида `.ui-card p`, которые оформляют чужих потомков.

## Семейства

| Семейство | Корень и слоты | Варианты | Размеры | Состояния | Публичные токены |
|---|---|---|---|---|---|
| Кнопка | `.ui-button` | `--primary`, `--secondary`, `--ghost`, `--danger` | `--sm`, md (по умолчанию), `--lg` | `:hover`, `:active`, `:focus-visible`, `:disabled`, `[aria-disabled=true]` | `--color-accent*`, `--color-danger-strong*`, `--color-disabled-*`, `--control-height*`, `--radius-md`, `--color-focus` |
| Поле | `.ui-field` › `__label`, `__control`, `__hint`, `__error`, `__actions`; `--full` | обычное; ошибка через `aria-invalid="true"`; валидное через `aria-invalid="false"` | — | `:focus-visible`, `:disabled`, `[aria-invalid]` | `--color-border-strong`, `--color-danger*`, `--color-success`, `--control-height` |
| Карточка | `.ui-card` › `__meta`, `__title`, `__text`, `__action` | `--featured`, `--nested` | контейнер `ui-card`: при ширине контента < 360 px действие растягивается | `:has(> .ui-card__action:focus-visible)` | `--color-surface*`, `--color-border`, `--shadow-card`, `--radius-md` |
| Метка | `.ui-tag` | `--neutral`, `--success`, `--warning`, `--danger`, `--paused` | — | нет: метка неинтерактивна, `cursor: default` | `--color-<role>`, `--color-<role>-bg` |
| Уведомление | `.ui-alert` › `__title`, `__text`, `__dismiss` | `--info`, `--success`, `--warning`, `--danger`, `--paused` | — | закрытие кнопкой `__dismiss` (с `aria-label`), восстановление | `--color-<role>`, `--color-<role>-bg` |
| Переключатель | `label.ui-switch` › `input[type=checkbox]`, `__track`, `__thumb`, `__copy` | — | — | `:checked`, `:disabled` (нативный), `input:focus-visible + __track` | `--color-accent`, `--color-switch-off`, `--color-switch-thumb` |
| Диалог | `dialog.ui-dialog` › `__head`, `__title`, `__text`, `__actions` | — | ширина `min(100% − 2rem, 30rem)` | открытие только `showModal()`; Escape; возврат фокуса на открывшую кнопку | `--color-backdrop`, `--shadow-dialog`, `--radius-lg` |

## Примеры

```html
<button class="ui-button ui-button--danger ui-button--sm" type="button">Удалить</button>

<div class="ui-field">
  <label class="ui-field__label" for="mail">Почта</label>
  <input class="ui-field__control" id="mail" type="email" required aria-describedby="mail-hint">
  <span class="ui-field__hint" id="mail-hint">name@company.ru</span>
  <span class="ui-field__error" id="mail-error" hidden></span>
</div>

<span class="ui-tag ui-tag--paused">Приостановлено</span>
```

Новый вариант добавляется так: новая семантическая роль в `tokens.css` для обеих тем и модификатор, который меняет только `--_*` своего семейства. Пример — конверт A в `reports/STRESS_TEST.md`.
