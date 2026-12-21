// Supplied HTTP adapter. Use e.status to distinguish 409 / 422 / 404.
// Доработано: поддержка AbortSignal и явная ошибка сети (status 0, network = true),
// чтобы интерфейс отличал «сервер ответил ошибкой» от «ответа нет».
async function request(path, options = {}) {
  let res;
  try {
    res = await fetch('/api' + path, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  } catch (cause) {
    if (cause.name === 'AbortError') throw cause;
    const e = new Error('Нет соединения с сервером');
    e.status = 0;
    e.network = true;
    throw e;
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = { message: 'Сервер вернул некорректный ответ' };
  }
  if (!res.ok) {
    const e = new Error(data?.message || 'Ошибка сервера');
    e.status = res.status;
    throw e;
  }
  return data;
}

const get = (path, signal) => request(path, { signal });

export const api = {
  spaces: (signal) => get('/spaces', signal),
  space: (id, signal) => get('/spaces/' + id, signal),
  services: (signal) => get('/services', signal),
  tariffs: (signal) => get('/tariffs', signal),
  meta: (signal) => get('/meta', signal),
  bookings: (query = {}, signal) => get('/bookings?' + new URLSearchParams(query), signal),
  booking: (id, signal) => get('/bookings/' + id, signal),
  // Клиент не передаёт стоимость: сервер — авторитетный источник итоговой суммы.
  createBooking: (draft) =>
    request('/bookings', {
      method: 'POST',
      body: JSON.stringify({
        spaceId: draft.spaceId,
        date: draft.date,
        startHour: draft.startHour,
        hours: draft.hours,
        people: draft.people,
        serviceIds: draft.serviceIds,
      }),
    }),
};
