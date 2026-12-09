/** Чтение параметра адресной строки: getParam('state') для ?state=empty */
export function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}
