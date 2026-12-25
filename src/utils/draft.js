/*
  Keeps the design someone is working on, per product, so a refresh or a closed tab doesn't lose it.
  Pictures are stored as data URLs and can be several megabytes, more than localStorage holds, so this uses
  IndexedDB. Every call is safe to make: if the browser blocks storage (private mode, full disk), drafts are
  simply not kept.
*/
const DB = 'threadwork',
  STORE = 'drafts';
let opening = null;

function open() {
  if (!opening)
    opening = new Promise((ok, no) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      } catch (e) {
        no(e);
      }
    });
  return opening;
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(STORE, mode),
      r = fn(t.objectStore(STORE));
    t.oncomplete = () => ok(r && r.result);
    t.onerror = () => no(t.error);
    t.onabort = () => no(t.error);
  });
}

export const loadDraft = (key) => run('readonly', (s) => s.get(key)).catch(() => null);
export const saveDraft = (key, value) =>
  run('readwrite', (s) => s.put({ ...value, savedAt: Date.now() }, key)).catch(() => {});
export const clearDraft = (key) => run('readwrite', (s) => s.delete(key)).catch(() => {});
