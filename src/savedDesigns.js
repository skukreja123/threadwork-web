/*
  Saved designs and ready designs: the shared names, and turning a saved design or a past order back into the
  studio's layers.
*/
/** The gallery's categories (the server accepts the same list). */
export const CATEGORIES = ['Eid', 'Birthday', 'Couples', 'Team', 'Quotes', 'Cute', 'Other'];

/** Where a saved design stands, in the words the customer sees. */
export const DESIGN_STATUS = {
  private: 'Only you',
  pending: 'Waiting for approval',
  published: 'In the gallery',
  rejected: 'Not approved',
};

import { imgSrc, ownPath } from './api';

const newId = () => Math.random().toString(36).slice(2, 10);

/** A saved design's data ({front, back} as JSON) as studio layers, each with a fresh id. */
export function layersFromData(data) {
  let d;
  try {
    d = typeof data === 'string' ? JSON.parse(data) : data;
  } catch {
    d = null;
  }
  const side = (k) =>
    Array.isArray(d?.[k]) ? d[k].map((l) => ({ ...l, src: imgSrc(l.src), id: newId() })) : [];
  return { front: side('front'), back: side('back') };
}

/** A past order's pictures as studio layers, so it can be edited or ordered again. */
export function layersFromOrder(o) {
  const out = { front: [], back: [] };
  for (const d of o.designs || [])
    (out[d.side] || out.front).push({
      id: newId(),
      src: imgSrc(d.image_url),
      x: d.x,
      y: d.y,
      size: d.size,
      mode: d.method,
      zone: d.zone,
    });
  return out;
}

/** The studio's layers as the data a saved design keeps (no ids; pictures go to the server as they are). */
export const dataFromLayers = (designs) =>
  JSON.stringify({
    front: designs.front.map(({ id, ...l }) => ({ ...l, src: ownPath(l.src) })), // eslint-disable-line no-unused-vars
    back: designs.back.map(({ id, ...l }) => ({ ...l, src: ownPath(l.src) })), // eslint-disable-line no-unused-vars
  });
