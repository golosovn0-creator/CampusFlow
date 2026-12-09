/**
 * Pagination — номера страниц со стрелками и сокращением «…».
 * Ссылки (а не кнопки), т.к. страница результатов — адресуемое состояние (?page=2).
 *
 * @param {HTMLElement} nav — <nav aria-label="Страницы каталога">
 * @param {{ page: number, pageCount: number, onChange: (page: number) => void }} options
 */
export function renderPagination(nav, { page, pageCount, onChange }) {
  nav.replaceChildren();
  nav.hidden = pageCount <= 1;
  if (pageCount <= 1) return;

  const list = document.createElement('ul');
  list.className = 'pagination__list';

  const addItem = (content) => {
    const item = document.createElement('li');
    item.append(content);
    list.append(item);
  };

  const pageLink = (target, label, { text = String(target), modifier = '' } = {}) => {
    // Недоступная стрелка — не ссылка: на неё нельзя перейти.
    if (target < 1 || target > pageCount) {
      const span = document.createElement('span');
      span.className = `pagination__item pagination__item--disabled ${modifier}`.trim();
      span.setAttribute('aria-hidden', 'true');
      span.textContent = text;
      return span;
    }
    const link = document.createElement('a');
    link.className = `pagination__item ${modifier}`.trim();
    link.href = `?page=${target}`;
    link.textContent = text;
    if (label) link.setAttribute('aria-label', label);
    if (target === page) link.setAttribute('aria-current', 'page');
    link.addEventListener('click', (event) => {
      event.preventDefault();
      onChange(target);
    });
    return link;
  };

  addItem(pageLink(page - 1, 'Предыдущая страница', { text: '‹' }));
  pageNumbers(page, pageCount).forEach((value) => {
    if (value === '…') {
      const gap = document.createElement('span');
      gap.className = 'pagination__item pagination__item--gap';
      gap.textContent = '…';
      addItem(gap);
    } else {
      addItem(pageLink(value, `Страница ${value}`));
    }
  });
  addItem(pageLink(page + 1, 'Следующая страница', { text: '›' }));

  nav.append(list);
}

/** [1, 2, 3, '…', 8] — первая, последняя и соседи текущей страницы. */
export function pageNumbers(page, pageCount) {
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  if (page <= 3) [2, 3].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);

  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? ['…', p] : [p]));
}
