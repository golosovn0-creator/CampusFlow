/**
 * Шапка сайта: на узких экранах навигация сворачивается в меню.
 * Кнопка управляет видимостью через aria-expanded — стили читают этот атрибут.
 */
export function initSiteHeader(root = document) {
  const toggle = root.querySelector('[data-menu-toggle]');
  if (!toggle) return;

  const header = toggle.closest('.site-header');
  const setOpen = (isOpen) => {
    toggle.setAttribute('aria-expanded', String(isOpen));
    header.classList.toggle('site-header--menu-open', isOpen);
  };

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });

  header.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });

  // Подставляем запрос из URL в поиск шапки (?q=...)
  const query = new URLSearchParams(window.location.search).get('q');
  const input = root.querySelector('#site-search-input');
  if (input && query) input.value = query;
}
