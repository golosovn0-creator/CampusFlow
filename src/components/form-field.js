/**
 * Отображение ошибки конкретного поля:
 * aria-invalid на поле + текст в элементе, на который ссылается aria-describedby.
 */
export function setFieldError(form, name, message) {
  const controls = form.elements.namedItem(name);
  const errorEl = form.querySelector(`[data-error-for="${name}"]`);
  const list = controls instanceof RadioNodeList ? [...controls] : [controls];

  list.forEach((control) => {
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  });
  if (errorEl) errorEl.textContent = message ?? '';
}
