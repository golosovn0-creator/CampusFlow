// Экраны приложения. Шаблоны — статичная разметка из templates.js; данные API и ввод
// пользователя попадают в DOM только через textContent / value / атрибуты.
import * as T from './templates.js';
import { api } from '../services/api.js';
import { reference } from '../services/reference.js';
import { navigate, refresh, currentState } from '../router.js';
import { getDraft, updateDraft, resetDraft, takeStorageWarning } from '../state/draft.js';
import { calculatePrice, formatMoney, formatInterval, formatHour, isWeekend, isCalendarDate, freeStarts, overlaps } from '../domain/pricing.js';
import { validateStep, firstInvalidStep, stepForServerMessage } from '../domain/validation.js';

const app = document.querySelector('#app');
const $ = (sel, root = app) => root.querySelector(sel);
const el = (tag, props = {}, text) => {
  const node = Object.assign(document.createElement(tag), props);
  if (text !== undefined) node.textContent = text;
  return node;
};
const routeLink = (href, text, className = '') => {
  const link = el('a', { href, className }, text);
  link.dataset.route = '';
  return link;
};
const mount = (html) => {
  app.innerHTML = html; // только статичные шаблоны без пользовательских данных
};

export const TYPE_LABELS = { desk: 'Рабочее место', meeting: 'Переговорная', office: 'Кабинет', hall: 'Конференц-зал' };
const STEP_TITLES = { 1: 'Помещение', 2: 'Дата и время', 3: 'Услуги', 4: 'Проверка' };

export function formatDate(date) {
  if (!isCalendarDate(date)) return '—';
  return new Date(`${date}T12:00:00`).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
const plural = (n, one, few, many) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};
const isPositiveInt = (value) => /^\d+$/.test(value) && Number(value) > 0;

/** Сообщение об ошибке загрузки с повторной попыткой — вместо пустого экрана. */
function showLoadError(error, retryLabel = 'Повторить') {
  const box = el('section', { className: 'panel stack' });
  box.append(
    el('h1', {}, error?.network ? 'Нет соединения с сервером' : 'Не удалось загрузить данные'),
    el('p', {}, error?.network ? 'Проверьте подключение и повторите попытку. Введённые данные черновика сохранены.' : error?.message || 'Ошибка сервера'),
  );
  const retry = el('button', { type: 'button' }, retryLabel);
  retry.addEventListener('click', () => refresh());
  box.append(retry);
  app.replaceChildren(box);
  return { title: 'Ошибка загрузки' };
}

export function renderError(error) {
  showLoadError(error);
  document.title = 'Ошибка | SpaceBook';
}

// ---------- Главная ----------
export function homeView() {
  mount(T.home);
  $('.notice')?.remove(); // служебная пометка стартового шаблона
  return { title: 'Главная' };
}

// ---------- 404 ----------
export function notFoundView(message) {
  mount(T.notFound);
  if (typeof message === 'string') $('h1').after(el('p', { className: 'muted' }, message));
  return { title: '404 — страница не найдена' };
}

// ---------- Каталог ----------
export async function catalogView({ signal }) {
  mount(T.catalog);
  const status = $('#catalog-status');
  status.textContent = 'Загрузка помещений…';
  let spaces;
  try {
    spaces = await api.spaces(signal);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return showLoadError(error);
  }
  status.textContent = '';
  $('#catalog-count').textContent = `${spaces.length} ${plural(spaces.length, 'помещение', 'помещения', 'помещений')} • актуальные тарифы`;
  const list = $('#space-list');
  list.replaceChildren(
    ...spaces.map((space) => {
      const card = T.card();
      $('.thumb', card).textContent = TYPE_LABELS[space.type] ?? 'Помещение';
      $('h2', card).textContent = space.name;
      $('.muted', card).textContent = `${TYPE_LABELS[space.type] ?? ''} · до ${space.capacity} чел.`;
      $('.price', card).textContent = `${formatMoney(space.hourlyRate)}/час`;
      const link = $('a', card);
      link.href = `/spaces/${space.id}`;
      link.setAttribute('aria-label', `Подробнее: ${space.name}`);
      return card;
    }),
  );
  return { title: 'Каталог помещений' };
}

