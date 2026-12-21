// Координация: загрузка данных, обработчики событий, сохранение. Обработчики ставятся один раз.
import {
  state,
  FILTERS,
  isValidProjectList,
  addProject,
  changeStatus,
  removeProject,
  undoLastDelete,
  resetFilters,
} from './state.js';
import { readStorage, writeStorage } from './storage.js';
import { render } from './render.js';

const DATA_URL = './data/projects.json';
const LOADING_DELAY = 400; // искусственная задержка, чтобы было видно состояние Loading

const $ = (selector) => document.querySelector(selector);
const list = $('#projects');
const dialog = $('#dialog');
const form = $('#form');
const addButton = $('#add');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function persist() {
  const saved = writeStorage(state.phase === 'ready' ? state.projects : null, state.theme);
  if (!saved && !state.warning) {
    state.warning = 'Не удалось сохранить изменения в браузере: данные хранятся только до перезагрузки.';
  }
}

async function fetchProjects() {
  const response = await fetch(DATA_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Сервер ответил ${response.status} ${response.statusText}`.trim());
  const data = await response.json();
  if (!isValidProjectList(data)) throw new Error('Файл проектов имеет неверную структуру');
  return data;
}

async function loadProjects() {
  state.phase = 'loading';
  state.error = '';
  render();

  const stored = readStorage();
  if (stored.theme) state.theme = stored.theme;
  if (stored.status === 'ok') {
    // Пустой массив — тоже сохранённое состояние, исходными данными его не заменяем.
    state.projects = stored.projects;
    state.phase = 'ready';
    render();
    return;
  }
  if (stored.status === 'corrupt') {
    state.warning = 'Сохранённые данные повреждены — загружены исходные проекты.';
  }

  try {
    await wait(LOADING_DELAY);
    state.projects = await fetchProjects();
    state.phase = 'ready';
    persist();
  } catch (error) {
    state.phase = 'error';
    state.error = `Не удалось загрузить проекты: ${error.message}. Проверьте соединение и нажмите «Повторить».`;
  }
  render();
  if (state.phase === 'error') $('#retry').focus();
}

/** Перерисовка с восстановлением фокуса: карточки пересоздаются целиком. */
function update() {
  const active = document.activeElement;
  const restore =
    active?.dataset?.id && active.dataset.action
      ? `[data-action="${active.dataset.action}"][data-id="${CSS.escape(active.dataset.id)}"]`
      : null;
  render();
  if (restore) {
    // Если карточка ушла из-за фильтра, фокус переходит на заголовок раздела (main).
    (document.querySelector(restore) ?? $('#main')).focus();
  }
}

function focusAfterDelete(index) {
  const buttons = [...list.querySelectorAll('[data-action="delete"]')];
  const target = buttons[index] ?? buttons[index - 1] ?? addButton;
  target.focus();
}

// --- открытие и закрытие диалога
function openDialog() {
  form.reset();
  $('#form-error').textContent = '';
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  dialog.showModal();
  form.elements.title.focus();
}

function bindEvents() {
  $('#query').addEventListener('input', (event) => {
    state.query = event.target.value;
    render();
  });

  $('#filter').addEventListener('change', (event) => {
    state.filter = FILTERS.includes(event.target.value) ? event.target.value : 'all';
    render();
  });

  $('#reset').addEventListener('click', () => {
    resetFilters();
    render();
    $('#query').focus();
  });

  $('#retry').addEventListener('click', () => {
    state.warning = '';
    loadProjects();
  });

  addButton.addEventListener('click', openDialog);
  $('#cancel').addEventListener('click', () => dialog.close('cancel'));
  // Escape закрывает dialog нативно; при любом закрытии фокус возвращается на кнопку открытия.
  dialog.addEventListener('close', () => addButton.focus());

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { title, description } = form.elements;
    title.removeAttribute('aria-invalid');
    description.removeAttribute('aria-invalid');
    const result = addProject(title.value, description.value);
    if (!result.ok) {
      $('#form-error').textContent = result.error.message;
      form.elements[result.error.field].setAttribute('aria-invalid', 'true');
      form.elements[result.error.field].focus();
      return;
    }
    resetFilters();
    persist();
    form.reset();
    render();
    dialog.close('created');
  });

  // Делегирование: один обработчик на список для всех карточек.
  list.addEventListener('change', (event) => {
    const select = event.target.closest('select[data-action="status"]');
    if (!select || !list.contains(select)) return;
    changeStatus(select.dataset.id, select.value);
    persist();
    update();
  });

  list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action="delete"]');
    if (!button || !list.contains(button)) return;
    const card = button.closest('.project');
    const title = card.querySelector('.project__title').textContent;
    const index = [...list.querySelectorAll('[data-action="delete"]')].indexOf(button);
    if (!window.confirm(`Удалить проект «${title}»?`)) return; // отмена не меняет массив
    removeProject(button.dataset.id);
    persist();
    render();
    focusAfterDelete(index);
  });

  // Индивидуальный вариант 8: отмена последнего удаления.
  $('#undo-button').addEventListener('click', () => {
    const project = undoLastDelete();
    persist();
    render();
    const restored = project && list.querySelector(`[data-action="delete"][data-id="${CSS.escape(project.id)}"]`);
    (restored ?? addButton).focus();
  });

  $('#theme').addEventListener('click', () => {
    const dark = $('#theme').getAttribute('aria-pressed') === 'true';
    state.theme = dark ? 'light' : 'dark';
    persist();
    render();
  });

  // Пока пользователь не выбрал тему, следуем настройке ОС и при её изменении.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!state.theme) render();
  });
}

bindEvents();
loadProjects();
