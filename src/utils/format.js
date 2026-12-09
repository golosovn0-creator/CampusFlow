const pluralRules = new Intl.PluralRules('ru-RU');

/**
 * Склонение по числу: plural(5, ['место', 'места', 'мест']) → «5 мест».
 * @param {number} count
 * @param {[string, string, string]} forms — для 1, 2–4 и 5+ соответственно
 */
export function plural(count, [one, few, many]) {
  const forms = { one, few, many, other: few };
  return `${count} ${forms[pluralRules.select(count)]}`;
}

// Intl даёт «сент.», а в макете трёхбуквенные сокращения — задаём явно.
const SHORT_MONTHS = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

/** «18 сен · 16:00» */
export function formatShortDateTime(iso) {
  const date = new Date(iso);
  return `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]} · ${time.format(date)}`;
}

export function formatSeats(seatsLeft) {
  return seatsLeft > 0 ? plural(seatsLeft, ['место', 'места', 'мест']) : 'Мест нет';
}
