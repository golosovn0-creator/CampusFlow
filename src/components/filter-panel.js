/**
 * FilterPanel — боковая панель «Мои фильтры».
 * Desktop: всегда видна справа. Tablet/mobile: свёрнута, раскрывается кнопкой
 * «Ещё фильтры» прямо над результатами (disclosure, а не модальное окно).
 */
export function initFilterPanel({ toggle, panel }) {
  if (!toggle || !panel) return { close() {} };

  const setOpen = (isOpen) => {
    toggle.setAttribute('aria-expanded', String(isOpen));
    panel.classList.toggle('filter-panel--open', isOpen);
  };

  toggle.addEventListener('click', () => {
    const isOpen = toggle.getAttribute('aria-expanded') !== 'true';
    setOpen(isOpen);
    if (isOpen) panel.querySelector('select, input, button')?.focus();
  });

  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });

  return { close: () => setOpen(false) };
}

/** Число применённых фильтров панели — показывается на кнопке «Ещё фильтры». */
export function countAppliedFilters({ date, formats, level }) {
  return Number(date !== 'any') + formats.length + Number(level !== 'all');
}
