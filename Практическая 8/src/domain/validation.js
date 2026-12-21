// Независимая проверка каждого шага и всего черновика. Ошибки привязаны к полям.
import { isCalendarDate } from './pricing.js';

const DEFAULT_TARIFFS = { openHour: 9, closeHour: 20, minHours: 1, maxHours: 8 };

function checkSpace(draft, room) {
  const errors = {};
  if (!room || draft.spaceId !== room.id) errors.spaceId = 'Выберите помещение.';
  return errors;
}

function checkTime(draft, room, meta, tariffs) {
  const t = { ...DEFAULT_TARIFFS, ...tariffs };
  const errors = {};
  if (!draft.date) errors.date = 'Укажите дату.';
  else if (!isCalendarDate(draft.date)) errors.date = 'Такой даты нет в календаре.';
  else if (meta?.today && draft.date < meta.today) errors.date = 'Дата уже прошла — выберите сегодня или позже.';

  const { startHour, hours, people } = draft;
  if (!Number.isInteger(startHour)) errors.startHour = 'Начало — целое число часов.';
  else if (startHour < t.openHour || startHour > t.closeHour - t.minHours) {
    errors.startHour = `Начало с ${t.openHour}:00 до ${t.closeHour - t.minHours}:00.`;
  }
  if (!Number.isInteger(hours)) errors.hours = 'Продолжительность — целое число часов.';
  else if (hours < t.minHours || hours > t.maxHours) errors.hours = `От ${t.minHours} до ${t.maxHours} часов.`;
  else if (Number.isInteger(startHour) && startHour + hours > t.closeHour) {
    errors.hours = `Бронь должна закончиться не позже ${t.closeHour}:00 (сейчас ${startHour + hours}:00).`;
  }
  const capacity = room?.capacity ?? 1;
  if (!Number.isInteger(people) || people < 1) errors.people = 'Минимум 1 участник.';
  else if (people > capacity) errors.people = `Вместимость помещения — ${capacity} чел.`;
  return errors;
}

function checkServices(draft, room) {
  const errors = {};
  const ids = draft.serviceIds ?? [];
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) errors.serviceIds = 'Услуги не должны повторяться.';
  else if (ids.some((id) => !room?.services.includes(id))) errors.serviceIds = 'Есть услуги, недоступные для этого помещения.';
  return errors;
}

/**
 * Проверка одного шага мастера: {valid, errors: {поле: сообщение}}.
 * Шаг 4 — проверка всего черновика.
 */
export function validateStep(step, draft, room, meta, tariffs) {
  let errors = {};
  if (step === 1) errors = checkSpace(draft, room);
  else if (step === 2) errors = checkTime(draft, room, meta, tariffs);
  else if (step === 3) errors = checkServices(draft, room);
  else if (step === 4) {
    errors = { ...checkSpace(draft, room), ...checkTime(draft, room, meta, tariffs), ...checkServices(draft, room) };
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/** Первый неполный шаг до заданного (для guard); null — все предыдущие шаги валидны. */
export function firstInvalidStep(target, draft, room, meta, tariffs) {
  for (let step = 1; step < target; step += 1) {
    if (!validateStep(step, draft, room, meta, tariffs).valid) return step;
  }
  return null;
}

/** На какой шаг вернуть пользователя по тексту ответа 422 сервера. */
export function stepForServerMessage(message = '') {
  const text = message.toLowerCase();
  if (text.includes('помещение')) return 1;
  if (text.includes('услуг')) return 3;
  return 2; // дата, время, вместимость
}
