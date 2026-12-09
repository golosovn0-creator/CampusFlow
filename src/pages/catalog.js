import '../main.js';
import { createEventCard, createEventCardSkeletons } from '../components/event-card.js';
import { initFavoriteToggles } from '../components/favorite-toggle.js';
import { countAppliedFilters, initFilterPanel } from '../components/filter-panel.js';
import { renderPagination } from '../components/pagination.js';
import { CATEGORY_LABELS, MOCK_TODAY } from '../data/events.js';
import { fetchEvents } from '../services/api.js';
import { getFavorites } from '../services/favorites.js';
import { plural } from '../utils/format.js';
import { getParam } from '../utils/url.js';

const PAGE_SIZE = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

const dom = {
  controls: document.querySelector('#catalog-controls'),
  panelForm: document.querySelector('#filter-panel-form'),
  list: document.querySelector('[data-event-list]'),
  results: document.querySelector('[data-results]'),
  empty: document.querySelector('[data-empty-state]'),
  count: document.querySelector('[data-results-count]'),
  pagination: document.querySelector('[data-pagination]'),
  filterCount: document.querySelector('[data-filter-count]'),
  cardTemplate: document.querySelector('#event-card-template'),
  skeletonTemplate: document.querySelector('#event-card-skeleton-template'),
};

const state = {
  status: 'loading', // loading | ready
  events: [],
  page: 1,
  toolbar: readToolbar(),
  panel: readPanel(),
};

/* ---------- чтение форм ---------- */

function readToolbar() {
  const data = new FormData(dom.controls);
  return {
    query: String(data.get('q') ?? '')
      .trim()
      .toLowerCase(),
    sort: data.get('sort'),
    category: data.get('category'),
  };
}

function readPanel() {
  const data = new FormData(dom.panelForm);
  return { date: data.get('date'), formats: data.getAll('format'), level: data.get('level') };
}

/* ---------- фильтрация и сортировка ---------- */

const SORTERS = {
  newest: (a, b) => b.publishedAt.localeCompare(a.publishedAt),
  date: (a, b) => a.startsAt.localeCompare(b.startsAt),
  seats: (a, b) => b.seatsLeft - a.seatsLeft,
};

function matchesDate(event, range) {
  if (range === 'any') return true;
  const days = (new Date(event.startsAt) - new Date(MOCK_TODAY)) / DAY_MS;
  return days >= 0 && days < (range === 'week' ? 7 : 31);
}

function selectEvents({ events, toolbar, panel }) {
  return events
    .filter((event) => toolbar.category === 'all' || event.category === toolbar.category)
    .filter((event) => {
      if (!toolbar.query) return true;
      const haystack = `${event.title} ${CATEGORY_LABELS[event.category]}`.toLowerCase();
      return haystack.includes(toolbar.query);
    })
    .filter((event) => panel.formats.length === 0 || panel.formats.includes(event.format))
    .filter((event) => panel.level === 'all' || event.level === panel.level)
    .filter((event) => matchesDate(event, panel.date))
    .toSorted(SORTERS[toolbar.sort] ?? SORTERS.newest);
}

/* ---------- отрисовка состояний: loading / results / empty ---------- */

function render() {
  const appliedCount = countAppliedFilters(state.panel);
  dom.filterCount.hidden = appliedCount === 0;
  dom.filterCount.textContent = String(appliedCount);

  if (state.status === 'loading') {
    dom.results.setAttribute('aria-busy', 'true');
    dom.count.textContent = 'Загружаем мероприятия…';
    dom.empty.hidden = true;
    dom.list.hidden = false;
    dom.list.replaceChildren(createEventCardSkeletons(dom.skeletonTemplate, PAGE_SIZE));
    dom.pagination.hidden = true;
    return;
  }

  dom.results.removeAttribute('aria-busy');
  const found = selectEvents(state);
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  state.page = Math.min(state.page, pageCount);

  dom.count.textContent = plural(found.length, ['событие', 'события', 'событий']);
  dom.empty.hidden = found.length > 0;
  dom.list.hidden = found.length === 0;

  const favorites = getFavorites();
  const pageItems = found.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
  dom.list.replaceChildren(
    ...pageItems.map((event) =>
      createEventCard(dom.cardTemplate, event, { isFavorite: favorites.has(event.id) }),
    ),
  );

  renderPagination(dom.pagination, {
    page: state.page,
    pageCount: found.length === 0 ? 0 : pageCount,
    onChange: (page) => {
      state.page = page;
      render();
      dom.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  });
}

/* ---------- события ---------- */

let searchTimer;

function applyToolbar() {
  state.toolbar = readToolbar();
  state.page = 1;
  render();
}

function init() {
  // Запрос из поиска в шапке: /?q=git
  const initialQuery = getParam('q');
  if (initialQuery) {
    dom.controls.elements.namedItem('q').value = initialQuery;
    state.toolbar = readToolbar();
  }

  dom.controls.addEventListener('submit', (event) => event.preventDefault());

  dom.controls.addEventListener('input', (event) => {
    // Поиск — с задержкой, чтобы не перерисовывать список на каждую букву.
    if (event.target.type === 'search') {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applyToolbar, 250);
    }
  });

  // Чипы и сортировка применяются сразу.
  dom.controls.addEventListener('change', (event) => {
    if (event.target.type !== 'search') applyToolbar();
  });

  // «Сбросить» очищает всё: и верхнюю панель, и «Мои фильтры».
  dom.controls.addEventListener('reset', () => {
    dom.panelForm.reset();
    // Событие reset срабатывает до очистки полей — читаем значения в следующем тике.
    setTimeout(() => {
      state.panel = readPanel();
      applyToolbar();
    });
  });

  // Боковая панель применяется по кнопке «Применить».
  const panel = initFilterPanel({
    toggle: document.querySelector('[data-filter-toggle]'),
    panel: document.querySelector('#filter-panel'),
  });

  dom.panelForm.addEventListener('submit', (event) => {
    event.preventDefault();
    state.panel = readPanel();
    state.page = 1;
    panel.close();
    render();
  });

  document.querySelector('[data-reset-all]').addEventListener('click', () => {
    dom.controls.reset();
    dom.controls.elements.namedItem('q').focus();
  });

  initFavoriteToggles(dom.list);

  render();
  loadEvents();
}

async function loadEvents() {
  // Демонстрация состояний для защиты: ?state=loading или ?state=empty
  const demoState = getParam('state');
  if (demoState === 'loading') return;

  const events = await fetchEvents();
  state.events = demoState === 'empty' ? [] : events;
  state.status = 'ready';
  render();
}

init();
