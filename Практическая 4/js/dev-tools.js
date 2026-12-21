/* Инструменты проверки вёрстки (на обычную страницу не влияют).
   ?overlay[=0.5]   — макет нужной ширины поверх страницы, клавиша O скрывает его
   ?stress=title|desc|url|button|all — длинный контент в карточках
   ?cards=1         — оставить одну карточку (сравнение auto-fit и auto-fill)
   ?grid=fill       — переключить сетку карточек на auto-fill
   ?feature=450     — поместить блок feature в контейнер заданной ширины, px */
(() => {
  const params = new URLSearchParams(location.search);
  if (![...params.keys()].length) return;

  const LONG_TITLE_1 =
    'Help Desk: единая служба поддержки студентов и преподавателей с приоритетами, SLA и отчётами';
  const LONG_TITLE_2 =
    'EcoMonitor — мониторинг городской среды: качество воздуха, уровень шума и открытые данные районов';
  const URL_TITLE =
    'https://github.com/study_projects/cityroutes_openstreetmap_route_planner_for_students/tree/main/docs';
  const LONG_DESC =
    'Сервис обработки заявок для учебного центра: студенты создают обращения через форму, ' +
    'система автоматически определяет категорию и приоритет, назначает ответственного и ' +
    'отслеживает сроки реакции. Преподаватели видят очередь заявок своей кафедры, могут ' +
    'добавлять комментарии, прикладывать файлы и переводить заявку между статусами. ' +
    'Администратор получает еженедельный отчёт по нагрузке и просроченным обращениям, ' +
    'а также настраивает шаблоны ответов и правила маршрутизации. ' +
    'Интерфейс адаптирован для телефона, планшета и большого монитора.';
  const LONG_BUTTON = 'Подробнее о проекте, составе задач и критериях оценки';

  const cards = [...document.querySelectorAll('.project-card')];
  const stress = (params.get('stress') || '').split(',');
  const on = (name) => stress.includes(name) || stress.includes('all');

  if (on('title')) {
    cards[0].querySelector('h3').textContent = LONG_TITLE_1;
    cards[2].querySelector('h3').textContent = LONG_TITLE_2;
  }
  if (on('desc')) cards[0].querySelector('.project-description').textContent = LONG_DESC;
  if (on('url')) cards[7].querySelector('h3').textContent = URL_TITLE;
  if (on('button')) {
    cards[1].querySelector('.card-link').firstChild.textContent = LONG_BUTTON + ' ';
    document.querySelector('.reset').textContent = 'Сбросить все выбранные фильтры каталога';
    document.querySelector('.feature-actions .primary').firstChild.textContent =
      'Вернуться к полному каталогу учебных проектов ';
  }

  const count = Number(params.get('cards'));
  if (count > 0) cards.slice(count).forEach((card) => card.closest('li').remove());

  if (params.get('grid') === 'fill') {
    document.querySelector('.cards-grid').style.gridTemplateColumns =
      'repeat(auto-fill, minmax(min(100%, var(--card-min)), 1fr))';
  }

  const featureWidth = Number(params.get('feature'));
  if (featureWidth > 0) {
    const feature = document.querySelector('.feature');
    feature.style.width = `${featureWidth}px`;
    feature.style.outline = '2px dashed #e11d48';
    feature.style.outlineOffset = '4px';
  }

  if (params.has('overlay')) {
    const widths = [320, 375, 768, 1024, 1440, 1920];
    const vw = document.documentElement.clientWidth;
    const target = widths.reduce((a, b) => (Math.abs(b - vw) < Math.abs(a - vw) ? b : a));
    const img = document.createElement('img');
    img.src = `design/maket-${target}.png`;
    img.alt = '';
    img.style.cssText =
      'position:absolute;top:0;left:0;z-index:100;pointer-events:none;max-width:none;' +
      `opacity:${Number(params.get('overlay')) || 0.5}`;
    document.body.style.position = 'relative';
    document.body.append(img);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'o' || event.key === 'O' || event.key === 'щ' || event.key === 'Щ') {
        img.hidden = !img.hidden;
      }
    });
  }
})();