// ---------- Карточка помещения ----------
export async function detailView({ params, signal }) {
  if (!isPositiveInt(params.id)) return notFoundView('Помещение с таким адресом не существует.');
  let room;
  let ref;
  try {
    [room, ref] = await Promise.all([api.space(params.id, signal), reference(signal)]);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    if (error.status === 404) return notFoundView(`Помещение № ${params.id} не найдено.`);
    return showLoadError(error);
  }
  mount(T.detail);
  $('.thumb').textContent = TYPE_LABELS[room.type] ?? 'Помещение';
  $('#space-name').textContent = room.name;
  $('#space-description').textContent = room.description;
  const names = ref.services.filter((s) => room.services.includes(s.id)).map((s) => s.name.toLowerCase());
  $('#space-capacity').textContent = `До ${room.capacity} ${plural(room.capacity, 'участника', 'участников', 'участников')} • ${
    names.length ? `доступны: ${names.join(', ')}` : 'без дополнительных услуг'
  }`;
  $('#space-rate').textContent = `${formatMoney(room.hourlyRate)} / час`;
  $('#space-rate').after(el('p', { className: 'muted' }, 'Оплата в учебном кейсе не производится.'));
  const start = $('#start-booking');
  start.href = `/booking/${room.id}/1`;
  return { title: room.name };
}

// ---------- Мастер бронирования ----------
let pending = false; // защита от повторной отправки (одна заявка в обработке)

