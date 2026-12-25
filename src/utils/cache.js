/*
  A small copy of what the shop showed last time (products, top designs), kept in this browser.
  The homepage shows it at once on a return visit and swaps in fresh data when the server answers,
  so a sleeping server doesn't leave returning visitors waiting. Safe when storage is blocked.
*/
const PREFIX = 'naqsh-cache-v1:';

export function recall(key) {
  try {
    const v = JSON.parse(localStorage.getItem(PREFIX + key));
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export function remember(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // storage full or blocked: the page still works, just without the head start
  }
}
