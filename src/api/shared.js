import { useCallback, useEffect, useSyncExternalStore } from 'react';

/*
  Data several pages need (the products, the gallery, popular picks, the admin's lists), fetched once and shared.
  Moving between pages shows what is already here, with no request while it is fresh; once it is older than its
  `fresh` time the next page to use it shows it at once and quietly asks the server again. Two pages asking at the
  same moment share one request. After a change, reload() or drop() brings the next read straight from the server.
*/
const store = new Map(); // key -> { data, error, at, wait }
const subs = new Map(); // key -> Set of listeners

const entry = (k) => store.get(k) || { data: undefined, error: '', at: 0, wait: null };
const tell = (k) => subs.get(k)?.forEach((f) => f());

/** Asks the server (once at a time per key) and keeps the answer. */
export function fetchShared(key, fn, force = false, fresh = 60_000) {
  const e = entry(key);
  if (e.wait) return e.wait;
  if (!force && e.data !== undefined && Date.now() - e.at < fresh) return Promise.resolve(e.data);
  const wait = fn()
    .then((data) => {
      store.set(key, { data, error: '', at: Date.now(), wait: null });
      tell(key);
      return data;
    })
    .catch((x) => {
      store.set(key, { ...entry(key), error: x.message || String(x), wait: null });
      tell(key);
      throw x;
    });
  store.set(key, { ...e, wait });
  return wait;
}

/** Puts a value in (a page's own answer, or last visit's copy), telling every page that shows it. */
export function setShared(key, data) {
  store.set(key, { ...entry(key), data, error: '', at: Date.now() });
  tell(key);
}

/** Forgets keys starting with prefix, so the next read asks the server (after a change made elsewhere). */
export function dropShared(prefix) {
  for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.set(k, { ...entry(k), at: 0 });
}

/**
 * [data, error, reload] for a key: the kept data at once, fetched when missing or older than `fresh` ms.
 * `initial` fills the very first render (last visit's copy from this browser), without stopping the fetch.
 */
export function useShared(key, fn, { fresh = 60_000, initial } = {}) {
  const subscribe = useCallback(
    (f) => {
      if (!subs.has(key)) subs.set(key, new Set());
      subs.get(key).add(f);
      return () => subs.get(key).delete(f);
    },
    [key]
  );
  const e = useSyncExternalStore(subscribe, () => store.get(key));
  useEffect(() => {
    if (initial !== undefined && entry(key).data === undefined && initial !== null)
      store.set(key, { ...entry(key), data: initial, at: 0 }); // shown, but old: still fetched
    fetchShared(key, fn, false, fresh).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const reload = useCallback(() => fetchShared(key, fn, true, fresh).catch(() => {}), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = e ? e.data : initial;
  return [data === undefined ? (initial ?? null) : data, e ? e.error : '', reload];
}
