import { useEffect, useRef, useState } from 'react';
import { subjectMask, warmUp } from '@/lib/design/cutout';

/*
  Takes a design off a photo so it can be used as a picture in the studio, in one of three ways:
  - design on clothing: the garment's fabric is removed (below);
  - main subject: a small AI model in the browser keeps the animal, person or object and drops the rest (cutout.js);
  - one shape: the customer taps a shape (one leaf of a printed pattern, say) and the area of that colour joined
    to the tap is kept, with any holes inside it filled (shapeCut, below);
  - whole area: the box is kept as it is.
  The area is a box, or an outline the customer draws around what they want ("Draw around it").
  A brush then erases leftovers or brings back parts that went missing.

  Design on clothing, in detail:
  The fabric is the colour that fills most of the middle of the photo. Anything else that the fabric surrounds is
  the design: the biggest such patch near the centre is boxed for the user, who can move or redraw the box. Inside
  the box, each pixel is compared with the fabric right around it (so folds and shadows count as fabric), turned
  transparent where it matches, and its colour is unmixed from the fabric where the edge is soft.
*/

const loadImg = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('This photo could not be opened. Try a JPG or PNG.'));
    i.src = src;
  });

function pixels(img, max) {
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)),
    w = Math.max(1, Math.round(img.naturalWidth * s)),
    h = Math.max(1, Math.round(img.naturalHeight * s)),
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  return { w, h, s, data: g.getImageData(0, 0, w, h).data };
}

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const ref = (r, g, b) => {
  const L = Math.max(1, lum(r, g, b));
  return { r, g, b, L };
};

/** How far a pixel is from a fabric colour. Hue counts fully; brightness only beyond what folds and light do. */
function dist(r, g, b, F) {
  const L = lum(r, g, b),
    k = L / F.L,
    dc = Math.hypot(r - L - (F.r - F.L) * k, g - L - (F.g - F.L) * k, b - L - (F.b - F.L) * k),
    lo = F.L * 0.55 - 10,
    hi = F.L * 1.15 + 18,
    dl = L < lo ? lo - L : L > hi ? L - hi : 0;
  return Math.hypot(dc, dl * 1.2);
}

/** The fabric colour: the most common colour in the middle of the photo. */
function fabricOf({ w, h, data }) {
  const bins = new Map();
  for (let y = Math.floor(h * 0.3); y < h * 0.85; y += 2)
    for (let x = Math.floor(w * 0.2); x < w * 0.8; x += 2) {
      const i = (y * w + x) * 4,
        key = (data[i] >> 5) * 64 + (data[i + 1] >> 5) * 8 + (data[i + 2] >> 5);
      const e = bins.get(key) || [0, 0, 0, 0];
      e[0]++;
      e[1] += data[i];
      e[2] += data[i + 1];
      e[3] += data[i + 2];
      bins.set(key, e);
    }
  let best = null,
    total = 0;
  for (const e of bins.values()) {
    total += e[0];
    if (!best || e[0] > best[0]) best = e;
  }
  // share: how much of the middle is that one colour; a worn garment fills a lot of it, a scene doesn't
  return {
    ...ref(best[1] / best[0], best[2] / best[0], best[3] / best[0]),
    share: best[0] / total,
  };
}

const FABRIC = 26; // closer than this to the fabric colour counts as fabric

/**
 * Skin tones (a common YCbCr range). The face and neck above a collar can look like a design the fabric
 * surrounds, so they are left out when suggesting the box; the box itself still keeps whatever is inside it.
 */
const skin = (r, g, b) => {
  const y = 0.299 * r + 0.587 * g + 0.114 * b,
    cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b,
    cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
  return y > 50 && cr > 136 && cr < 175 && cb > 80 && cb < 130 && r > g && r > b;
};

