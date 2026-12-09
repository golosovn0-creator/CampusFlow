import { EVENTS } from '../data/events.js';
import { readJSON, writeJSON } from './storage.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Имитация запроса к серверу. Задержка нужна, чтобы увидеть loading-состояния.
 * Сигнатуры функций сохранятся, когда появится настоящий backend.
 */
export async function fetchEvents() {
  await delay(400);
  return structuredClone(EVENTS);
}

/**
 * @param {{ eventId: string, name: string, email: string }} payload
 * @param {{ shouldFail?: boolean }} [options] — для демонстрации ошибки сервера
 */
export async function submitRegistration(payload, { shouldFail = false } = {}) {
  await delay(1200);
  if (shouldFail) throw new Error('Сервер временно недоступен');

  const registrations = new Set(readJSON('registrations', []));
  registrations.add(payload.eventId);
  writeJSON('registrations', [...registrations]);
  return { ok: true };
}

export function isRegistered(eventId) {
  return readJSON('registrations', []).includes(eventId);
}
