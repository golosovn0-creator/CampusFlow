import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import htmlPartials from './tools/vite-plugin-html-partials.js';

const root = import.meta.dirname;

export default defineConfig({
  plugins: [htmlPartials({ dir: resolve(root, 'src/partials') })],
  build: {
    rolldownOptions: {
      // Многостраничное приложение: каждый экран — отдельная HTML-точка входа.
      input: {
        catalog: resolve(root, 'index.html'),
        event: resolve(root, 'event.html'),
        register: resolve(root, 'register.html'),
        myEvents: resolve(root, 'my-events.html'),
        profile: resolve(root, 'profile.html'),
      },
    },
  },
});