export async function bookingView({ params, signal }) {
  const step = Number(params.step);
  if (!isPositiveInt(params.id) || !Number.isInteger(step) || step < 1 || step > 4 || String(step) !== params.step) {
    return notFoundView('Такого шага оформления нет.');
  }
  let room;
  let spaces;
  let ref;
  try {
    [room, spaces, ref] = await Promise.all([api.space(params.id, signal), api.spaces(signal), reference(signal)]);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    if (error.status === 404) return notFoundView(`Помещение № ${params.id} не найдено — оформить бронь нельзя.`);
    return showLoadError(error);
  }
  const { services, tariffs, meta } = ref;

  // URL — источник истины о помещении. Если черновик был для другой комнаты, параметры
  // не берутся на веру: услуги фильтруются, вместимость и время перепроверит guard.
  let draft = getDraft();
  const notices = [];
  const warning = takeStorageWarning();
  if (warning) notices.push(warning);
  if (draft.spaceId !== room.id) {
    if (draft.spaceId !== null) notices.push('Черновик был оформлен для другого помещения — параметры перепроверены для текущего.');
    draft = updateDraft({ spaceId: room.id, serviceIds: draft.serviceIds.filter((id) => room.services.includes(id)) });
  }

  // Guard: на шаг N можно попасть, только если шаги 1…N−1 валидны.
  const invalid = firstInvalidStep(step, draft, room, meta, tariffs);
  if (invalid !== null) {
    return { redirect: `/booking/${room.id}/${invalid}`, state: { flash: { text: `Сначала заполните шаг ${invalid} «${STEP_TITLES[invalid]}».` } } };
  }

  mount(T.booking);
  const form = $('#booking-form');
  const content = $('#step-content');
  const formError = $('#form-error');
  const next = $('#next-step');
  const prev = $('#prev-step');
  $('.steps').setAttribute('aria-label', `Этапы оформления, шаг ${step} из 4`);
  for (const li of app.querySelectorAll('.steps li')) {
    const n = Number(li.dataset.step);
    if (n === step) li.setAttribute('aria-current', 'step');
    if (n < step) li.classList.add('done');
  }
  // Одноразовое сообщение (guard, 409, 422) приходит через history.state и сразу стирается,
  // чтобы F5 не показывал его повторно.
  const flash = currentState()?.flash;
  if (flash) history.replaceState(null, '', location.pathname + location.search);
  if (notices.length) form.before(...notices.map((text) => el('p', { className: 'notice' }, text)));

  const summary = () => renderSummary(room, getDraft(), services, tariffs);

  if (step === 1) renderStep1(content, room, spaces);
  if (step === 2) renderStep2(content, room, meta, tariffs, flash, signal, summary);
  if (step === 3) renderStep3(content, room, services, summary);
  if (step === 4) renderStep4(content, room, services, tariffs);
  if (flash?.text && !flash.conflict) formError.textContent = flash.text;
  next.textContent = step === 4 ? 'Подтвердить' : 'Продолжить';
  summary();

  prev.addEventListener('click', () => navigate(step === 1 ? `/spaces/${room.id}` : `/booking/${room.id}/${step - 1}`));
  $('#cancel-draft').addEventListener('click', () => {
    if (!window.confirm('Отменить оформление? Черновик будет удалён.')) return;
    resetDraft();
    navigate('/spaces');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    formError.textContent = '';
    const current = getDraft();
    const result = validateStep(step, current, room, meta, tariffs);
    showFieldErrors(content, result.errors);
    if (!result.valid) {
      formError.textContent = 'Исправьте отмеченные поля.';
      content.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    if (step < 4) {
      navigate(`/booking/${room.id}/${step + 1}`);
      return;
    }
    await confirmBooking(room, current, next, formError);
  });

  const titles = { 1: 'Шаг 1 из 4: помещение', 2: 'Шаг 2 из 4: дата и время', 3: 'Шаг 3 из 4: услуги', 4: 'Шаг 4 из 4: проверка' };
  return { title: `${titles[step]} — ${room.name}` };
}

async function confirmBooking(room, draft, button, formError) {
  if (pending) return; // повторное нажатие во время запроса игнорируется
  pending = true;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Отправляем…';
  try {
    const created = await api.createBooking(draft);
    resetDraft(); // 201 Created — черновик больше не нужен
    navigate(`/confirmation/${created.id}`);
  } catch (error) {
    if (error.status === 409) {
      navigate(`/booking/${room.id}/2`, { state: { flash: { conflict: true, text: error.message } } });
    } else if (error.status === 422) {
      const target = stepForServerMessage(error.message);
      navigate(`/booking/${room.id}/${target}`, { state: { flash: { text: `Сервер отклонил данные: ${error.message}. Исправьте и повторите.` } } });
    } else if (error.network) {
      formError.replaceChildren(
        'Нет соединения с сервером. Черновик сохранён, повторная отправка не выполнялась автоматически. ',
        'Если запрос мог дойти до сервера, проверьте ',
        routeLink('/my-bookings', '«Мои бронирования»'),
        ' перед повтором.',
      );
    } else {
      formError.textContent = `Не удалось оформить бронь: ${error.message}. Черновик сохранён.`;
    }
  } finally {
    pending = false;
    if (button.isConnected) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.textContent = 'Подтвердить';
    }
  }
}

function fieldError(input, message) {
  const id = `error-${input.name}`;
  let node = document.getElementById(id);
  if (!node) {
    node = el('p', { className: 'error field-error', id });
    (input.closest('label') ?? input.closest('fieldset') ?? input).after(node);
  }
  node.textContent = message ?? '';
  node.hidden = !message;
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', id);
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}

function showFieldErrors(root, errors) {
  const seen = new Set();
  for (const input of root.querySelectorAll('[name]')) {
    if (seen.has(input.name)) continue;
    seen.add(input.name);
    fieldError(input, errors[input.name]);
  }
}

