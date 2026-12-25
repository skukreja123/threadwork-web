import { designBox } from '@/lib/garment/drawing';
import { CM_PER_UNIT } from '@/lib/garment/shapes';

/*
  Can this picture be embroidered well at this size? A rough check, so a customer hears about a problem while
  designing instead of after the order. The workshop's digitiser still has the final say.

  Rules of thumb for machine embroidery:
  - no photos: thread can't show smooth shading, so the picture should be a few flat colours;
  - colours: up to about 8 is easy, more than 12 is costly and messy (every colour is a thread change);
  - lines at least about 1 mm wide, or the stitches can't form them;
  - letters at least about 5 mm tall, or they fill in and can't be read;
  - a detailed design needs room: under about 2.5 cm only simple shapes work.
*/
const MIN_LINE_MM = 1,
  MIN_LETTER_MM = 5,
  MANY_COLOURS = 12,
  EASY_COLOURS = 8,
  SMALL_CM = 2.5;

const loadImg = (src) =>
  new Promise((ok) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  });

/**
 * How thick each part of a shape is, in pixels: twice the distance from each pixel to the shape's edge (a chamfer
 * distance map), then the largest such value nearby, so every pixel of a line knows the line's full width.
 */
function thickness(m, w, h) {
  const D = new Float32Array(w * h),
    INF = 1e9,
    S = Math.SQRT2;
  for (let i = 0; i < w * h; i++) D[i] = m[i] ? INF : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : D[y * w + x]); // outside counts as edge
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!D[i]) continue;
      D[i] = Math.min(
        D[i],
        at(x - 1, y) + 1,
        at(x, y - 1) + 1,
        at(x - 1, y - 1) + S,
        at(x + 1, y - 1) + S
      );
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!D[i]) continue;
      D[i] = Math.min(
        D[i],
        at(x + 1, y) + 1,
        at(x, y + 1) + 1,
        at(x + 1, y + 1) + S,
        at(x - 1, y + 1) + S
      );
    }
  return D;
}
/** The largest value within r pixels (a square), separably. */
function maxNear(D, w, h, r) {
  const a = new Float32Array(w * h),
    b = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++)
        v = Math.max(v, D[y * w + k]);
      a[y * w + x] = v;
    }
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      let v = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++)
        v = Math.max(v, a[k * w + x]);
      b[y * w + x] = v;
    }
  return b;
}

/**
 * Looks at one picture placed at `size` garment units. `text` is a text picture's words, when it is one.
 * Returns { issues: [{ k, msg, cm? }], colours, photo } where cm, when given, is a size that fixes the issue.
 */
export async function embroideryCheck(src, size, text = null) {
  const img = await loadImg(src);
  if (!img) return { issues: [], colours: 0, photo: false };
  const box = designBox({ width: img.naturalWidth, height: img.naturalHeight }, size),
    wCm = box.w * CM_PER_UNIT,
    hCm = box.h * CM_PER_UNIT,
    longCm = Math.max(wCm, hCm);
  // looked at in its own pixels (at most 900 across): line widths are then measured against 1 mm at this size
  const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)),
    W = Math.max(16, Math.round(img.naturalWidth * scale)),
    H = Math.max(16, Math.round((img.naturalHeight * W) / img.naturalWidth)),
    pxPerMm = W / (wCm * 10);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, W, H);
  let d;
  try {
    d = g.getImageData(0, 0, W, H).data;
  } catch {
    return { issues: [], colours: 0, photo: false }; // a picture from another site can't be read
  }

  // colours: 16 levels a channel, counted over the visible pixels only
  const bins = new Map(),
    binOf = new Int32Array(W * H).fill(-1);
  let total = 0;
  for (let i = 0; i < W * H; i++) {
    if (d[i * 4 + 3] < 128) continue;
    const k = ((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4);
    bins.set(k, (bins.get(k) || 0) + 1);
    binOf[i] = k;
    total++;
  }
  if (!total) return { issues: [], colours: 0, photo: false };
  const ranked = [...bins.entries()].sort((a, b) => b[1] - a[1]),
    top16 = ranked.slice(0, 16).reduce((s, e) => s + e[1], 0) / total,
    main = ranked.filter((e) => e[1] / total >= 0.015),
    colours = main.length,
    photo = top16 < 0.72; // flat artwork sits in a few colours; a photo spreads over thousands of shades

  const issues = [];
  if (photo)
    issues.push({
      k: 'photo',
      msg: 'This looks like a photo. Thread can’t show smooth shading, so it won’t look like the picture. Choose Print, or use a design with flat colours.',
    });
  else if (colours > MANY_COLOURS)
    issues.push({
      k: 'colours',
      msg: `This design has about ${colours} colours. Embroidery works best with ${EASY_COLOURS} or fewer; more makes it costly and less neat.`,
    });

  // thin lines: parts of a colour whose width is under 1 mm at this size
  if (!photo) {
    const minPx = MIN_LINE_MM * pxPerMm,
      r = Math.ceil(minPx / 2) + 1,
      regions = []; // each main colour's line widths, in pixels
    for (const [k, n] of main.slice(0, 8)) {
      if (n / total < 0.03) continue;
      const m = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) m[i] = binOf[i] === k ? 1 : 0;
      const near = maxNear(thickness(m, W, H), W, H, r),
        widths = new Float32Array(n);
      // a pixel's line width is about twice its distance to the edge (a 2 px line: each pixel is 1 from the edge)
      let j = 0;
      for (let i = 0; i < W * H; i++) if (m[i]) widths[j++] = 2 * near[i];
      regions.push(widths);
    }
    // too thin when enlarged f times? A thin colour is mostly thin; a big shape only has a few thin corners.
    const thinAt = (f) => {
      let thin = 0,
        area = 0;
      for (const ws of regions) {
        let lost = 0;
        for (const w of ws) if (w * f < minPx) lost++;
        if (lost / ws.length > 0.35) thin += lost;
        area += ws.length;
      }
      return area > 0 && thin / area > 0.08;
    };
    if (thinAt(1)) {
      // the smallest size, in 5% steps, at which the lines are wide enough (the studio's largest is 54 cm)
      let f = 1;
      while (thinAt(f) && longCm * f < 54) f *= 1.05;
      issues.push({
        k: 'thin',
        msg: 'Some lines are thinner than 1 mm at this size, so the stitches can’t form them. Make it bigger, or choose Print.',
        cm: Math.min(54, Math.ceil(longCm * f)),
      });
    }
  }

  // letters: from the text picture's height and its number of lines (capital letters are about 70% of a line)
  if (text && text.trim()) {
    const lines = text.split('\n').length,
      letterMm = ((hCm * 10) / lines) * 0.7;
    if (letterMm < MIN_LETTER_MM)
      issues.push({
        k: 'text',
        msg: `The letters are about ${letterMm.toFixed(1)} mm tall. Embroidered letters need at least ${MIN_LETTER_MM} mm to read clearly.`,
        cm: Math.min(54, Math.ceil((longCm * MIN_LETTER_MM) / letterMm)),
      });
  } else if (!photo && longCm < SMALL_CM && colours > 3)
    issues.push({
      k: 'small',
      msg: `At ${longCm.toFixed(1)} cm this design is too small for its detail. Make it bigger, or keep small embroidery to simple shapes.`,
      cm: 4,
    });
  return { issues, colours, photo };
}
