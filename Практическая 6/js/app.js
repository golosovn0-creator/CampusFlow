const root = document.documentElement;
const themeToggle = document.querySelector('#theme-toggle');
const dialog = document.querySelector('#settings-dialog');
const THEME_KEY = 'atlas-ui-theme';

/* ---------- Тема: aria-pressed отражает состояние, подпись кнопки постоянная. ---------- */
function applyTheme(theme) {
  root.dataset.theme = theme;
  themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
}
function readTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* хранилище недоступно — тема по умолчанию */
  }
  return root.dataset.theme === 'dark' ? 'dark' : 'light';
}
applyTheme(readTheme());
themeToggle.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* выбор действует до перезагрузки */
  }
});

/* ---------- Диалог: модальный режим, Escape, возврат фокуса на кнопку, которая его открыла. ---------- */
let dialogTrigger = null;
for (const trigger of document.querySelectorAll('#open-dialog, [data-open-dialog]')) {
  trigger.addEventListener('click', () => {
    dialogTrigger = trigger;
    dialog.showModal();
  });
}
dialog.addEventListener('close', () => {
  dialogTrigger?.focus();
  dialogTrigger = null;
});

/* ---------- Поля: ошибка только после blur или submit, сообщение объясняет, что исправить. ---------- */
const form = document.querySelector('#demo-form');
const MESSAGES = {
  name: { valueMissing: 'Введите имя сотрудника — без него изменения не сохранятся.' },
  email: {
    valueMissing: 'Введите корпоративную почту.',
    typeMismatch: 'Проверьте адрес: нужен формат name@company.ru.',
  },
};

function errorText(input) {
  const messages = MESSAGES[input.name] ?? {};
  if (input.validity.valueMissing) return messages.valueMissing ?? 'Заполните поле.';
  if (input.validity.typeMismatch) return messages.typeMismatch ?? 'Проверьте формат значения.';
  return input.validationMessage;
}

function validate(input) {
  const valid = input.checkValidity();
  const error = document.getElementById(`${input.id.replace('user-', '')}-error`);
  const hintId = input.getAttribute('aria-describedby')?.split(' ')[0];
  input.setAttribute('aria-invalid', String(!valid));
  if (error) {
    error.textContent = valid ? '' : errorText(input);
    error.hidden = valid;
    input.setAttribute('aria-describedby', valid ? hintId : `${hintId} ${error.id}`);
  }
  return valid;
}

for (const input of form.querySelectorAll('input[required]')) {
  input.addEventListener('blur', () => validate(input));
  // После первого взаимодействия поле перепроверяется на каждый ввод: исправленное не остаётся красным.
  input.addEventListener('input', () => {
    if (input.hasAttribute('aria-invalid')) validate(input);
  });
}
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const invalid = [...form.querySelectorAll('input[required]')].filter((input) => !validate(input));
  document.querySelector('#form-feedback').textContent = invalid.length
    ? `Исправьте поля формы: ${invalid.length}.`
    : 'Данные прошли проверку.';
  invalid[0]?.focus();
});

/* ---------- Уведомления: закрытие и восстановление без потери фокуса. ---------- */
const alerts = document.querySelector('.alerts-stack');
const restoreButton = document.querySelector('#restore-alerts');
const initialAlerts = alerts.innerHTML;
alerts.addEventListener('click', (event) => {
  const dismiss = event.target.closest('.ui-alert__dismiss');
  if (!dismiss || !alerts.contains(dismiss)) return;
  const alert = dismiss.closest('.ui-alert');
  const next = alert.nextElementSibling ?? alert.previousElementSibling;
  alert.remove();
  (next?.querySelector('.ui-alert__dismiss') ?? restoreButton).focus();
});
restoreButton.addEventListener('click', () => {
  alerts.innerHTML = initialAlerts;
});

/* ---------- Переключатели: настоящий checkbox, Space работает нативно. ---------- */
for (const input of document.querySelectorAll('.ui-switch input')) {
  input.addEventListener('change', () => {
    document.querySelector('#switch-feedback').textContent =
      `${input.closest('.ui-switch').querySelector('strong').textContent}: ${input.checked ? 'включено' : 'выключено'}`;
  });
}
