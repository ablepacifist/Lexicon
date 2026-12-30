const STORAGE_KEY = 'lexicon-browser-id';
const newId = () => `web-${Math.random().toString(36).slice(2)}`;
const idWithoutStorage = newId();

// The first match counts: Edge also says Chrome, and Chrome also says Safari
const BROWSERS = [['Edg', 'Edge'], ['OPR', 'Opera'], ['SamsungBrowser', 'Samsung Internet'], ['Firefox', 'Firefox'],
  ['FxiOS', 'Firefox'], ['CriOS', 'Chrome'], ['Chrome', 'Chrome'], ['Safari', 'Safari']];
const SYSTEMS = [['Windows', 'Windows'], ['Android', 'Android'], ['iPhone', 'iPhone'], ['iPad', 'iPad'],
  ['Mac OS', 'Mac'], ['CrOS', 'Chromebook'], ['Linux', 'Linux']];

/** This browser among the devices the lights can sync to. It keeps its id, so every tab and visit is the same device. */
export function thisBrowserId() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) || newId();
    localStorage.setItem(STORAGE_KEY, saved);
    return saved;
  } catch {
    return idWithoutStorage;
  }
}

/** Such as "Chrome on Windows". */
export function thisBrowserName(userAgent = navigator.userAgent) {
  const find = (choices, otherwise) => (choices.find(([sign]) => userAgent.includes(sign)) || [null, otherwise])[1];
  return `${find(BROWSERS, 'Browser')} on ${find(SYSTEMS, 'another device')}`;
}