/** Suggests a box around the design, in the analysed image's pixels. */
function findDesign(px, F) {
  const { w, h, data } = px,
    n = w * h,
    fab = new Uint8Array(n);
  for (let k = 0; k < n; k++)
    fab[k] = dist(data[k * 4], data[k * 4 + 1], data[k * 4 + 2], F) < FABRIC ? 1 : 0;
  // everything that is not fabric and reaches the photo's edge is background, skin or hair
  const out = new Uint8Array(n),
    st = [];
  const seed = (k) => {
    if (!fab[k] && !out[k]) {
      out[k] = 1;
      st.push(k);
    }
  };
  for (let x = 0; x < w; x++) (seed(x), seed((h - 1) * w + x));
  for (let y = 0; y < h; y++) (seed(y * w), seed(y * w + w - 1));
  while (st.length) {
    const k = st.pop(),
      x = k % w;
    if (x > 0) seed(k - 1);
    if (x < w - 1) seed(k + 1);
    if (k >= w) seed(k - w);
    if (k < n - w) seed(k + w);
  }
  // what the fabric surrounds is ink; marks close together belong to one design
  const ink = new Uint8Array(n),
    bgAt = localFabric(data, w, h, F);
  for (let k = 0; k < n; k++) {
    if (fab[k] || out[k] || skin(data[k * 4], data[k * 4 + 1], data[k * 4 + 2])) continue;
    const x = k % w,
      y = (k / w) | 0;
    ink[k] = dist(data[k * 4], data[k * 4 + 1], data[k * 4 + 2], bgAt(x, y)) > FABRIC * 1.4 ? 1 : 0;
  }
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.03)),
    near = new Uint8Array(n);
  // dilate with a square: rows, then columns (running counts)
  const tmp = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) c += ink[y * w + x + r];
      if (x - r - 1 >= 0) c -= ink[y * w + x - r - 1];
      if (x >= 0) tmp[y * w + x] = c > 0 ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) {
    let c = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) c += tmp[(y + r) * w + x];
      if (y - r - 1 >= 0) c -= tmp[(y - r - 1) * w + x];
      if (y >= 0) near[y * w + x] = c > 0 ? 1 : 0;
    }
  }
  const lab = new Int32Array(n).fill(-1);
  let best = null;
  for (let s = 0; s < n; s++) {
    if (!near[s] || lab[s] >= 0) continue;
    const id = s;
    let count = 0,
      x0 = w,
      y0 = h,
      x1 = -1,
      y1 = -1,
      sx = 0,
      sy = 0;
    st.push(s);
    lab[s] = id;
    while (st.length) {
      const k = st.pop(),
        x = k % w,
        y = (k / w) | 0;
      if (ink[k]) {
        count++;
        sx += x;
        sy += y;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      for (const q of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w])
        if (q >= 0 && q < n && near[q] && lab[q] < 0) {
          lab[q] = id;
          st.push(q);
        }
    }
    if (count < n * 0.002) continue;
    const off = Math.hypot(sx / count / w - 0.5, sy / count / h - 0.5),
      score = count * (1 - Math.min(0.8, off * 1.2));
    if (!best || score > best.score) best = { score, x0, y0, x1, y1 };
  }
  if (!best) return { x: w * 0.25, y: h * 0.3, w: w * 0.5, h: h * 0.4 };
  const p = Math.max(w, h) * 0.02,
    x = Math.max(0, best.x0 - p),
    y = Math.max(0, best.y0 - p);
  return { x, y, w: Math.min(w, best.x1 + p) - x, h: Math.min(h, best.y1 + p) - y };
}

/** Box blur of a float map in place, 3 passes (close to a Gaussian). */
function blur(a, w, h, r) {
  const t = new Float32Array(a.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let s = 0,
        c = 0;
      for (let x = -r; x < w; x++) {
        if (x + r < w) ((s += a[y * w + x + r]), c++);
        if (x - r - 1 >= 0) ((s -= a[y * w + x - r - 1]), c--);
        if (x >= 0) t[y * w + x] = s / c;
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0,
        c = 0;
      for (let y = -r; y < h; y++) {
        if (y + r < h) ((s += t[(y + r) * w + x]), c++);
        if (y - r - 1 >= 0) ((s -= t[(y - r - 1) * w + x]), c--);
        if (y >= 0) a[y * w + x] = s / c;
      }
    }
  }
}

/** The fabric right around each pixel, from the fabric pixels nearby: a blur that skips the ink. Folds and
    shadows change slowly, so this follows them while the design stands out. */
function localFabric(d, w, h, F) {
  const q = 4,
    qw = Math.ceil(w / q),
    qh = Math.ceil(h / q),
    m = new Float32Array(qw * qh),
    cr = new Float32Array(qw * qh),
    cg = new Float32Array(qw * qh),
    cb = new Float32Array(qw * qh);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (dist(d[i], d[i + 1], d[i + 2], F) >= FABRIC) continue;
      const k = ((y / q) | 0) * qw + ((x / q) | 0);
      m[k]++;
      cr[k] += d[i];
      cg[k] += d[i + 1];
      cb[k] += d[i + 2];
    }
  const R = Math.max(2, Math.round(Math.max(qw, qh) * 0.06));
  for (const a of [m, cr, cg, cb]) blur(a, qw, qh, R);
  const bgAt = (x, y) => {
    // bilinear over the quarter-size maps, falling back to the overall fabric colour where no fabric is near
    const fx = Math.min(qw - 1, Math.max(0, x / q - 0.5)),
      fy = Math.min(qh - 1, Math.max(0, y / q - 0.5)),
      x0 = fx | 0,
      y0 = fy | 0,
      x1 = Math.min(qw - 1, x0 + 1),
      y1 = Math.min(qh - 1, y0 + 1),
      ax = fx - x0,
      ay = fy - y0;
    const at = (a) =>
      (a[y0 * qw + x0] * (1 - ax) + a[y0 * qw + x1] * ax) * (1 - ay) +
      (a[y1 * qw + x0] * (1 - ax) + a[y1 * qw + x1] * ax) * ay;
    const mm = at(m),
      e = 0.02;
    return ref(
      (at(cr) + F.r * e) / (mm + e),
      (at(cg) + F.g * e) / (mm + e),
      (at(cb) + F.b * e) / (mm + e)
    );
  };
  return bgAt;
}