function renderStep1(content, room, spaces) {
  content.innerHTML = T.step1;
  const select = $('#space-select', content);
  select.replaceChildren(
    ...spaces.map((s) => el('option', { value: String(s.id), selected: s.id === room.id }, `${s.name} — ${formatMoney(s.hourlyRate)}/час, до ${s.capacity} чел.`)),
  );
  content.append(el('p', { className: 'muted', id: 'capacity-note' }, `Вместимость: ${room.capacity} ${plural(room.capacity, 'человек', 'человека', 'человек')}`));
  select.addEventListener('change', () => {
    const next = spaces.find((s) => s.id === Number(select.value));
    if (!next) return;
    const draft = getDraft();
    // Смена комнаты: несовместимые услуги удаляются сразу; число участников перепроверит шаг 2.
    const kept = draft.serviceIds.filter((id) => next.services.includes(id));
    const notes = [];
    if (kept.length !== draft.serviceIds.length) notes.push('недоступные в этом помещении услуги убраны');
    if (Number.isInteger(draft.people) && draft.people > next.capacity) notes.push(`участников больше вместимости (${next.capacity}) — исправьте на шаге 2`);
    updateDraft({ spaceId: next.id, serviceIds: kept });
    const flash = notes.length ? { text: `Помещение изменено: ${notes.join('; ')}.` } : null;
    navigate(`/booking/${next.id}/1`, { replace: true, state: flash && { flash } });
  });
}

function renderStep2(content, room, meta, tariffs, flash, signal, summary) {
  content.innerHTML = T.step2;
  const draft = getDraft();
  const form = content;
  const field = (name) => form.querySelector(`[name="${name}"]`);
  field('date').value = draft.date;
  field('date').min = meta.today;
  field('startHour').value = Number.isInteger(draft.startHour) ? draft.startHour : '';
  field('startHour').max = String(tariffs.closeHour - tariffs.minHours);
  field('hours').value = Number.isInteger(draft.hours) ? draft.hours : '';
  field('hours').max = String(tariffs.maxHours);
  field('people').value = Number.isInteger(draft.people) ? draft.people : '';
  field('people').max = String(room.capacity);
  field('people').closest('label').append(el('small', { className: 'muted' }, `Вместимость помещения: до ${room.capacity} чел.`));

  const busyBox = el('div', { className: 'busy', id: 'busy', role: 'status' });
  content.querySelector('.stack').append(busyBox);
  if (flash?.conflict) {
    const alert = el('div', { className: 'conflict', role: 'alert' });
    alert.append(el('strong', {}, 'Время уже занято'), el('p', {}, `${flash.text}. Данные сохранены — выберите другой интервал.`));
    content.querySelector('h2').after(alert);
  }

  let busy = [];
  let busyToken = 0;
  const loadBusy = async () => {
    const d = getDraft();
    const token = ++busyToken;
    busyBox.replaceChildren();
    if (!isCalendarDate(d.date)) return;
    try {
      busy = await api.bookings({ spaceId: room.id, date: d.date }, signal);
    } catch (error) {
      if (error.name !== 'AbortError' && token === busyToken) busyBox.textContent = 'Не удалось загрузить занятые интервалы.';
      return;
    }
    if (token !== busyToken) return; // пришёл ответ на устаревший запрос
    renderBusy();
  };

  const renderBusy = () => {
    const d = getDraft();
    busyBox.replaceChildren();
    const list = busy.map((b) => formatInterval(b.startHour, b.hours));
    busyBox.append(el('p', {}, list.length ? `Занято в этот день: ${list.join(', ')}.` : 'В этот день помещение свободно.'));
    const candidate = { spaceId: room.id, date: d.date, startHour: d.startHour, hours: d.hours };
    const clash = Number.isInteger(d.startHour) && Number.isInteger(d.hours) && busy.some((b) => overlaps(b, candidate));
    if (clash || flash?.conflict) {
      const starts = Number.isInteger(d.hours) ? freeStarts(busy, { spaceId: room.id, date: d.date, hours: d.hours }, tariffs) : [];
      if (clash) busyBox.append(el('p', { className: 'error' }, `Интервал ${formatInterval(d.startHour, d.hours)} пересекается с занятым временем.`));
      if (starts.length) {
        const wrap = el('div', { className: 'suggestions' });
        wrap.append(el('span', {}, 'Свободное начало: '));
        for (const start of starts.slice(0, 6)) {
          const b = el('button', { type: 'button', className: 'secondary chip' }, formatHour(start));
          b.setAttribute('aria-label', `Выбрать начало ${formatHour(start)}`);
          b.addEventListener('click', () => {
            field('startHour').value = start;
            field('startHour').dispatchEvent(new Event('input', { bubbles: true }));
            field('startHour').focus();
          });
          wrap.append(b);
        }
        busyBox.append(wrap);
      }
    }
  };

  const toInt = (value) => (value === '' ? null : Number(value));
  content.addEventListener('input', (event) => {
    const input = event.target;
    if (!input.name) return;
    updateDraft({ [input.name]: input.name === 'date' ? input.value : toInt(input.value) });
    if (input.hasAttribute('aria-invalid')) {
      const errors = validateStep(2, getDraft(), room, meta, tariffs).errors;
      fieldError(input, errors[input.name]);
    }
    if (input.name === 'date') loadBusy();
    else renderBusy();
    summary();
  });
  loadBusy();
}

