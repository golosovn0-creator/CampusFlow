// Справочные данные (тарифы, услуги, дата сервера) — загружаются один раз и кешируются.
import { api } from './api.js';

let cache = null;

export async function reference(signal) {
  if (!cache) {
    cache = Promise.all([api.services(signal), api.tariffs(signal), api.meta(signal)])
      .then(([services, tariffs, meta]) => ({ services, tariffs, meta }))
      .catch((error) => {
        cache = null; // при ошибке следующий экран попробует снова
        throw error;
      });
  }
  return cache;
}
