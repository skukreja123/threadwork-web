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
