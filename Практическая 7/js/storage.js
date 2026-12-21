// Чтение и запись состояния в localStorage. Модуль не меняет state напрямую.
import { isValidProjectList } from './state.js';

const KEY = 'project-hub:v1';
const THEMES = ['light', 'dark'];

/**
 * Возвращает одно из трёх:
 *  { status: 'missing', theme? }      — проектов нет (первый запуск, хранилище недоступно
 *                                        или сохранена только тема);
 *  { status: 'ok', projects, theme }  — данные прошли проверку; пустой массив тоже допустим;
 *  { status: 'corrupt', theme }       — JSON не разбирается или структура неверна.
 */
export function readStorage() {
  let raw;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return { status: 'missing' };
  }
  if (raw === null) return { status: 'missing' };

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', theme: null };
  }
  const theme = THEMES.includes(data?.theme) ? data.theme : null;
  // Сохранена только тема (проекты ещё ни разу не загрузились) — данных о проектах нет.
  if (data && typeof data === 'object' && !('projects' in data)) return { status: 'missing', theme };
  if (!data || typeof data !== 'object' || !isValidProjectList(data.projects)) {
    return { status: 'corrupt', theme };
  }
  return { status: 'ok', projects: data.projects, theme };
}

/**
 * true — сохранено; false — запись не удалась, приложение продолжает работать в памяти.
 * projects === null — проекты не загружены (фаза error/loading): сохраняется только тема,
 * чтобы пустой массив не подменил исходные данные при следующем запуске.
 */
export function writeStorage(projects, theme) {
  const data = projects === null ? { theme } : { projects, theme };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
