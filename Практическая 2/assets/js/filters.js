// Раскрывающийся блок «Фильтры» (уровень 3).
// Кнопка сообщает состояние через aria-expanded, блок связан с ней через aria-controls.
const button = document.querySelector('#filter-toggle');
const filters = document.querySelector('#filters');
const statusFilter = document.querySelector('#status-filter');
const result = document.querySelector('#filter-result');
const tickets = document.querySelectorAll('article[data-status]');

button.addEventListener('click', () => {
  const isOpen = button.getAttribute('aria-expanded') === 'true';
  button.setAttribute('aria-expanded', String(!isOpen));
  filters.hidden = isOpen;
  button.textContent = isOpen ? 'Показать фильтры' : 'Скрыть фильтры';
});

// Фильтрация карточек по статусу: скрытые карточки получают hidden
// и пропадают и с экрана, и из порядка Tab, и из дерева доступности.
statusFilter.addEventListener('change', () => {
  const value = statusFilter.value;
  let shown = 0;
  tickets.forEach((ticket) => {
    const match = value === 'all' || ticket.dataset.status === value;
    ticket.hidden = !match;
    if (match) shown += 1;
  });
  result.textContent = `Показано обращений: ${shown} из ${tickets.length}`;
});
