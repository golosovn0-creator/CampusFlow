/* ОСНОВНАЯ РАБОТА: реализуйте переключение темы без библиотеки.
 * "auto" означает отсутствие атрибута data-theme у <html>.
 * В таком случае тёмную тему применяет CSS media query.
 * Настройку нужно сохранять в localStorage (ключ "atlas-theme").
 */
const root = document.documentElement;
const themeSelect = document.querySelector('#theme-select');
const demoAction = document.querySelector('#demo-action');
const demoFeedback = document.querySelector('#demo-feedback');

const densitySelect = document.querySelector('#density-select');

const THEME_KEY = 'atlas-theme';
const THEMES = ['auto', 'light', 'dark'];
const DENSITY_KEY = 'atlas-density';
const DENSITIES = ['normal', 'compact'];

/* Хранилище может быть недоступно (приватный режим, запрет cookies):
 * тогда настройка просто не запоминается, а интерфейс продолжает работать. */
function readSetting(key, allowed, fallback) {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function saveSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* хранение недоступно — выбор действует до перезагрузки */
  }
}

function applyTheme(choice) {
  const theme = THEMES.includes(choice) ? choice : 'auto';
  if (theme === 'auto') {
    root.removeAttribute('data-theme'); // тему выбирает @media (prefers-color-scheme)
  } else {
    root.dataset.theme = theme;
  }
  if (themeSelect) themeSelect.value = theme;
  return theme;
}

applyTheme(readSetting(THEME_KEY, THEMES, 'auto'));

themeSelect?.addEventListener('change', () => {
  saveSetting(THEME_KEY, applyTheme(themeSelect.value));
});

/* Обратная связь от кнопки — уже готова. */
demoAction?.addEventListener('click', () => {
  demoFeedback.textContent = 'Демонстрация: действие выполнено, новая заявка создана.';
});

/* САМОСТОЯТЕЛЬНАЯ РАБОТА: переключатель плотности и сохранение выбора.
 * Плотность хранится отдельно от темы и меняет только data-density. */
function applyDensity(choice) {
  const density = DENSITIES.includes(choice) ? choice : 'normal';
  if (density === 'normal') {
    root.removeAttribute('data-density');
  } else {
    root.dataset.density = density;
  }
  if (densitySelect) densitySelect.value = density;
  return density;
}

applyDensity(readSetting(DENSITY_KEY, DENSITIES, 'normal'));

// На страницах без переключателя плотность всё равно применяется из сохранённой настройки.
densitySelect?.addEventListener('change', () => {
  saveSetting(DENSITY_KEY, applyDensity(densitySelect.value));
});
