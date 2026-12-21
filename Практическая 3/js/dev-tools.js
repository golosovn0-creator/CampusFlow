/*
 * Инструменты проверки вёрстки (не нужны пользователю, только для контроля):
 *   ?overlay        — полупрозрачный макет поверх страницы (клавиша O — вкл/выкл)
 *   ?stress=title   — заголовок карточки 120+ символов
 *   ?stress=name    — длинное название организации / места
 *   ?stress=url     — длинная непрерывная строка (URL) в заголовке и поиске
 *   ?stress=empty   — пустые значения
 *   ?stress=numbers — большие числа и длинная категория
 *   ?stress=all     — всё сразу
 */
const params = new URLSearchParams(window.location.search);
const stress = params.get('stress');

const STRESS = {
  title: () => {
    setText(
      '[data-stress="card-title"]',
      'Практикум по семантической вёрстке, доступности и точному переносу макета из Figma в HTML и CSS для студентов старших курсов',
    );
  },
  name: () => {
    setText(
      '[data-stress="card-place"]',
      'Конференц-зал Института информационных технологий, математики и механики им. Н. И. Лобачевского',
    );
    document.querySelector('.avatar .visually-hidden').textContent =
      'Профиль: Константинопольская-Вознесенская Александра-Мария Владиславовна';
  },
  url: () => {
    setText(
      '[data-stress="card-title"]',
      'https://campusflow.example.edu/events/2026/semantic-html-workshop?utm_source=newsletter&utm_campaign=autumn',
    );
    document.querySelector('[data-stress="query"]').value =
      'https://campusflow.example.edu/search?query=semantic-html-without-extra-divs-and-landmarks';
  },
  empty: () => {
    setText('[data-stress="card-place"]', '');
    setText('[data-stress="card-seats"]', '');
    setText('[data-stress="card-title"]', '');
  },
  numbers: () => {
    setText('[data-stress="card-seats"]', '12 500 мест');
    document.querySelector('.filter-row__count').textContent = '1 248 592 события';
    document.querySelector('.event-card__tag').textContent = 'Информационная безопасность';
  },
};

function setText(selector, text) {
  const el = document.querySelector(selector);
  if (el) el.textContent = text;
}

if (stress) {
  (stress === 'all' ? Object.keys(STRESS) : stress.split(','))
    .filter((key) => key !== 'empty' || stress !== 'all')
    .forEach((key) => STRESS[key]?.());
}

if (params.has('overlay')) {
  const img = document.createElement('img');
  img.src = 'design/catalog-1440.svg';
  img.alt = '';
  img.width = 1440;
  img.height = 1024;
  Object.assign(img.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    maxWidth: 'none',
    opacity: params.get('overlay') || '0.5',
    pointerEvents: 'none',
    zIndex: '100',
  });
  document.body.append(img);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'o' || event.key === 'щ') img.hidden = !img.hidden;
  });
}
