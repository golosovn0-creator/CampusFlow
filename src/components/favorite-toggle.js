import { setFavorite } from '../services/favorites.js';

/**
 * FavoriteToggle — кнопка-переключатель «в избранном / не в избранном».
 * Один обработчик на контейнер (делегирование) обслуживает все карточки,
 * в том числе перерисованные после фильтрации.
 */
export function initFavoriteToggles(container) {
  container.addEventListener('click', (event) => {
    const button = event.target.closest('[data-favorite-toggle]');
    if (!button || !container.contains(button)) return;

    const next = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(next));
    setFavorite(button.dataset.eventId, next);
  });
}
