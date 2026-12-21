// Модель приложения и операции над ней. Модуль не знает о DOM и localStorage.

export const STATUSES = ['new', 'in_progress', 'done'];
export const FILTERS = ['all', ...STATUSES];
export const TITLE_MIN = 3;
export const TITLE_MAX = 80;
export const DESCRIPTION_MIN = 5;
export const DESCRIPTION_MAX = 240;

export const state = {
  projects: [],
  query: '',
  filter: 'all',
  theme: null, // null — выбор не сделан, тема по prefers-color-scheme
  phase: 'loading', // loading | error | ready
  error: '',
  warning: '',
  lastDeleted: null, // индивидуальный вариант 8: { project, index } последнего удаления
};

/** Проверка структуры одного проекта (данные из JSON и localStorage). */
export function isValidProject(p) {
  if (!p || typeof p !== 'object') return false;
  if (typeof p.id !== 'string' || !p.id) return false;
  if (typeof p.title !== 'string' || typeof p.description !== 'string') return false;
  if (!STATUSES.includes(p.status)) return false;
  if (!Number.isInteger(p.progress) || p.progress < 0 || p.progress > 100) return false;
  if (p.status === 'new' && p.progress !== 0) return false;
  if (p.status === 'done' && p.progress !== 100) return false;
  if (p.status === 'in_progress' && (p.progress < 1 || p.progress > 99)) return false;
  return true;
}

export function isValidProjectList(list) {
  return Array.isArray(list) && list.every(isValidProject);
}

const normalize = (text) => text.toLocaleLowerCase('ru').trim();

/** Производные данные: видимые проекты = фильтр по статусу И поиск по названию/описанию. */
export function getVisibleProjects() {
  const query = normalize(state.query);
  return state.projects.filter((p) => {
    if (state.filter !== 'all' && p.status !== state.filter) return false;
    if (!query) return true;
    return normalize(p.title).includes(query) || normalize(p.description).includes(query);
  });
}

/** Счётчики считаются по всем проектам, независимо от фильтра и поиска. */
export function getStats() {
  return {
    total: state.projects.length,
    working: state.projects.filter((p) => p.status === 'in_progress').length,
    done: state.projects.filter((p) => p.status === 'done').length,
  };
}

/** Бизнес-правила формы. Возвращает поле и текст первой ошибки либо null. */
export function validateProject(title, description) {
  const t = title.trim();
  const d = description.trim();
  if (t.length < TITLE_MIN || t.length > TITLE_MAX) {
    return {
      field: 'title',
      message: `Название: от ${TITLE_MIN} до ${TITLE_MAX} символов без пробелов по краям (сейчас ${t.length}).`,
    };
  }
  if (d.length < DESCRIPTION_MIN || d.length > DESCRIPTION_MAX) {
    return {
      field: 'description',
      message: `Описание: от ${DESCRIPTION_MIN} до ${DESCRIPTION_MAX} символов без пробелов по краям (сейчас ${d.length}).`,
    };
  }
  return null;
}

function createId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function addProject(title, description) {
  const error = validateProject(title, description);
  if (error) return { ok: false, error };
  const project = {
    id: createId(),
    title: title.trim(),
    description: description.trim(),
    status: 'new',
    progress: 0,
  };
  state.projects.push(project);
  return { ok: true, project };
}

/** Правило прогресса: new = 0, done = 100, in_progress — сохранить 1–99, иначе 50. */
export function progressFor(status, current) {
  if (status === 'new') return 0;
  if (status === 'done') return 100;
  return current >= 1 && current <= 99 ? current : 50;
}

export function changeStatus(id, status) {
  const project = state.projects.find((p) => p.id === id);
  if (!project || !STATUSES.includes(status)) return null;
  project.status = status;
  project.progress = progressFor(status, project.progress);
  return project;
}

export function removeProject(id) {
  const index = state.projects.findIndex((p) => p.id === id);
  if (index === -1) return null;
  const [project] = state.projects.splice(index, 1);
  state.lastDeleted = { project, index };
  return state.lastDeleted;
}

/** Индивидуальный вариант 8: вернуть последний удалённый проект на прежнее место. */
export function undoLastDelete() {
  const entry = state.lastDeleted;
  state.lastDeleted = null;
  if (!entry || state.projects.some((p) => p.id === entry.project.id)) return null;
  const index = Math.min(entry.index, state.projects.length);
  state.projects.splice(index, 0, entry.project);
  return entry.project;
}

export function resetFilters() {
  state.query = '';
  state.filter = 'all';
}
