/*
  A photo chosen on the homepage ("Try it with a photo"), waiting for the studio to open it in From a photo.
  Kept in memory only: it never leaves the browser, and it is gone after a reload.
*/
let waiting = null;

/** Keeps the photo (a data URL) for the next studio that opens. */
export const handOver = (photo) => (waiting = photo);

/** The waiting photo, once: the studio takes it and it is cleared. */
export function takeHandOver() {
  const p = waiting;
  waiting = null;
  return p;
}

/** True while a photo is waiting (the visitor still has to choose a piece). */
export const handOverWaiting = () => waiting !== null;
