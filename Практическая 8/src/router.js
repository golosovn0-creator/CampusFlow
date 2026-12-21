// Собственный маршрутизатор на History API: сопоставление статических и динамических путей,
// pushState/replaceState, popstate, перехват внутренних ссылок data-route.

let routes = [];
let notFound = null;
let onError = null;
let controller = null; // AbortController текущего экрана: устаревшие запросы отменяются

/** Шаблон '/spaces/:id' → регулярное выражение и имена параметров. */
export function compile(pattern) {
  const keys = [];
  const source = pattern
    .split('/')
    .map((part) => {
      if (part.startsWith(':')) {
        keys.push(part.slice(1));
        return '([^/]+)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { regex: new RegExp(`^${source}/?$`), keys };
}

/** Чистая функция: путь → {route, params} или null. */
export function matchRoute(path, table = routes) {
  for (const route of table) {
    const { regex, keys } = route.compiled ?? compile(route.path);
    const match = path.match(regex);
    if (match) {
      const params = Object.fromEntries(keys.map((key, i) => [key, decodeURIComponent(match[i + 1])]));
      return { route, params };
    }
  }
  return null;
}

async function render({ focus = true } = {}) {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  const path = location.pathname;
  const found = matchRoute(path);
  const view = found ? found.route.view : notFound;
  try {
    const result = await view({ params: found?.params ?? {}, query: new URLSearchParams(location.search), signal, path });
    if (signal.aborted) return;
    if (result?.redirect) {
      navigate(result.redirect, { replace: true, state: result.state });
      return;
    }
    document.title = result?.title ? `${result.title} | SpaceBook` : 'SpaceBook';
    updateNav(path);
    if (focus) moveFocus();
  } catch (error) {
    if (error.name === 'AbortError' || signal.aborted) return;
    onError?.(error);
  }
}

/** После перехода фокус на заголовок экрана — скринридер объявит новый экран. */
function moveFocus() {
  const heading = document.querySelector('#app h1');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  } else {
    document.querySelector('#app')?.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}

function updateNav(path) {
  for (const link of document.querySelectorAll('.site-header a[data-route]')) {
    const href = link.getAttribute('href');
    const active = href !== '/' && (path === href || path.startsWith(`${href}/`));
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

/** Переход внутри приложения без перезагрузки. replace — для redirect guard. */
export function navigate(url, { replace = false, state = null } = {}) {
  const target = new URL(url, location.origin);
  const same = target.pathname + target.search === location.pathname + location.search;
  if (replace || same) history.replaceState(state, '', target.pathname + target.search);
  else history.pushState(state, '', target.pathname + target.search);
  render();
}

export function currentState() {
  return history.state;
}

/** Перехват только обычных кликов по внутренним ссылкам с data-route. */
function onClick(event) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[data-route]');
  if (!link || link.target || link.hasAttribute('download')) return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin) return;
  event.preventDefault();
  navigate(url.pathname + url.search);
}

export function startRouter(config) {
  routes = config.routes.map((r) => ({ ...r, compiled: compile(r.path) }));
  notFound = config.notFound;
  onError = config.onError;
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', () => render());
  render({ focus: false });
}

/** Перерисовать текущий экран (например, после восстановления сети). */
export function refresh() {
  render();
}
