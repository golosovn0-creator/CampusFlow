// Черновик бронирования: один объект в памяти + резервная копия в localStorage.
// Храним только параметры (не стоимость): цену всегда считаем заново.
export const DRAFT_KEY = 'spacebook:draft:v1';
export const DRAFT_VERSION = 1;
export const emptyDraft = () => ({ spaceId: null, date: '', startHour: 9, hours: 1, people: 1, serviceIds: [] });

let current = emptyDraft();
let storageWarning = '';

const isInt = (v) => Number.isInteger(v);

/** Структурная проверка восстановленных данных: неверные поля заменяются значениями по умолчанию. */
export function sanitizeDraft(raw) {
  const base = emptyDraft();
  if (!raw || typeof raw !== 'object') return base;
  return {
    spaceId: isInt(raw.spaceId) && raw.spaceId > 0 ? raw.spaceId : null,
    date: typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : '',
    startHour: isInt(raw.startHour) ? raw.startHour : base.startHour,
    hours: isInt(raw.hours) ? raw.hours : base.hours,
    people: isInt(raw.people) ? raw.people : base.people,
    serviceIds: Array.isArray(raw.serviceIds) ? [...new Set(raw.serviceIds.filter((s) => typeof s === 'string'))] : [],
  };
}

/** Читает черновик. Повреждённый JSON, чужая версия или запрет хранилища не роняют приложение. */
export function loadDraft() {
  storageWarning = '';
  let raw = null;
  try {
    raw = localStorage.getItem(DRAFT_KEY);
  } catch {
    storageWarning = 'Браузер запретил сохранение: черновик будет жить только до перезагрузки.';
    current = emptyDraft();
    return current;
  }
  if (raw === null) {
    current = emptyDraft();
    return current;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.version !== DRAFT_VERSION) throw new Error('version');
    current = sanitizeDraft(parsed.data);
  } catch {
    storageWarning = 'Сохранённый черновик повреждён или устарел — начните оформление заново.';
    current = emptyDraft();
    removeKey();
  }
  return current;
}

function removeKey() {
  try {
    localStorage.removeItem(DRAFT_KEY); // только свой ключ, не localStorage.clear()
  } catch {
    /* хранилище недоступно */
  }
}

export function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: DRAFT_VERSION, savedAt: new Date().toISOString(), data: current }));
    return true;
  } catch {
    storageWarning = 'Не удалось сохранить черновик в браузере — данные живут до перезагрузки.';
    return false;
  }
}

export function getDraft() {
  return current;
}

/** Частичное обновление + сохранение. */
export function updateDraft(patch) {
  current = { ...current, ...patch };
  saveDraft();
  return current;
}

export function resetDraft() {
  current = emptyDraft();
  removeKey();
  return current;
}

export function hasDraftData() {
  try {
    return localStorage.getItem(DRAFT_KEY) !== null;
  } catch {
    return current.spaceId !== null;
  }
}

/** Последнее предупреждение о хранении (одноразовое). */
export function takeStorageWarning() {
  const text = storageWarning;
  storageWarning = '';
  return text;
}
