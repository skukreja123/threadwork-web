/*
  The studio's pictures (layers): how many fit on a side, their ids, their starting size per spot.
*/
export const MAX_LAYERS = 6; // pictures per side
let seq = 0;
export const newId = () => Date.now().toString(36) + (seq++).toString(36);
export const EMPTY = { front: [], back: [] };
/** Drafts saved before layers (one design per side) come back as one layer each. */
export const asLayers = (ds) => {
  const o = {};
  for (const k of ['front', 'back']) {
    const v = ds && ds[k];
    o[k] = !v ? [] : Array.isArray(v) ? v : [{ id: newId(), ...v }];
  }
  return o;
};

/** The smallest a picture can be, about 4 cm: small enough for a collar tip or a tiny logo. */
export const MIN_SIZE = 16;
export const sizeFor = (k) =>
  /^(Left|Right) collar$/.test(k)
    ? 20 // about 5 cm: a collar tip is small
    : k.includes('sleeve')
      ? 44
      : k.includes('collar')
        ? 40
        : /shoulder|chest/i.test(k) && k !== 'Center chest'
          ? 56
          : 90;

/**
 * Where new text goes when the side already has a main picture (the one in the middle, largest first): right under
 * it, like "Eid Mubarak" under a moon, or above it when the garment is too short below (a crop tank). Null when
 * there's no main picture or the text fits neither way; then it takes the next free spot as pictures do.
 * @param {{x:number,y:number,w:number,h:number}[]} pics the side's pictures: centres and sizes, in garment units
 * @param {number} ar the text's width over its height
 * @param {number} top the highest a design may start (below the neckline)
 * @param {number} hem the lowest a design may end
 */
export function textSpot(pics, ar, top, hem) {
  const main = pics
    .filter((p) => Math.abs(p.x - 200) < 35 && p.w * p.h > 900)
    .sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (!main) return null;
  const size = Math.round(Math.min(90, Math.max(50, main.w))),
    th = ar > 1 ? size / ar : size,
    gap = 6,
    below = main.y + main.h / 2 + gap + th / 2,
    above = main.y - main.h / 2 - gap - th / 2;
  if (below + th / 2 <= hem)
    return { x: main.x, y: Math.round(below), size, zone: 'Under the picture' };
  if (above - th / 2 >= top)
    return { x: main.x, y: Math.round(above), size, zone: 'Above the picture' };
  return null;
}
