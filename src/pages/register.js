import '../main.js';
import { setFieldError } from '../components/form-field.js';
import { submitRegistration } from '../services/api.js';
import { getParam } from '../utils/url.js';

const form = document.querySelector('[data-registration-form]');
const submitButton = form.querySelector('[data-submit]');
const formError = form.querySelector('[data-form-error]');
const success = document.querySelector('[data-success]');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Правила валидации: функция возвращает текст ошибки или null. */
const RULES = {
  name: (data) => (String(data.get('name')).trim() ? null : 'Укажите имя и фамилию'),
  email: (data) => {
    const value = String(data.get('email')).trim();
    if (!value) return 'Укажите e-mail';
    return EMAIL_RE.test(value) ? null : 'Введите корректный e-mail';
  },
  format: (data) => (data.get('format') ? null : 'Выберите формат участия'),
  consent: (data) => (data.get('consent') ? null : 'Нужно согласие с правилами участия'),
};

// Поле проверяется после первого ухода из него — не ругаемся, пока человек печатает.
const touched = new Set();

function validate(names = Object.keys(RULES)) {
  const data = new FormData(form);
  const errors = names.map((name) => [name, RULES[name](data)]).filter(([, message]) => message);

  names.forEach((name) => setFieldError(form, name, null));
  errors.forEach(([name, message]) => setFieldError(form, name, message));
  return errors;
}

function setLoading(isLoading) {
  submitButton.disabled = isLoading;
  submitButton.toggleAttribute('aria-busy', isLoading);
  submitButton.textContent = isLoading ? 'Отправка…' : 'Отправить заявку';
  form.querySelectorAll('input, textarea').forEach((control) => {
    control.readOnly = isLoading;
  });
}

form.addEventListener('focusout', (event) => {
  const name = event.target.name;
  if (!(name in RULES)) return;
  // Фокус ушёл на «Отправить»: проверит submit. Иначе текст ошибки сдвинет кнопку
  // вниз между mousedown и mouseup, и клик «промахнётся».
  if (event.relatedTarget === submitButton) return;
  touched.add(name);
  validate([name]);
});

form.addEventListener('input', (event) => {
  const name = event.target.name;
  if (touched.has(name)) validate([name]);
});

form.addEventListener('change', (event) => {
  // Радио и чекбокс: ошибка снимается сразу после выбора.
  const name = event.target.name;
  if (name === 'format' || name === 'consent') validate([name]);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.hidden = true;

  const errors = validate();
  if (errors.length > 0) {
    Object.keys(RULES).forEach((name) => touched.add(name));
    // Фокус на первое поле с ошибкой — экранный диктор прочитает его описание.
    const [firstName] = errors[0];
    const control = form.elements.namedItem(firstName);
    (control instanceof RadioNodeList ? control[0] : control).focus();
    return;
  }

  setLoading(true);
  const data = new FormData(form);
  try {
    await submitRegistration(
      {
        eventId: getParam('event') ?? 'semantic-html',
        name: String(data.get('name')),
        email: String(data.get('email')),
      },
      { shouldFail: getParam('fail') === '1' },
    );
    form.hidden = true;
    success.hidden = false;
    success.querySelector('[data-success-title]').focus();
  } catch (error) {
    formError.textContent = `Не удалось отправить заявку: ${error.message}. Данные сохранены — попробуйте ещё раз.`;
    formError.hidden = false;
  } finally {
    setLoading(false);
  }
});