/** Cuts the design out of `img` inside `box` (given as fractions of the photo). Returns a PNG data URL. */
/** The photo inside the box, at most 1400 px on its longer side. */
function crop(img, box) {
  const W = img.naturalWidth,
    H = img.naturalHeight,
    bw = box.w * W,
    bh = box.h * H,
    s = Math.min(1, 1400 / Math.max(bw, bh)),
    w = Math.max(1, Math.round(bw * s)),
    h = Math.max(1, Math.round(bh * s)),
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, box.x * W, box.y * H, bw, bh, 0, 0, w, h);
  return c;
}

/** Design on clothing: the box's pixels with the fabric made transparent (an ImageData), or null if it's all fabric. */
function clothCut(c, F) {
  const w = c.width,
    h = c.height,
    im = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h),
    d = im.data;
  const bgAt = localFabric(d, w, h, F);
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        B = bgAt(x, y),
        dd = dist(d[i], d[i + 1], d[i + 2], B),
        a = Math.min(1, Math.max(0, (dd - 16) / 30));
      if (a <= 0.02) {
        d[i + 3] = 0;
        continue;
      }
      // pixel = a·ink + (1−a)·fabric, so ink = fabric + (pixel − fabric)/a; then undo the fold's shadow
      const u = Math.max(a, 0.35),
        lift = F.L > 120 ? Math.min(1.4, Math.max(0.85, F.L / B.L)) : 1;
      d[i] = Math.min(255, Math.max(0, (B.r + (d[i] - B.r) / u) * lift));
      d[i + 1] = Math.min(255, Math.max(0, (B.g + (d[i + 1] - B.g) / u) * lift));
      d[i + 2] = Math.min(255, Math.max(0, (B.b + (d[i + 2] - B.b) / u) * lift));
      d[i + 3] = Math.round(a * 255);
    }
  // keep the design, drop stray specks: group solid pixels that lie close together, keep the big groups
  const n = w * h,
    solid = new Uint8Array(n);
  for (let k = 0; k < n; k++) solid[k] = d[k * 4 + 3] > 100 ? 1 : 0;
  const reach = Math.max(2, Math.round(Math.max(w, h) * 0.012)),
    lab = new Int32Array(n).fill(-1),
    sizes = [],
    st = [];
  for (let s0 = 0; s0 < n; s0++) {
    if (!solid[s0] || lab[s0] >= 0) continue;
    const id = sizes.length;
    let c = 0;
    lab[s0] = id;
    st.push(s0);
    while (st.length) {
      const k = st.pop(),
        x = k % w,
        y = (k / w) | 0;
      c++;
      // neighbours within `reach` along the axes and diagonals, so dotted designs stay one group
      for (let r = 1; r <= reach; r++)
        for (const [ax, ay] of [
          [r, 0],
          [-r, 0],
          [0, r],
          [0, -r],
          [r, r],
          [-r, -r],
          [r, -r],
          [-r, r],
        ]) {
          const xx = x + ax,
            yy = y + ay;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (solid[q] && lab[q] < 0) {
            lab[q] = id;
            st.push(q);
          }
        }
    }
    sizes.push(c);
  }
  if (!sizes.length) return null;
  const big = Math.max(...sizes);
  for (let k = 0; k < n; k++) {
    const x = k % w,
      y = (k / w) | 0;
    if (solid[k] && sizes[lab[k]] < big * 0.04) solid[k] = 0;
    if (solid[k]) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  // faint pixels count only next to the design
  const keepR = reach * 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (d[k * 4 + 3] === 0 || solid[k]) continue;
      if (lab[k] >= 0 || x < x0 - keepR || x > x1 + keepR || y < y0 - keepR || y > y1 + keepR)
        d[k * 4 + 3] = 0;
    }
  return x1 < 0 ? null : im;
}

/**
 * One shape: the pixels of the colour at the tap and joined to it, holes inside included (a leaf's veins, an eye).
 * `sx`, `sy` are in the crop's pixels; `tol` is how different a colour may be and still count (the How much slider).
 */
