import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Мини-плагин Vite: подставляет общие фрагменты разметки (header, footer)
 * в HTML-страницы, чтобы не копировать их вручную в каждый файл.
 *
 * Синтаксис в HTML:   <!-- @partial site-header active=catalog -->
 *  - site-header — имя файла в src/partials/ (без .html);
 *  - active=catalog — ссылке с data-nav="catalog" добавится aria-current="page".
 */
export default function htmlPartials({ dir }) {
  const PARTIAL_RE = /<!--\s*@partial\s+([\w-]+)(?:\s+active=([\w-]+))?\s*-->/g;

  const render = (name, active) => {
    let html = readFileSync(resolve(dir, `${name}.html`), 'utf-8');
    if (active) {
      html = html.replace(`data-nav="${active}"`, `data-nav="${active}" aria-current="page"`);
    }
    return html.trim();
  };

  return {
    name: 'campusflow:html-partials',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace(PARTIAL_RE, (_match, name, active) => render(name, active)),
    },
    configureServer(server) {
      // Перезагружаем страницу при правке partial-файла.
      server.watcher.add(dir);
      server.watcher.on('change', (file) => {
        if (file.startsWith(dir)) server.ws.send({ type: 'full-reload' });
      });
    },
  };
}
