// Представление: строит DOM из state. Пользовательский текст — только через textContent.
import { state, getVisibleProjects, getStats } from './state.js';

const $ = (selector) => document.querySelector(selector);

function renderStats() {
  const ready = state.phase === 'ready';
  const stats = getStats();
  $('#total').textContent = ready ? stats.total : '—';
  $('#working').textContent = ready ? stats.working : '—';
  $('#done').textContent = ready ? stats.done : '—';
}

function createCard(project) {
  const card = $('#project-template').content.firstElementChild.cloneNode(true);
  card.dataset.id = project.id;
  card.dataset.status = project.status;
  card.querySelector('.project__title').textContent = project.title;
  card.querySelector('.project__description').textContent = project.description;

  const select = card.querySelector('[data-action="status"]');
  select.value = project.status;
  select.dataset.id = project.id;
  select.setAttribute('aria-label', `Статус проекта «${project.title}»`);

  const progress = card.querySelector('progress');
  progress.value = project.progress;
  progress.setAttribute('aria-label', `Прогресс проекта «${project.title}»`);
  card.querySelector('.project__percent').textContent = `Прогресс: ${project.progress}%`;

  const remove = card.querySelector('[data-action="delete"]');
  remove.dataset.id = project.id;
  remove.setAttribute('aria-label', `Удалить проект «${project.title}»`);
  return card;
}

function renderList() {
  const list = $('#projects');
  const message = $('#message');
  const retry = $('#retry');
  const reset = $('#reset');
  list.setAttribute('aria-busy', String(state.phase === 'loading'));
  retry.hidden = true;
  reset.hidden = true;
  message.hidden = false;

  if (state.phase === 'loading') {
    message.textContent = 'Загрузка проектов…';
    list.replaceChildren();
    return;
  }
  if (state.phase === 'error') {
    message.textContent = state.error || 'Не удалось загрузить проекты.';
    retry.hidden = false;
    list.replaceChildren();
    return;
  }

  const visible = getVisibleProjects();
  list.replaceChildren(...visible.map(createCard));
  const filtered = state.query.trim() !== '' || state.filter !== 'all';
  if (visible.length > 0) {
    message.textContent = filtered
      ? `Найдено проектов: ${visible.length} из ${state.projects.length}.`
      : '';
    message.hidden = !filtered;
  } else if (state.projects.length === 0) {
    message.textContent = 'Проектов пока нет. Создайте первый проект кнопкой «Новый проект».';
  } else {
    message.textContent = 'По заданным условиям проекты не найдены.';
    reset.hidden = false;
  }
}

function renderControls() {
  const query = $('#query');
  // Поле поиска не пересоздаётся — меняем значение, только если оно разошлось с моделью.
  if (query.value !== state.query) query.value = state.query;
  $('#filter').value = state.filter;
  const busy = state.phase !== 'ready';
  query.disabled = busy;
  $('#filter').disabled = busy;
  $('#add').disabled = busy;
}

function renderTheme() {
  const dark = state.theme
    ? state.theme === 'dark'
    : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (state.theme) document.documentElement.dataset.theme = state.theme;
  else document.documentElement.removeAttribute('data-theme');
  $('#theme').setAttribute('aria-pressed', String(dark));
}

function renderNotices() {
  const warning = $('#warning');
  warning.textContent = state.warning;
  warning.hidden = !state.warning;

  const undo = $('#undo');
  if (state.lastDeleted && state.phase === 'ready') {
    $('#undo-text').textContent = `Проект «${state.lastDeleted.project.title}» удалён.`;
    undo.hidden = false;
  } else {
    undo.hidden = true;
  }
}

export function render() {
  renderTheme();
  renderStats();
  renderControls();
  renderNotices();
  renderList();
}