function shapeCut(c, sx, sy, tol) {
  const w = c.width,
    h = c.height,
    n = w * h,
    im = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h),
    d = im.data;
  // the colour at the tap: the middle of a 5 × 5 patch, so one odd pixel doesn't decide
  const rs = [],
    gs = [],
    bs = [];
  for (let y = Math.max(0, sy - 2); y <= Math.min(h - 1, sy + 2); y++)
    for (let x = Math.max(0, sx - 2); x <= Math.min(w - 1, sx + 2); x++) {
      const i = (y * w + x) * 4;
      rs.push(d[i]);
      gs.push(d[i + 1]);
      bs.push(d[i + 2]);
    }
  const mid = (a) => a.sort((p, q) => p - q)[a.length >> 1],
    S = ref(mid(rs), mid(gs), mid(bs));
  // colour counts more than brightness, so the shape's own light and shade stay in
  const far = (k) => {
    const i = k * 4,
      L = lum(d[i], d[i + 1], d[i + 2]),
      dc = Math.hypot(
        d[i] - L - (S.r - S.L),
        d[i + 1] - L - (S.g - S.L),
        d[i + 2] - L - (S.b - S.L)
      );
    return Math.hypot(dc * 1.3, (L - S.L) * 0.55);
  };
  const keep = new Uint8Array(n),
    st = [sy * w + sx];
  keep[st[0]] = 1;
  while (st.length) {
    const k = st.pop(),
      x = k % w;
    for (const q of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w])
      if (q >= 0 && q < n && !keep[q] && d[q * 4 + 3] > 0 && far(q) < tol) {
        keep[q] = 1;
        st.push(q);
      }
  }
  // holes: whatever the shape surrounds (not reachable from the edge without crossing it) belongs to it
  const outside = new Uint8Array(n);
  const seed = (k) => {
    if (!keep[k] && !outside[k]) {
      outside[k] = 1;
      st.push(k);
    }
  };
  for (let x = 0; x < w; x++) (seed(x), seed((h - 1) * w + x));
  for (let y = 0; y < h; y++) (seed(y * w), seed(y * w + w - 1));
  while (st.length) {
    const k = st.pop(),
      x = k % w;
    if (x > 0) seed(k - 1);
    if (x < w - 1) seed(k + 1);
    if (k >= w) seed(k - w);
    if (k < n - w) seed(k + w);
  }
  let count = 0;
  const a = new Float32Array(n);
  for (let k = 0; k < n; k++) if (!outside[k]) ((a[k] = 1), count++);
  if (count < 12) return null;
  blur(a, w, h, 1); // soft edge, no jagged pixels
  for (let k = 0; k < n; k++) d[k * 4 + 3] = Math.round(Math.min(d[k * 4 + 3], a[k] * 255));
  return im;
}

/** Draw around it: everything outside the outline becomes transparent. `pts` are in the crop's pixels. */
function clipTo(im, pts) {
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
  const m = g.getImageData(0, 0, c.width, c.height).data,
    d = im.data;
  for (let k = 3; k < d.length; k += 4) d[k] = Math.round((d[k] * m[k]) / 255);
  return im;
}

/** How much of the box around what's kept is filled by it: low for a thin line, high for a leaf or a blob. */
function solidShare(im) {
  const z = keptArea(im),
    d = im.data;
  let n = 0;
  for (let y = z.y; y < z.y + z.h; y++)
    for (let x = z.x; x < z.x + z.w; x++) if (d[(y * im.width + x) * 4 + 3] > 128) n++;
  return n / (z.w * z.h * 0.45); // the kept area has a quarter of room on each side: 1 / 1.5² ≈ 0.45
}

/** What is visible in a result, with room around it (a quarter of its size), as a rectangle in its pixels. */
function keptArea(im) {
  const { width: w, height: h, data: d } = im;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return { x: 0, y: 0, w, h };
  const p = Math.max(8, Math.round(Math.max(x1 - x0, y1 - y0) * 0.25)),
    x = Math.max(0, x0 - p),
    y = Math.max(0, y0 - p);
  return { x, y, w: Math.min(w, x1 + p + 1) - x, h: Math.min(h, y1 + p + 1) - y };
}

/** Main subject: the box's pixels with the AI model's mask as transparency. */
async function subjectCut(c) {
  const a = await subjectMask(c),
    im = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < a.length; i++) im.data[i * 4 + 3] = Math.round(a[i] * 255);
  return im;
}

/** The result as a PNG, trimmed to what's left visible, with a little space around it. Null if nothing is. */
function toPng(im) {
  const { width: w, height: h, data: d } = im;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').putImageData(im, 0, 0);
  const o = document.createElement('canvas'),
    p = 4;
  x0 = Math.max(0, x0 - p);
  y0 = Math.max(0, y0 - p);
  o.width = Math.min(w, x1 + p + 1) - x0;
  o.height = Math.min(h, y1 + p + 1) - y0;
  o.getContext('2d').drawImage(c, -x0, -y0);
  return o.toDataURL('image/png');
}

