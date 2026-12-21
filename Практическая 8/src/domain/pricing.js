// Чистые функции расчёта стоимости. Нет DOM, хранилища и сети — только аргументы и результат.

/** Календарная дата YYYY-MM-DD; проверяет, что такой день существует (не 2026-02-30). */
export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00`);
  if (Number.isNaN(+d)) return false;
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return key === value;
}

/** Выходной ли день. Локальный полдень, а не new Date('YYYY-MM-DD') (то было бы UTC). */
export function isWeekend(date) {
  if (!isCalendarDate(date)) return false;
  return [0, 6].includes(new Date(`${date}T12:00:00`).getDay());
}

/**
 * Разбивка цены. R = T × H × K; D = R × d при H ≥ discountFromHours; U — разовые услуги;
 * итог = round(R − D + U). Округление только в конце.
 * Возвращает null, если данных недостаточно (нет помещения, даты или часов) —
 * интерфейс тогда показывает прочерк, а не устаревшую цену.
 */
export function calculatePrice(room, draft, services, tariffs) {
  if (!room || !draft || !tariffs) return null;
  const hours = draft.hours;
  if (!Number.isInteger(hours) || hours < 1 || hours > (tariffs.maxHours ?? Infinity)) return null;
  const hasDate = isCalendarDate(draft.date);
  const weekend = hasDate && isWeekend(draft.date);
  const factor = weekend ? tariffs.weekendFactor : 1;
  const rent = room.hourlyRate * hours * factor;
  const discount = hours >= tariffs.discountFromHours ? rent * tariffs.discountRate : 0;
  const chosen = (services ?? []).filter((s) => (draft.serviceIds ?? []).includes(s.id));
  const extras = chosen.reduce((sum, s) => sum + s.price, 0);
  return {
    rent: Math.round(rent),
    discount: Math.round(discount),
    extras,
    total: Math.round(rent - discount + extras),
    weekend,
    preliminary: !hasDate, // без даты неизвестно, будни это или выходной
  };
}

/** Полуоткрытые интервалы [start, end): конец одного равен началу другого — не пересечение. */
export function overlaps(a, b) {
  return (
    a.spaceId === b.spaceId &&
    a.date === b.date &&
    a.startHour < b.startHour + b.hours &&
    b.startHour < a.startHour + a.hours
  );
}

/** Свободные начала для заданной длительности (подсказка после 409). */
export function freeStarts(busy, { spaceId, date, hours }, tariffs) {
  const result = [];
  for (let start = tariffs.openHour; start + hours <= tariffs.closeHour; start += 1) {
    const candidate = { spaceId, date, startHour: start, hours };
    if (!busy.some((b) => overlaps(b, candidate))) result.push(start);
  }
  return result;
}

export const formatMoney = (value) => `${new Intl.NumberFormat('ru-RU').format(value)} ₽`;
export const formatHour = (hour) => `${String(hour).padStart(2, '0')}:00`;
export const formatInterval = (start, hours) => `${formatHour(start)}–${formatHour(start + hours)}`;