function renderStep3(content, room, services, summary) {
  content.innerHTML = T.step3;
  const options = $('#service-options', content);
  const available = services.filter((s) => room.services.includes(s.id));
  const draft = getDraft();
  if (!available.length) {
    options.append(el('p', { className: 'muted' }, 'Для этого помещения дополнительные услуги не предусмотрены.'));
    return;
  }
  for (const service of available) {
    const label = el('label', { className: 'check' });
    const box = el('input', { type: 'checkbox', name: 'serviceIds', value: service.id, checked: draft.serviceIds.includes(service.id) });
    label.append(box, ` ${service.name} +${formatMoney(service.price)}`);
    options.append(label);
  }
  options.addEventListener('change', () => {
    const ids = [...options.querySelectorAll('input:checked')].map((i) => i.value);
    updateDraft({ serviceIds: ids });
    summary();
  });
}

function renderStep4(content, room, services, tariffs) {
  content.innerHTML = T.step4;
  const d = getDraft();
  const review = $('#review', content);
  const chosen = services.filter((s) => d.serviceIds.includes(s.id));
  const price = calculatePrice(room, d, services, tariffs);
  const rows = [
    ['Помещение', room.name],
    ['Дата', `${formatDate(d.date)}${isWeekend(d.date) ? ' (выходной, +20%)' : ''}`],
    ['Время', `${formatInterval(d.startHour, d.hours)} • ${d.hours} ${plural(d.hours, 'час', 'часа', 'часов')}`],
    ['Участники', String(d.people)],
    ['Услуги', chosen.length ? chosen.map((s) => `${s.name} • ${formatMoney(s.price)}`).join('; ') : 'без услуг'],
    ['Предварительный итог', price ? formatMoney(price.total) : '—'],
  ];
  const dl = el('dl', { className: 'review' });
  for (const [term, value] of rows) dl.append(el('dt', {}, term), el('dd', {}, value));
  review.append(dl);
}