const MIN = 0.03;

const MODES = [
  ['subject', 'Main subject', 'Keeps the animal, person or object and drops the background.'],
  ['cloth', 'Design on clothing', 'Removes the garment’s fabric, folds and shadows included.'],
  ['shape', 'One shape', 'Tap a shape to keep just it, like one flower from a dupatta print.'],
  ['all', 'Whole area', 'Keeps everything inside the box.'],
];
const TAP = 0.012; // a press that moves less than this (share of the photo) is a tap, not a drag

/** The outline's points in the crop's pixels. `pts` and `box` are fractions of the photo. */
const inCrop = (pts, box, c) =>
  pts.map(([x, y]) => [((x - box.x) / box.w) * c.width, ((y - box.y) / box.h) * c.height]);

/** The box around an outline, as fractions of the photo. */
function boxOf(pts) {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    x = Math.max(0, Math.min(...xs)),
    y = Math.max(0, Math.min(...ys));
  return { x, y, w: Math.min(1, Math.max(...xs)) - x, h: Math.min(1, Math.max(...ys)) - y };
}

const TIP = 'naqsh-tip-one-shape'; // set once the customer has seen the One shape tip
const seenTip = () => {
  try {
    return !!localStorage.getItem(TIP);
  } catch {
    return true;
  }
};

