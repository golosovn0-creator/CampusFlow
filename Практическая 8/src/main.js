import { startRouter } from './router.js';
import { loadDraft } from './state/draft.js';
import {
  homeView,
  catalogView,
  detailView,
  bookingView,
  confirmationView,
  historyView,
  notFoundView,
  renderError,
} from './views/screens.js';

// Черновик восстанавливается один раз при запуске; повреждённые данные не роняют приложение.
loadDraft();

startRouter({
  routes: [
    { path: '/', view: homeView },
    { path: '/spaces', view: catalogView },
    { path: '/spaces/:id', view: detailView },
    { path: '/booking/:id/:step', view: bookingView },
    { path: '/confirmation/:id', view: confirmationView },
    { path: '/my-bookings', view: historyView },
  ],
  notFound: () => notFoundView(),
  onError: renderError,
});