function renderSummary(room, draft, services, tariffs) {
  const box = $('#summary');
  if (!box) return;
  const price = calculatePrice(room, draft, services, tariffs);
  const lines = [el('p', { className: 'summary-room' }, room.name), el('p', { className: 'muted' }, `${formatMoney(room.hourlyRate)} / час`)];
  if (isCalendarDate(draft.date)) lines.push(el('p', {}, formatDate(draft.date)));
  if (Number.isInteger(draft.startHour) && Number.isInteger(draft.hours) && draft.hours > 0) {
    lines.push(el('p', {}, `${formatInterval(draft.startHour, draft.hours)} • ${draft.people ?? '—'} ${plural(draft.people ?? 0, 'участник', 'участника', 'участников')}`));
  }
  if (price) {
    const dl = el('dl', { className: 'breakdown' });
    for (const [term, value] of [
      [`Аренда${price.weekend ? ' (выходной +20%)' : ''}`, formatMoney(price.rent)],
      ['Услуги', formatMoney(price.extras)],
      ['Скидка', price.discount ? `−${formatMoney(price.discount)}` : formatMoney(0)],
    ]) dl.append(el('dt', {}, term), el('dd', {}, value));
    lines.push(dl);
    if (price.preliminary) lines.push(el('p', { className: 'muted' }, 'Предварительно, по тарифу будних дней: дата ещё не выбрана.'));
  } else {
    lines.push(el('p', { className: 'muted' }, 'Укажите время и продолжительность, чтобы рассчитать стоимость.'));
  }
  lines.push(el('p', { className: 'muted small' }, 'Окончательную сумму рассчитывает сервер при подтверждении.'));
  box.replaceChildren(...lines);
  $('#total').textContent = price ? `Итого: ${formatMoney(price.total)}` : 'Итого: — ₽';
}

// ---------- Подтверждение ----------
export async function confirmationView({ params, signal }) {
  if (!isPositiveInt(params.id)) return notFoundView('Бронирование не найдено.');
  let booking;
  let room;
  let ref;
  try {
    [booking, ref] = await Promise.all([api.booking(params.id, signal), reference(signal)]);
    room = await api.space(booking.spaceId, signal);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    if (error.status === 404) return notFoundView(`Бронирование № ${params.id} не найдено.`);
    return showLoadError(error);
  }
  mount(T.confirmation);
  const box = $('#booking-result');
  const chosen = ref.services.filter((s) => booking.serviceIds.includes(s.id)).map((s) => s.name);
  box.append(
    el('p', { className: 'price' }, `Бронь № ${booking.id} • ${formatMoney(booking.total)}`),
    el('p', {}, `${room.name} · ${formatInterval(booking.startHour, booking.hours)}`),
    el('p', {}, `${formatDate(booking.date)} · ${booking.people} ${plural(booking.people, 'участник', 'участника', 'участников')}`),
    el('p', { className: 'muted' }, chosen.length ? `Услуги: ${chosen.join(', ')}` : 'Без дополнительных услуг'),
  );
  return { title: `Бронь № ${booking.id} оформлена` };
}

// ---------- Мои бронирования ----------
export async function historyView({ signal }) {
  let bookings;
  let spaces;
  try {
    [bookings, spaces] = await Promise.all([api.bookings({}, signal), api.spaces(signal)]);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return showLoadError(error);
  }
  mount(T.history);
  const list = $('#bookings-list');
  const mine = bookings.filter((b) => b.seed === false).sort((a, b) => b.id - a.id);
  if (!mine.length) {
    const empty = el('section', { className: 'panel stack' });
    empty.append(el('p', {}, 'На этом стенде вы ещё не оформляли бронирования.'));
    empty.append(routeLink('/spaces', 'Выбрать помещение', 'button'));
    list.replaceWith(empty);
    return { title: 'Мои бронирования' };
  }
  for (const b of mine) {
    const room = spaces.find((s) => s.id === b.spaceId);
    const item = el('article', { className: 'panel stack booking-item' });
    const title = el('h2', {}, `${room?.name ?? 'Помещение'} • № ${b.id}`);
    item.append(
      title,
      el('p', {}, `${formatDate(b.date)} · ${formatInterval(b.startHour, b.hours)} · ${formatMoney(b.total)}`),
    );
    const link = routeLink(`/confirmation/${b.id}`, 'Подробнее');
    link.setAttribute('aria-label', `Подробнее о брони № ${b.id}`);
    item.append(link);
    list.append(item);
  }
  return { title: 'Мои бронирования' };
}