export default function DesignPicker({ src, onUse, onClose, startMode = null }) {
  const [img, setImg] = useState(null),
    [F, setF] = useState(null),
    [box, setBox] = useState(null), // fractions of the photo
    [mode, setMode] = useState(null),
    [cut, setCut] = useState(null), // { base, orig }: the mode's result and the untouched pixels, as ImageData
    [busy, setBusy] = useState(''),
    [err, setErr] = useState(''),
    [tool, setTool] = useState(null), // 'erase' | 'restore' | null
    [brush, setBrush] = useState(6), // % of the result's longer side
    [touched, setTouched] = useState(false),
    [area, setArea] = useState('box'), // how the area is marked: 'box' or 'draw' (around it)
    [outline, setOutline] = useState(null), // the drawn outline, points as fractions of the photo
    [trace, setTrace] = useState(null), // the outline being drawn
    [seed, setSeed] = useState(null), // One shape: where the customer tapped, fractions of the photo
    [tol, setTol] = useState(34), // One shape: how different a colour may be (How much)
    [thin, setThin] = useState(false), // One shape picked only a sliver (a vein, an outline)
    [tip, setTip] = useState(() => !seenTip()), // the first time: how One shape works
    stage = useRef(null),
    drag = useRef(null),
    view = useRef(null),
    edits = useRef(null), // per pixel: 1 brought back, -1 erased, 0 as the mode left it
    painting = useRef(false),
    frame = useRef(0),
    fabricBox = useRef(null),
    zoom = useRef(null); // the part of the result the preview shows: what was kept, with room around it

  useEffect(() => {
    let live = true;
    loadImg(src)
      .then((i) => {
        if (!live) return;
        const px = pixels(i, 320),
          f = fabricOf(px),
          b = findDesign(px, f);
        fabricBox.current = { x: b.x / px.w, y: b.y / px.h, w: b.w / px.w, h: b.h / px.h };
        // a worn garment fills much of the middle with one colour; anything else is a scene with a subject
        const m = startMode || (f.share > 0.3 ? 'cloth' : 'subject');
        setImg(i);
        setF(f);
        setMode(m);
        setBox(m === 'cloth' ? fabricBox.current : { x: 0.02, y: 0.02, w: 0.96, h: 0.96 });
        if (m === 'subject') warmUp();
      })
      .catch((e) => setErr(e.message));
    return () => (live = false);
  }, [src, startMode]);

  // the cut-out follows the box and the mode, a moment after they stop changing
  useEffect(() => {
    if (!img || !box || !mode) return;
    let live = true;
    const t = setTimeout(
      async () => {
        const c = crop(img, box),
          orig = c
            .getContext('2d', { willReadFrequently: true })
            .getImageData(0, 0, c.width, c.height),
          pts = area === 'draw' && outline ? inCrop(outline, box, c) : null;
        if (mode === 'shape' && !seed) {
          setCut(null);
          setBusy('');
          setErr('Tap the shape you want on the photo.');
          return;
        }
        try {
          let base;
          if (mode === 'all')
            base = new ImageData(new Uint8ClampedArray(orig.data), c.width, c.height);
          else if (mode === 'cloth') base = clothCut(c, F);
          else if (mode === 'shape') {
            const sx = Math.round(((seed.x - box.x) / box.w) * c.width),
              sy = Math.round(((seed.y - box.y) / box.h) * c.height);
            if (sx < 0 || sy < 0 || sx >= c.width || sy >= c.height) {
              setCut(null);
              setErr('Tap inside the area you marked.');
              return;
            }
            if (pts) {
              // the outline first, so the shape can't run outside it
              const g = c.getContext('2d');
              g.globalCompositeOperation = 'destination-in';
              g.beginPath();
              pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
              g.closePath();
              g.fill();
              g.globalCompositeOperation = 'source-over';
            }
            base = shapeCut(c, sx, sy, tol);
          } else {
            setBusy('Cutting out the subject…');
            base = await subjectCut(c);
          }
          if (base && pts) base = clipTo(base, pts);
          if (!live) return;
          setBusy('');
          edits.current = new Int8Array(c.width * c.height);
          setTouched(false);
          if (!base) {
            setCut(null);
            setErr(
              mode === 'shape'
                ? 'Nothing was picked there. Tap the middle of the shape, or move How much up.'
                : 'Nothing but fabric in the box. Draw it around the design, or try Main subject.'
            );
            return;
          }
          setErr('');
          zoom.current = keptArea(base);
          // a sliver: probably a vein or outline inside the shape rather than the shape
          setThin(mode === 'shape' && solidShare(base) < 0.35);
          setCut({ base, orig });
        } catch {
          if (!live) return;
          setBusy('');
          setCut(null);
          setErr(
            'The cut-out tool could not load. Check the connection and try again, or use Whole area.'
          );
        }
      },
      mode === 'subject' ? 300 : 180
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [img, box, F, mode, area, outline, seed, tol]);

  /** The mode's result with the brush strokes applied. */
  const composed = () => {
    if (!cut) return null;
    const { base, orig } = cut,
      out = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height),
      e = edits.current;
    for (let i = 0; i < e.length; i++) {
      if (!e[i]) continue;
      const k = i * 4;
      if (e[i] > 0) {
        out.data[k] = orig.data[k];
        out.data[k + 1] = orig.data[k + 1];
        out.data[k + 2] = orig.data[k + 2];
        out.data[k + 3] = 255;
      } else out.data[k + 3] = 0;
    }
    return out;
  };
  const draw = () => {
    const c = view.current,
      im = composed(),
      z = zoom.current;
    if (!c || !im || !z) return;
    const full = document.createElement('canvas');
    full.width = im.width;
    full.height = im.height;
    full.getContext('2d').putImageData(im, 0, 0);
    // the preview zooms in on what was kept, so a small shape isn't lost in an empty box
    const s = Math.max(1, Math.min(4, 360 / Math.max(z.w, z.h)));
    c.width = Math.round(z.w * s);
    c.height = Math.round(z.h * s);
    c.getContext('2d').drawImage(full, z.x, z.y, z.w, z.h, 0, 0, c.width, c.height);
  };
  useEffect(draw, [cut]);

  // the brush: paints straight onto the result
  const paint = (e) => {
    if (!tool || !cut) return;
    const c = view.current,
      z = zoom.current,
      W = cut.base.width,
      H = cut.base.height,
      r0 = c.getBoundingClientRect(),
      x = z.x + ((e.clientX - r0.left) / r0.width) * z.w,
      y = z.y + ((e.clientY - r0.top) / r0.height) * z.h,
      r = (brush / 100) * Math.max(z.w, z.h),
      v = tool === 'erase' ? -1 : 1,
      E = edits.current;
    for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(H - 1, y + r); yy++)
      for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(W - 1, x + r); xx++)
        if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r) E[yy * W + xx] = v;
    if (!touched) setTouched(true);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(draw);
  };

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const at = (e) => {
    const r = stage.current.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };
  const down = (e) => {
    const p = at(e),
      m =
        area === 'draw'
          ? 'trace'
          : e.target.dataset.h || (e.target.classList.contains('pick-box') ? 'move' : 'new');
    drag.current = { mode: m, p, b: box, far: false };
    if (m === 'trace') setTrace([[p.x, p.y]]);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const up = () => {
    const D = drag.current;
    drag.current = null;
    if (!D) return;
    // a tap, not a drag: in One shape it picks the shape there
    if (!D.far) {
      setTrace(null);
      if (mode === 'shape') setSeed(D.p);
      return;
    }
    if (D.mode === 'trace' && trace && trace.length > 4) {
      const b = boxOf(trace);
      if (b.w > MIN && b.h > MIN) {
        setOutline(trace);
        setBox(b);
      }
    }
    setTrace(null);
  };
  const moveTo = (e) => {
    const D = drag.current;
    if (!D) return;
    const p = at(e);
    if (!D.far && Math.hypot(p.x - D.p.x, p.y - D.p.y) < TAP) return;
    D.far = true;
    if (D.mode === 'trace') return setTrace((t) => [...(t || []), [p.x, p.y]]);
    const dx = p.x - D.p.x,
      dy = p.y - D.p.y,
      b = D.b;
    let x0 = b.x,
      y0 = b.y,
      x1 = b.x + b.w,
      y1 = b.y + b.h;
    if (D.mode === 'move') {
      const nx = Math.min(1 - b.w, Math.max(0, b.x + dx)),
        ny = Math.min(1 - b.h, Math.max(0, b.y + dy));
      return setBox({ ...b, x: nx, y: ny });
    }
    if (D.mode === 'new') {
      x0 = Math.min(D.p.x, p.x);
      x1 = Math.max(D.p.x, p.x);
      y0 = Math.min(D.p.y, p.y);
      y1 = Math.max(D.p.y, p.y);
    } else {
      if (D.mode.includes('w')) x0 = Math.min(x1 - MIN, b.x + dx);
      if (D.mode.includes('e')) x1 = Math.max(x0 + MIN, b.x + b.w + dx);
      if (D.mode.includes('n')) y0 = Math.min(y1 - MIN, b.y + dy);
      if (D.mode.includes('s')) y1 = Math.max(y0 + MIN, b.y + b.h + dy);
    }
    if (x1 - x0 < MIN || y1 - y0 < MIN) return;
    setBox({
      x: Math.max(0, x0),
      y: Math.max(0, y0),
      w: Math.min(1, x1) - Math.max(0, x0),
      h: Math.min(1, y1) - Math.max(0, y0),
    });
  };
  const nudge = (e) => {
    // arrow keys move the box, with Shift they resize it
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (!k || !box) return;
    e.preventDefault();
    const s = 0.01;
    if (e.shiftKey)
      setBox({
        ...box,
        w: Math.max(MIN, Math.min(1 - box.x, box.w + k[0] * s)),
        h: Math.max(MIN, Math.min(1 - box.y, box.h + k[1] * s)),
      });
    else
      setBox({
        ...box,
        x: Math.min(1 - box.w, Math.max(0, box.x + k[0] * s)),
        y: Math.min(1 - box.h, Math.max(0, box.y + k[1] * s)),
      });
  };
  const pickMode = (m) => {
    if (m === mode) return;
    if (m === 'subject') warmUp();
    if (m === 'shape' && area === 'box' && mode === 'cloth')
      setBox({ x: 0.02, y: 0.02, w: 0.96, h: 0.96 }); // tap anywhere on the photo
    // the fabric finder's box suits clothing; a subject usually wants most of the photo
    if (m === 'cloth' && fabricBox.current) setBox(fabricBox.current);
    setMode(m);
  };

  const pickArea = (a) => {
    if (a === area) return;
    setArea(a);
    setOutline(null);
    setTrace(null);
    if (a === 'box') setBox({ x: 0.02, y: 0.02, w: 0.96, h: 0.96 });
  };
  const pct = (v) => v * 100 + '%';
  const path = (pts) => pts.map(([x, y]) => `${x * 100},${y * 100}`).join(' ');
  return (
    <div className="picker-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
        <h2 id="picker-title">Take the design from your photo</h2>
        {tip && (
          <p className="pick-tip" role="note">
            <b>New:</b>{' '}
            {mode === 'shape'
              ? 'tap the part you want on the photo, like one leaf from a pattern. Draw around it to keep the tap from spreading.'
              : 'choose One shape and tap the part you want, like one flower from a dupatta print.'}
            <button
              type="button"
              className="textbtn"
              onClick={() => {
                setTip(false);
                try {
                  localStorage.setItem(TIP, '1');
                } catch {
                  // fine: the tip shows again next time
                }
              }}
            >
              Got it
            </button>
          </p>
        )}
        <div className="pick-modes" role="group" aria-label="What to take">
          {MODES.map(([k, label, hint]) => (
            <button
              key={k}
              type="button"
              className={mode === k ? 'on' : ''}
              aria-pressed={mode === k}
              onClick={() => pickMode(k)}
            >
              <b>{label}</b>
              <span>{hint}</span>
            </button>
          ))}
        </div>
        <div className="picker-body">
          <div className="pick-left">
            <div className="pick-area seg" role="group" aria-label="Mark the area">
              <button
                type="button"
                className={area === 'box' ? 'on' : ''}
                aria-pressed={area === 'box'}
                onClick={() => pickArea('box')}
              >
                Box
              </button>
              <button
                type="button"
                className={area === 'draw' ? 'on' : ''}
                aria-pressed={area === 'draw'}
                onClick={() => pickArea('draw')}
              >
                Draw around it
              </button>
            </div>
            <div
              className={'pick-stage' + (mode === 'shape' ? ' tapping' : '')}
              ref={stage}
              onPointerDown={down}
              onPointerMove={moveTo}
              onPointerUp={up}
              onPointerCancel={() => ((drag.current = null), setTrace(null))}
            >
              <img src={src} alt="Your photo" draggable="false" />
              {area === 'draw' && (outline || trace) && (
                <svg
                  className="pick-trace"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {outline && !trace && (
                    <>
                      <path
                        className="pick-shade"
                        d={`M0 0H100V100H0Z M${path(outline).replace(/ /g, ' L')} Z`}
                        fillRule="evenodd"
                      />
                      <polygon points={path(outline)} />
                    </>
                  )}
                  {trace && <polyline points={path(trace)} />}
                </svg>
              )}
              {mode === 'shape' && seed && (
                <span
                  className="pick-seed"
                  style={{ left: pct(seed.x), top: pct(seed.y) }}
                  aria-hidden="true"
                />
              )}
              {box && area === 'box' && (
                <div
                  className="pick-box"
                  tabIndex={0}
                  role="group"
                  aria-label="Area to take the design from. Arrow keys move it, Shift and arrows resize it."
                  onKeyDown={nudge}
                  style={{
                    left: pct(box.x),
                    top: pct(box.y),
                    width: pct(box.w),
                    height: pct(box.h),
                  }}
                >
                  {['nw', 'ne', 'sw', 'se'].map((h) => (
                    <span key={h} className={'pick-h ' + h} data-h={h} />
                  ))}
                </div>
              )}
            </div>
            <p className="hint small">
              {area === 'draw'
                ? outline
                  ? 'Draw again to change the outline.'
                  : 'Draw a line all the way around what you want.'
                : 'Drag the box or its corners, or draw a new box around what you want.'}
              {mode === 'shape' && ' Tap the shape to keep.'}
            </p>
          </div>
          <div className="pick-side">
            <div className={'pick-result' + (tool ? ' brushing' : '')}>
              {cut && (
                <canvas
                  ref={view}
                  aria-label="The design taken from your photo"
                  onPointerDown={(e) => {
                    if (!tool) return;
                    painting.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    paint(e);
                  }}
                  onPointerMove={(e) => painting.current && paint(e)}
                  onPointerUp={() => (painting.current = false)}
                  onPointerCancel={() => (painting.current = false)}
                  style={{ touchAction: tool ? 'none' : 'auto' }}
                />
              )}
              {(busy || !cut) && (
                <span className="pick-msg" role="status">
                  {busy || err || 'Finding the design…'}
                </span>
              )}
            </div>
            {mode === 'shape' && seed && (
              <label className="pick-size pick-tol">
                How much
                <input
                  type="range"
                  min="10"
                  max="90"
                  value={tol}
                  onChange={(e) => setTol(+e.target.value)}
                  aria-describedby="tol-help"
                />
                <span id="tol-help" className="sr">
                  Less keeps only the tapped colour; more takes in similar colours around it.
                </span>
              </label>
            )}
            {thin && cut && (
              <p className="pick-note" role="status">
                Only a thin line was picked. Tap a wider part of the shape, or move How much up.
              </p>
            )}
            {cut && (
              <div className="pick-tools">
                <div className="seg" role="group" aria-label="Touch up">
                  <button
                    type="button"
                    className={tool === 'erase' ? 'on' : ''}
                    aria-pressed={tool === 'erase'}
                    onClick={() => setTool(tool === 'erase' ? null : 'erase')}
                  >
                    Erase
                  </button>
                  <button
                    type="button"
                    className={tool === 'restore' ? 'on' : ''}
                    aria-pressed={tool === 'restore'}
                    onClick={() => setTool(tool === 'restore' ? null : 'restore')}
                  >
                    Bring back
                  </button>
                </div>
                {tool && (
                  <label className="pick-size">
                    Brush
                    <input
                      type="range"
                      min="1"
                      max="20"
                      value={brush}
                      onChange={(e) => setBrush(+e.target.value)}
                    />
                  </label>
                )}
                {touched && (
                  <button
                    type="button"
                    className="textbtn"
                    onClick={() => {
                      edits.current.fill(0);
                      setTouched(false);
                      draw();
                    }}
                  >
                    Undo touch-ups
                  </button>
                )}
              </div>
            )}
            <p className="hint small">
              {tool
                ? 'Paint on the result to ' +
                  (tool === 'erase' ? 'remove leftovers.' : 'bring back parts that went missing.') +
                  ' Moving the box starts over.'
                : 'Only use designs you made or have permission to use.'}
            </p>
            <div className="pick-actions">
              <button
                className="btn"
                disabled={!cut || !!busy}
                onClick={() => {
                  const png = toPng(composed());
                  if (png) onUse(png);
                  else setErr('Nothing is left to use. Bring back some of it, or move the box.');
                }}
              >
                Use this design
              </button>
              <button className="textbtn" onClick={onClose}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
