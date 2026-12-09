import { DEFAULT_FAVORITES } from '../data/events.js';
import { readJSON, writeJSON } from './storage.js';

/** Избранное общее для каталога и страницы мероприятия. */
export function getFavorites() {
  return new Set(readJSON('favorites', DEFAULT_FAVORITES));
}

export function isFavorite(id) {
  return getFavorites().has(id);
}

export function setFavorite(id, value) {
  const favorites = getFavorites();
  if (value) favorites.add(id);
  else favorites.delete(id);
  writeJSON('favorites', [...favorites]);
}
