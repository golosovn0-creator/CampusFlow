import '../main.js';
import { initFavoriteToggles } from '../components/favorite-toggle.js';
import { initTabs } from '../components/tabs.js';
import { isRegistered } from '../services/api.js';
import { isFavorite } from '../services/favorites.js';
import { plural } from '../utils/format.js';
import { getParam } from '../utils/url.js';

// В ПР №1 детальная страница статична (одно мероприятие) — см. README.
const EVENT_ID = 'semantic-html';
const SEATS_TOTAL = 40;

const booking = document.querySelector('[data-booking]');
const actions = booking.querySelector('[data-booking-actions]');
const registerLink = actions.querySelector('a');
const favoriteButton = actions.querySelector('[data-favorite-toggle]');

/**
 * Кнопка записи: default | loading | success | disabled (мест нет).
 * default — это ссылка на форму регистрации; остальные состояния — не переходы,
 * поэтому вместо ссылки показываем неактивную кнопку или статус.
 */
function renderBookingState(status, seatsLeft) {
  const label = booking.querySelector('[data-seats-label]');
  const meter = booking.querySelector('[data-seats-meter]');

  label.textContent =
    seatsLeft > 0
      ? `Осталось ${seatsLeft} из ${plural(SEATS_TOTAL, ['места', 'мест', 'мест'])}`
      : 'Свободных мест нет';
  label.classList.toggle('seats--full', seatsLeft === 0);
  meter.value = SEATS_TOTAL - seatsLeft;

  let replacement = registerLink;

  if (status === 'loading') {
    replacement = button('Проверяем места…', { busy: true });
  } else if (status === 'full') {
    replacement = button('Мест нет');
  } else if (status === 'success') {
    replacement = document.createElement('p');
    replacement.className = 'alert alert--success booking-card__status';
    replacement.setAttribute('role', 'status');
    replacement.innerHTML =
      '<strong>✓ Вы записаны</strong> <a href="/my-events.html">Открыть «Мои события»</a>';
  }

  actions.firstElementChild.replaceWith(replacement);
}

function button(text, { busy = false } = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'button button--primary button--block';
  el.disabled = true;
  el.textContent = text;
  if (busy) el.setAttribute('aria-busy', 'true');
  return el;
}

function init() {
  initTabs(document.querySelector('[data-tabs]'));

  favoriteButton.setAttribute('aria-pressed', String(isFavorite(EVENT_ID)));
  initFavoriteToggles(actions);

  // Демонстрация состояний: ?state=loading | ?state=success | ?seats=0
  const seatsLeft = Number(getParam('seats') ?? 18);
  const demoState = getParam('state');

  if (demoState === 'loading') renderBookingState('loading', seatsLeft);
  else if (demoState === 'success' || isRegistered(EVENT_ID))
    renderBookingState('success', seatsLeft);
  else if (seatsLeft === 0) renderBookingState('full', 0);
  else renderBookingState('default', seatsLeft);
}

init();
