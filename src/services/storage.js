/**
 * Обёртка над localStorage: в приватном режиме или при запрете хранилища
 * браузер бросает исключение — интерфейс не должен из-за этого ломаться.
 */
const PREFIX = 'campusflow:';

export function readJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Хранилище недоступно — состояние живёт только до перезагрузки.
  }
}
