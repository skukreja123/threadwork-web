import { imgSrc } from '@/api/client';

/*
  Popular picks: ready-made pictures the admin manages (Admin → Picks), shown in the studio by topic.
  Each pick has a picture and, optionally, a second one for dark fabric (for example with white outlines).
*/

/** The studio's tabs, in order. The server allows the same list. */
export const TOPICS = ['Urdu', 'Desi', 'Smileys', 'Cute', 'Flowers', 'Sporty', 'Outdoors', 'Words', 'Other'];

/** True for a dark fabric colour (#rrggbb), where dark outlines would disappear. */
export function isDark(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return false;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4;
}

/** The picture to show for a pick on this fabric. */
export const pickUrl = (p, dark) => (dark && p.dark_image_url) || p.image_url;

/** A pick's picture as a sharp 1024 px PNG, the same kind of picture as an upload. */
export function pickPng(url) {
  return new Promise((ok, fail) => {
    const im = new Image();
    im.crossOrigin = 'anonymous'; // the pictures are on the API server
    im.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 1024;
      const s = Math.min(1024 / im.naturalWidth || 1, 1024 / im.naturalHeight || 1),
        w = (im.naturalWidth || 1024) * s,
        h = (im.naturalHeight || 1024) * s;
      c.getContext('2d').drawImage(im, (1024 - w) / 2, (1024 - h) / 2, w, h);
      ok(c.toDataURL('image/png'));
    };
    im.onerror = () => fail(new Error('That picture could not be loaded. Try another.'));
    im.src = imgSrc(url);
  });
}
