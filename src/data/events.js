/**
 * Моковые данные каталога. В следующих работах будут заменены ответом API —
 * поэтому структура записи совпадает с тем, что ожидают компоненты.
 *
 * @typedef {object} CampusEvent
 * @property {string} id
 * @property {string} title
 * @property {keyof typeof CATEGORY_LABELS} category
 * @property {string} startsAt      ISO-дата и время начала
 * @property {string} publishedAt   ISO-дата публикации (для сортировки «Сначала новые»)
 * @property {string} place
 * @property {'offline' | 'online'} format
 * @property {'all' | 'beginner' | 'advanced'} level
 * @property {number} seatsLeft
 * @property {number} seatsTotal
 */

export const CATEGORY_LABELS = {
  frontend: 'Frontend',
  backend: 'Backend',
  'ux-ui': 'UX/UI',
  career: 'Карьера',
  tools: 'Инструменты',
};

/** @type {CampusEvent[]} */
export const EVENTS = [
  {
    id: 'semantic-html',
    title: 'Семантический HTML',
    category: 'frontend',
    startsAt: '2026-09-18T16:00',
    publishedAt: '2026-09-01',
    place: 'ауд. 304',
    format: 'offline',
    level: 'all',
    seatsLeft: 18,
    seatsTotal: 40,
  },
  {
    id: 'git-basics',
    title: 'Git без страха',
    category: 'tools',
    startsAt: '2026-09-19T14:30',
    publishedAt: '2026-09-03',
    place: 'online',
    format: 'online',
    level: 'beginner',
    seatsLeft: 8,
    seatsTotal: 30,
  },
  {
    id: 'ux-review',
    title: 'UX-разбор интерфейсов',
    category: 'ux-ui',
    startsAt: '2026-09-21T17:00',
    publishedAt: '2026-09-05',
    place: 'коворкинг',
    format: 'offline',
    level: 'all',
    seatsLeft: 5,
    seatsTotal: 20,
  },
  {
    id: 'rest-api',
    title: 'REST API на практике',
    category: 'backend',
    startsAt: '2026-09-23T15:00',
    publishedAt: '2026-09-02',
    place: 'ауд. 211',
    format: 'offline',
    level: 'advanced',
    seatsLeft: 14,
    seatsTotal: 30,
  },
  {
    id: 'dev-portfolio',
    title: 'Портфолио разработчика',
    category: 'career',
    startsAt: '2026-09-25T18:00',
    publishedAt: '2026-09-06',
    place: 'online',
    format: 'online',
    level: 'all',
    seatsLeft: 32,
    seatsTotal: 100,
  },
  {
    id: 'web-a11y',
    title: 'Доступность в вебе',
    category: 'frontend',
    startsAt: '2026-09-27T13:00',
    publishedAt: '2026-09-07',
    place: 'ауд. 118',
    format: 'offline',
    level: 'beginner',
    seatsLeft: 10,
    seatsTotal: 25,
  },
  {
    id: 'css-grid',
    title: 'CSS Grid: сетки без боли и медиазапросов',
    category: 'frontend',
    startsAt: '2026-09-29T16:00',
    publishedAt: '2026-09-08',
    place: 'ауд. 304',
    format: 'offline',
    level: 'advanced',
    seatsLeft: 0,
    seatsTotal: 30,
  },
  {
    id: 'figma-handoff',
    title: 'Передача макета из Figma в разработку',
    category: 'ux-ui',
    startsAt: '2026-10-01T17:00',
    publishedAt: '2026-09-09',
    place: 'online',
    format: 'online',
    level: 'beginner',
    seatsLeft: 41,
    seatsTotal: 60,
  },
];

/** «Сегодня» для моковых данных — чтобы фильтр «На этой неделе» работал на сентябрьских событиях. */
export const MOCK_TODAY = '2026-09-17';

/** Избранное по умолчанию (как в макете) — до первого действия пользователя. */
export const DEFAULT_FAVORITES = ['git-basics', 'web-a11y'];
