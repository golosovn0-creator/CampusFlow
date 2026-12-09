import { CATEGORY_LABELS } from '../data/events.js';
import { formatSeats, formatShortDateTime } from '../utils/format.js';

const LOW_SEATS_THRESHOLD = 5;

/**
 * EventCard — карточка мероприятия в каталоге.
 * Разметка живёт в <template id="event-card-template"> (index.html),
 * компонент только наполняет её данными через textContent (без innerHTML → без XSS).
 *
 * @param {HTMLTemplateElement} template
 * @param {import('../data/events.js').CampusEvent} event
 * @param {{ isFavorite: boolean }} state
 * @returns {DocumentFragment}
 */
export function createEventCard(template, event, { isFavorite }) {
  const fragment = template.content.cloneNode(true);
  const slot = (name) => fragment.querySelector(`[data-slot="${name}"]`);

  slot('category').textContent = CATEGORY_LABELS[event.category] ?? event.category;

  const link = slot('link');
  link.href = `/event.html?id=${encodeURIComponent(event.id)}`;
  link.textContent = event.title;

  const date = slot('date');
  date.dateTime = event.startsAt;
  date.textContent = formatShortDateTime(event.startsAt);

  slot('place').textContent = event.place;

  const seats = slot('seats');
  seats.textContent = formatSeats(event.seatsLeft);
  if (event.seatsLeft === 0) seats.classList.add('seats--full');
  else if (event.seatsLeft <= LOW_SEATS_THRESHOLD) seats.classList.add('seats--low');

  const favorite = fragment.querySelector('[data-favorite-toggle]');
  favorite.dataset.eventId = event.id;
  favorite.setAttribute('aria-pressed', String(isFavorite));
  // Имя кнопки постоянное, состояние передаёт aria-pressed.
  slot('favorite-label').textContent = `В избранное: ${event.title}`;

  return fragment;
}

/** Скелетон для состояния загрузки — столько же карточек, сколько на странице. */
export function createEventCardSkeletons(template, count) {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) fragment.append(template.content.cloneNode(true));
  return fragment;
}
