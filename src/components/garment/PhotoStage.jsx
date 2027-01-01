import { useEffect, useRef, useState } from 'react';
import { anatomy, designBox, embroider, filledPath, mirror, pointsOf } from '@/lib/garment/drawing';
import { imgSrc } from '@/api/client';
import { SLEEVE_NAMES, SLEEVE_STYLES } from '@/lib/garment/shapes';

/*
 * The product photo preview.
 *
 * The photo is measured once. We tell the garment apart from the background (the colour along the
 * photo's edges) and from skin, hair and trousers (colours far from the shirt's own), then read where
 * its shoulders and hem sit. The same measurements on the garment outline give one scale and one
 * anchor, so a picture placed at garment x/y lands on the same spot of the real shirt, at the same
 * size, as on the 3D shirt. Height from shoulder to hem is the main measure, because arms and hoods
 * change a shirt's width in a photo but not its length.
 */

const AW = 320; // analysis width in pixels

/** Brightness and two colour axes (YCbCr). Folds change brightness, so it counts half as much as colour. */
const ycc = (r, g, b) => [
  0.299 * r + 0.587 * g + 0.114 * b,
  -0.169 * r - 0.331 * g + 0.5 * b,
  0.5 * r - 0.419 * g - 0.081 * b,
];
const cdist = (a, b) => Math.hypot((a[0] - b[0]) * 0.5, a[1] - b[1], a[2] - b[2]);

/** Width of the run of garment cells that contains column cx in row y, or 0. */
function runAt(m, w, y, cx) {
  if (!m[y * w + cx]) return [0, cx, cx];
  // arms hang next to the body, sometimes touching it and sometimes with a sliver of background between:
  // small gaps are bridged so the width is always measured across body and arms together
  const gap = Math.max(2, Math.round(w * 0.045)),
    on = (x) => x >= 0 && x < w && m[y * w + x];
  let a = cx,
    b = cx;
  for (;;) {
    let x = a - 1;
    while (x >= a - gap && !on(x)) x--;
    if (x < a - gap || x < 0) break;
    a = x;
  }
  for (;;) {
    let x = b + 1;
    while (x <= b + gap && !on(x)) x++;
    if (x > b + gap || x >= w) break;
    b = x;
  }
  return [b - a + 1, a, b];
}
const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0;
};
/** Shoulder line, hem, body width and centre of a mask. */
function measure(m, w, h) {
  let maxCount = 0;
  const counts = [];
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = 0; x < w; x++) c += m[y * w + x];
    counts.push(c);
    maxCount = Math.max(maxCount, c);
  }
  if (!maxCount) return null;
  let top = -1,
    hem = -1;
  // shoulders: the first row as wide as most of the garment (a hood or collar above is much narrower)
  for (let y = 0; y < h; y++)
    if (counts[y] >= maxCount * 0.6) {
      top = y;
      break;
    }
  for (let y = h - 1; y >= 0; y--)
    if (counts[y] >= maxCount * 0.35) {
      hem = y;
      break;
    }
  if (top < 0 || hem <= top) return null;
  let sx = 0,
    sn = 0;
  for (let y = top; y <= hem; y++)
    for (let x = 0; x < w; x++)
      if (m[y * w + x]) {
        sx += x;
        sn++;
      }
  const cx0 = Math.round(sx / sn),
    widths = [],
    centres = [];
  for (let y = Math.round(top + (hem - top) * 0.3); y <= Math.round(top + (hem - top) * 0.8); y++) {
    const [wd, a, b] = runAt(m, w, y, cx0);
    if (wd) {
      widths.push(wd);
      centres.push((a + b) / 2);
    }
  }
  const body = pct(widths, 0.2);
  if (!body) return null;
  return { body, top, hem, cx: pct(centres, 0.5), cropped: hem >= h - 2 };
}

const pathMetricsCache = {};
/** The same measurements taken on the garment outline (in garment units). */
function pathMetrics(pid, sleeve) {
  const key = pid + sleeve;
  if (pathMetricsCache[key]) return pathMetricsCache[key];
  const A = anatomy(pid, sleeve),
    w = 200,
    h = 220,
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.scale(0.5, 0.5);
  g.fill(new Path2D(filledPath(A.d)));
  const px = g.getImageData(0, 0, w, h).data,
    m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  const r = measure(m, w, h);
  return (pathMetricsCache[key] = { body: r.body * 2, top: r.top * 2, hem: r.hem * 2, cx: 200 });
}

/** Solves a small linear system (normal equations) by Gaussian elimination. */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let mx = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[mx][i])) mx = r;
    [A[i], A[mx]] = [A[mx], A[i]];
    [b[i], b[mx]] = [b[mx], b[i]];
    const d = A[i][i] || 1e-9;
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / d;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let v = b[i];
    for (let c = i + 1; c < n; c++) v -= A[i][c] * x[c];
    x[i] = v / (A[i][i] || 1e-9);
  }
  return x;
}
/**
 * The background as a smooth surface (studio backdrops are brighter in the middle, darker at the
 * edges). Fitted first to the top, left and right edges, then refitted to every pixel that looks like
 * background, so the spotlight in the middle is learned too. Returns the background colour at (x, y).
 */
function bgModel(px, w, h) {
  const at = (x, y) => {
    const i = (y * w + x) * 4;
    return ycc(px[i], px[i + 1], px[i + 2]);
  };
  const basis = (x, y) => {
    const u = x / w - 0.5,
      v = y / h - 0.5;
    return [1, u, v, u * u, v * v, u * v];
  };
  let pts = [];
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.03)),
    step = Math.max(1, Math.round(w / 160));
  for (let x = 0; x < w; x += step) for (let y = 0; y < band; y++) pts.push([x, y]);
  for (let y = 0; y < h * 0.8; y += step)
    for (let x = 0; x < band; x++) (pts.push([x, y]), pts.push([w - 1 - x, y]));
  // ignore edge pixels far from the typical edge colour (a person's elbow, a frame, a shadow)
  const ec = [0, 1, 2].map((k) =>
    pct(
      pts.map(([x, y]) => at(x, y)[k]),
      0.5
    )
  );
  pts = pts.filter(([x, y]) => Math.hypot(...at(x, y).map((v, k) => v - ec[k])) < 30);
  let coef = null;
  const fit = (list) => {
    const A = Array.from({ length: 6 }, () => new Array(6).fill(0)),
      B = [0, 1, 2].map(() => new Array(6).fill(0));
    for (const [x, y] of list) {
      const f = basis(x, y),
        c = at(x, y);
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) A[i][j] += f[i] * f[j];
        for (let k = 0; k < 3; k++) B[k][i] += f[i] * c[k];
      }
    }
    return B.map((bk) =>
      solve(
        A.map((r) => r.slice()),
        bk
      )
    );
  };
  const model = (x, y) => {
    const f = basis(x, y);
    return coef.map((c) => c.reduce((s, v, i) => s + v * f[i], 0));
  };
  const full = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  coef = fit(pts);
  for (const thr of [20, 12]) {
    const keep = [];
    for (let y = 0; y < h; y += step * 2)
      for (let x = 0; x < w; x += step * 2)
        if (full(at(x, y), model(x, y)) < thr) keep.push([x, y]);
    if (keep.length > 50) coef = fit(keep);
  }
  return model;
}
/** Distance that weighs brightness fully: a white shirt on a light grey backdrop differs mostly in brightness. */
const fgdist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Garment pixels of an image: away from the background and close to the garment's colour. */
function garmentPixels(px, w, h, bgAt, gc, loose) {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        c = ycc(px[i], px[i + 1], px[i + 2]);
      // close to the garment: brightness within a fold's range (shadows can be much darker than the lit cloth,
      // never much brighter), colour (hue) almost the same
      const darker = gc[0] - c[0];
      if (
        fgdist(c, bgAt(x, y)) > (loose ? 9 : 12) &&
        darker < Math.max(loose ? 70 : 58, gc[0] * 0.5) &&
        darker > -(loose ? 70 : 58) &&
        Math.hypot(c[1] - gc[1], c[2] - gc[2]) < (loose ? 26 : 20)
      )
        m[y * w + x] = 1;
    }
  return m;
}

/*
 * Extra facts about a product photo are kept after a # at the end of its address, so the backend stores
 * them with no database change (browsers ignore that part when loading the image):
 *   /uploads/abc.jpg#fit=0.5,0.21,0.93&black=/uploads/def.jpg
 * fit   = centre x, shoulders y, hem y, as fractions of the photo, marked by hand in the admin portal
 * black / white = the same product photographed in that colour, shown instead of dyeing the photo
 * sl    = the sleeves the photographed garment has (none, short or full), when the admin set it
 */
const params = (url) => new URLSearchParams((url || '').split('#')[1] || '');
const build = (url, ps) => {
  const q = ps.toString().replace(/%2F/g, '/').replace(/%2C/g, ',');
  return url.split('#')[0] + (q ? '#' + q : '');
};
/** A fit marked by hand: centre, shoulders and hem, and (newer fits) the body's width, all as photo fractions. */
export function manualFit(url) {
  const v = params(url).get('fit'),
    m = v && /^([\d.]+),([\d.]+),([\d.]+)(?:,([\d.]+))?$/.exec(v);
  if (!m) return null;
  // sleeves turned and stretched to match the arms in the photo: degrees and length for the left and right sleeve
  const a = (params(url).get('arms') || '').split(',').map(Number),
    arms =
      a.length === 4 && a.every(Number.isFinite)
        ? { L: { a: a[0], k: a[1] }, R: { a: a[2], k: a[3] } }
        : null;
  const sl = params(url).get('sl'),
    shw = Number(params(url).get('sh'));
  return {
    cx: +m[1],
    top: +m[2],
    hem: +m[3],
    w: m[4] ? +m[4] : null,
    arms,
    sl: ['none', 'short', 'full'].includes(sl) ? sl : null,
    sh: Number.isFinite(shw) && shw >= 0.6 && shw <= 1.6 ? shw : 1, // shoulder width, 1 = as drawn
  };
}
export const withFit = (url, mf) => {
  const ps = params(url);
  ps.set(
    'fit',
    [mf.cx, mf.top, mf.hem, ...(mf.w ? [mf.w] : [])]
      .map((v) => Math.max(0, Math.min(1, v)).toFixed(4))
      .join(',')
  );
  const A = mf.arms;
  if (A && (A.L.a || A.R.a || A.L.k !== 1 || A.R.k !== 1))
    ps.set('arms', [A.L.a, A.L.k, A.R.a, A.R.k].map((v) => +v.toFixed(3)).join(','));
  else ps.delete('arms');
  if (mf.sl) ps.set('sl', mf.sl);
  else ps.delete('sl');
  if (mf.sh && Math.abs(mf.sh - 1) > 0.005) ps.set('sh', (+mf.sh).toFixed(3));
  else ps.delete('sh');
  return build(url, ps);
};

/**
 * Sleeves that don't sit like the drawn outline (arms raised, bent forward, shorter or longer): each sleeve
 * turns around its shoulder point by a and stretches by k. The body doesn't move; the change fades in across
 * the armhole so the outline stays in one piece. Works in garment units.
 */
export function armWarp(pid, sleeve, arms) {
  if (!arms) return null;
  const A = anatomy(pid, sleeve);
  if (A.bare) return null;
  const S = A.shoulder,
    P = A.armpit,
    seam = Math.hypot(P.x - S.x, P.y - S.y),
    sides = {
      L: { px: S.x, py: S.y, a: (arms.L.a * Math.PI) / 180, k: arms.L.k },
      R: { px: 400 - S.x, py: S.y, a: (-arms.R.a * Math.PI) / 180, k: arms.R.k },
    };
  /** How much a point belongs to the sleeve (worked out on the left; the right is its mirror image). */
  const sleeveShare = (x, y) => {
    if (y > P.y) return Math.max(0, Math.min(1, (P.x - 3 - x) / 10)); // below the armpit: clearly outside the body
    // above it: how far outside the armhole line (shoulder point to armpit)
    const out = ((P.x - S.x) * (y - S.y) - (P.y - S.y) * (x - S.x)) / seam;
    return Math.max(0, Math.min(1, (out + 2) / 12));
  };
  return (x, y) => {
    const left = x < 200,
      w = sleeveShare(left ? x : 400 - x, y);
    if (!w) return { x, y };
    const s = left ? sides.L : sides.R,
      a = s.a * w,
      k = 1 + (s.k - 1) * w,
      dx = (x - s.px) * k,
      dy = (y - s.py) * k;
    return {
      x: s.px + dx * Math.cos(a) - dy * Math.sin(a),
      y: s.py + dx * Math.sin(a) + dy * Math.cos(a),
    };
  };
}
/**
 * Wider or narrower shoulders than the drawn outline (a tank whose straps sit further out, a dropped shoulder):
 * the top of the garment spreads out from the centre by sh at the shoulder line, fading back to the drawn
 * width at the armpit, so the body below and the hem don't move. Works in garment units.
 */
export function shoulderWarp(pid, sleeve, sh) {
  if (!sh || Math.abs(sh - 1) < 0.005) return null;
  const A = anatomy(pid, sleeve),
    S = A.shoulder,
    P = A.armpit,
    half = 200 - S.x;
  return (x, y) => {
    let t = y <= S.y ? 1 : y >= P.y ? 0 : (P.y - y) / (P.y - S.y);
    t = t * t * (3 - 2 * t);
    if (!t) return { x, y };
    const c = Math.max(-half, Math.min(half, x - 200)); // sleeves past the shoulder move with it
    return { x: x + c * (sh - 1) * t, y };
  };
}
/** Everything a hand-marked fit changes in the outline's shape: the shoulders' width, then the sleeves' turn. */
export function fitWarp(pid, sleeve, mf) {
  const a = armWarp(pid, sleeve, mf.arms),
    w = shoulderWarp(pid, sleeve, mf.sh);
  if (!a && !w) return null;
  return (x, y) => {
    const q = a ? a(x, y) : { x, y },
      r = w ? w(x, y) : { x, y }; // the shoulder spread is measured where the point started
    return { x: q.x + (r.x - x), y: q.y };
  };
}
export const COLOR_KEYS = { '#ffffff': 'white', '#1b1b1f': 'black' };
/** The photo of this product in the given colour, if one was uploaded. */
export const colourPhoto = (url, hex) => {
  const key = COLOR_KEYS[hex],
    v = key && params(url).get(key);
  return v && v.startsWith('/uploads/') ? v : null;
};
/**
 * The colour photo, carrying the main photo's fit (#fit, arms, sl). The colour photos are the same shot in
 * another colour, framed the same, so the outline marked on the main photo fits them too. Without it the
 * placement would be guessed, and a black garment over black trousers hides where the hem is.
 */
export const colourPhotoFitted = (url, hex) => {
  const alt = colourPhoto(url, hex);
  if (!alt) return null;
  const from = params(url),
    keep = new URLSearchParams();
  for (const k of ['fit', 'arms', 'sl', 'sh']) if (from.get(k)) keep.set(k, from.get(k));
  const frag = keep.toString().replace(/%2C/g, ',');
  return frag ? alt + '#' + frag : alt;
};
/** The photo other colours are dyed from: the black one, with the main photo's fit. */
export const dyeSource = (url) => colourPhotoFitted(url, '#1b1b1f');
/**
 * The white photo of the same shot, when there is one: it tells fabric from hair when dyeing the black photo. Dark
 * hair against a black hoodie looks like the hoodie; against the white one it stands out.
 */
export const dyeGuide = (url) => colourPhoto(url, '#ffffff');
export const withColourPhoto = (url, key, path) => {
  const ps = params(url);
  if (path) ps.set(key, path.split('#')[0]);
  else ps.delete(key);
  return build(url, ps);
};

/**
 * Finds the garment in a product photo. Returns the photo-to-garment mapping, a cut-out mask and the
 * garment's colour. A fit marked by hand (see manualFit) decides the placement; the automatic mask is then
 * kept only if it agrees with it.
 */
export function fitPhoto(img, pid, sleeve, url) {
  const auto = detect(img, pid, sleeve),
    mf = manualFit(url);
  if (!mf) return auto;
  // marked by hand against the drawn outline: shoulders = the neckline corners, hem = the outline's bottom.
  // The outline is the one with the photo's own sleeves, so a sleeveless photo still fits a short-sleeve order.
  const sl = pid === 'hoodie' ? 'full' : mf.sl || sleeve,
    A = anatomy(pid, sl),
    body = pathMetrics(pid, sl).body,
    pm = { top: A.n.y0, hem: A.hem, cx: 200, body },
    W = auto.W,
    H = auto.H,
    s = ((mf.hem - mf.top) * H) / (pm.hem - pm.top),
    // the width marked by hand; older fits without one take the width the photo was measured at
    sx = mf.w ? (mf.w * W) / body : auto.ok ? (auto.sx / auto.s) * s : s,
    agrees =
      auto.ok &&
      Math.abs(auto.s / s - 1) < 0.2 &&
      Math.abs(auto.cx - mf.cx * W) < W * 0.08 &&
      Math.abs(auto.top - (auto.pm.top - pm.top) * auto.s - mf.top * H) < H * 0.08;
  return {
    ...auto,
    ok: true,
    manual: true,
    pm,
    s,
    sx,
    warp: fitWarp(pid, sl, mf),
    cx: mf.cx * W,
    top: mf.top * H,
    hemY: mf.hem * H, // the hem marked by hand: dyeing stops here, so dark trousers keep their colour
    mask: agrees ? auto.mask : null,
    color: agrees ? auto.color : null,
    // for dyeing only: what detection found even when it disagrees with the hand-marked fit (dark trousers under a
    // dark hoodie make it think the garment is longer); recolorPhoto keeps to the marked collar and hem anyway
    dyeMask: auto.mask,
    dyeColor: auto.color,
  };
}

function detect(img, pid, sleeve) {
  const W = img.naturalWidth || img.width,
    H = img.naturalHeight || img.height,
    k = AW / W,
    w = AW,
    h = Math.max(2, Math.round(H * k));
  const pm = pathMetrics(pid, sleeve);
  const fallback = () => {
    const s = (W * 0.6) / pm.body;
    return { ok: false, s, sx: s, cx: W / 2, top: H * 0.1, pm, W, H, mask: null, color: null };
  };
  let px;
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    px = g.getImageData(0, 0, w, h).data;
  } catch (_) {
    return fallback(); // the photo is on another server without CORS: no measuring possible
  }
  const bgAt = bgModel(px, w, h);
  // the garment's colour: the most common foreground colour in the middle band of the photo
  // (the garment is the biggest thing there; skin, hair and trousers are smaller)
  const bins = new Map();
  for (let y = Math.round(h * 0.15); y < h * 0.9; y++)
    for (let x = Math.round(w * 0.3); x < w * 0.7; x++) {
      const i = (y * w + x) * 4,
        c = ycc(px[i], px[i + 1], px[i + 2]);
      if (fgdist(c, bgAt(x, y)) < 14) continue;
      const key = Math.round(c[0] / 48) + ',' + Math.round(c[1] / 10) + ',' + Math.round(c[2] / 10);
      const b = bins.get(key) || { n: 0, r: [], g: [], b: [] };
      b.n++;
      b.r.push(px[i]);
      b.g.push(px[i + 1]);
      b.b.push(px[i + 2]);
      bins.set(key, b);
    }
  let top1 = null;
  for (const b of bins.values()) if (!top1 || b.n > top1.n) top1 = b;
  if (!top1) return fallback();
  const rgb = [pct(top1.r, 0.5), pct(top1.g, 0.5), pct(top1.b, 0.5)],
    gc = ycc(...rgb);
  const raw = garmentPixels(px, w, h, bgAt, gc, false);
  // keep the biggest piece in the middle band, then fill its holes (logos, buttons, deep shadows)
  const lab = new Int32Array(w * h),
    m = new Uint8Array(w * h);
  let best = 0,
    bestN = 0,
    id = 0;
  for (let y = Math.round(h * 0.15); y < h * 0.9; y += 2)
    for (let x = Math.round(w * 0.3); x < w * 0.7; x += 2) {
      const s0 = y * w + x;
      if (!raw[s0] || lab[s0]) continue;
      id++;
      let n = 0;
      const st = [s0];
      lab[s0] = id;
      while (st.length) {
        const p = st.pop(),
          px_ = p % w;
        if (px_ > w * 0.4 && px_ < w * 0.6) n++; // the garment fills the middle of the photo; a shadow on the wall doesn't
        for (const q of [px_ > 0 ? p - 1 : -1, px_ < w - 1 ? p + 1 : -1, p - w, p + w])
          if (q >= 0 && q < w * h && raw[q] && !lab[q]) {
            lab[q] = id;
            st.push(q);
          }
      }
      if (n > bestN) {
        bestN = n;
        best = id;
      }
    }
  if (!best) return fallback();
  let area = 0;
  for (let i = 0; i < w * h; i++)
    if (lab[i] === best) {
      m[i] = 1;
      area++;
    }
  if (area < w * h * 0.06) return fallback();
  const outside = new Uint8Array(w * h),
    st2 = [];
  for (let x = 0; x < w; x++) st2.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) st2.push(y * w, y * w + w - 1);
  while (st2.length) {
    const p = st2.pop();
    if (p < 0 || p >= w * h || outside[p] || m[p]) continue;
    outside[p] = 1;
    const x = p % w;
    if (x > 0) st2.push(p - 1);
    if (x < w - 1) st2.push(p + 1);
    st2.push(p - w, p + w);
  }
  for (let i = 0; i < w * h; i++) if (!outside[i]) m[i] = 1;
  const r = measure(m, w, h);
  if (!r || r.body < w * 0.12) return fallback();
  // scale: shoulder-to-hem unless the hem is cut off; never more than the width says (arms can only add width)
  const sW = r.body / k / pm.body,
    sH = (r.hem - r.top) / k / (pm.hem - pm.top),
    s = r.cropped ? sW : Math.min(sH, sW * 1.15),
    // across, the photo's own width: shirts laid flat are often wider for their length than the 3D shape
    sx = Math.max(s * 0.85, Math.min(s * 1.6, sW));
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const mg = mask.getContext('2d'),
    md = mg.createImageData(w, h);
  for (let i = 0; i < w * h; i++) md.data[i * 4 + 3] = m[i] ? 255 : 0;
  mg.putImageData(md, 0, 0);
  return {
    ok: true,
    s,
    sx,
    cx: r.cx / k,
    top: r.top / k,
    pm,
    W,
    H,
    mask,
    color: rgb,
    gc,
    bgAt: null,
  };
}

/* ---------- recolouring the photo ---------- */

const toLin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) =>
  Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055));
const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * The product photo with the garment dyed another colour. Folds, seams and shadows come from the photo's
 * own light, measured against the garment's average brightness, so the new colour looks like real fabric.
 */
export function recolorPhoto(img, f, hex, guide = null) {
  if (f && f.manual && !f.mask && f.dyeMask) f = { ...f, mask: f.dyeMask, color: f.dyeColor };
  if (!f || !f.ok || !f.color) return null;
  const target = hexRgb(hex),
    src = f.color;
  if (Math.hypot(target[0] - src[0], target[1] - src[1], target[2] - src[2]) < 40) return null; // already that colour
  const W = f.W,
    H = f.H,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H),
    p = id.data;
  // a sharp mask at full size: the coarse mask, grown a little, then each pixel tested on its own colour
  const mc = document.createElement('canvas');
  mc.width = W;
  mc.height = H;
  const mg = mc.getContext('2d', { willReadFrequently: true });
  mg.filter = 'blur(' + Math.max(1, W / 320) * 2 + 'px)';
  mg.drawImage(f.mask, 0, 0, W, H);
  const coarse = mg.getImageData(0, 0, W, H).data;
  // the white photo, when given: fabric there is light and grey; hair, skin and trousers are not
  let gd = null;
  if (guide) {
    const gc = document.createElement('canvas');
    gc.width = W;
    gc.height = H;
    const gg = gc.getContext('2d', { willReadFrequently: true });
    gg.drawImage(guide, 0, 0, W, H);
    gd = gg.getImageData(0, 0, W, H).data;
  }
  const cloth = (i) => {
    if (!gd) return 1;
    const r = gd[i],
      gr = gd[i + 1],
      b = gd[i + 2],
      l = 0.299 * r + 0.587 * gr + 0.114 * b,
      chroma = Math.max(r, gr, b) - Math.min(r, gr, b);
    return Math.min(1, Math.max(0, (l - 92) / 28)) * Math.min(1, Math.max(0, (36 - chroma) / 12));
  };
  const bgAt = bgModel(p, W, H),
    alpha = new Float32Array(W * H),
    // with a fit marked by hand, only between the collar and the hem: hair and trousers the colour of the shirt stay
    // (with the white photo as a guide, hair is told apart anyway, so a hood above the collar is dyed too)
    y0 = f.manual && !gd ? Math.max(0, Math.floor(f.top - H * 0.035)) : 0,
    y1 = f.manual && f.hemY ? Math.min(H, Math.ceil(f.hemY + H * 0.012)) : H;
  let ySum = 0,
    yN = 0;
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (coarse[k * 4 + 3] < 20) continue;
      const i = k * 4,
        cc = ycc(p[i], p[i + 1], p[i + 2]);
      const bd = fgdist(cc, bgAt(x, y));
      // soft at the edges: fades out as the pixel looks more like background or less like the garment
      const hue = Math.hypot(cc[1] - f.gc[1], cc[2] - f.gc[2]),
        dy = Math.abs(cc[0] - f.gc[0]);
      // well inside the shirt only the colour test applies (skin and trousers stay as they are); at the edge the
      // backdrop test fades it out. Without this split, a white shirt on a light backdrop kept a pale rim when dyed.
      const firm = coarse[i + 3] >= 250,
        a =
          Math.min(1, Math.max(0, (26 - hue) / 8)) *
          Math.min(1, Math.max(0, (70 - dy) / 14)) *
          (firm
            ? Math.min(1, Math.max(0, (bd - 1) / 4))
            : Math.min(1, Math.max(0, (bd - 7) / 8)) * (coarse[i + 3] / 255)) *
          cloth(i);
      alpha[k] = a;
      if (a > 0.95) {
        ySum += 0.2126 * toLin(p[i]) + 0.7152 * toLin(p[i + 1]) + 0.0722 * toLin(p[i + 2]);
        yN++;
      }
    }
  if (!yN) return null;
  const yRef = ySum / yN,
    tl = target.map(toLin),
    srcL = 0.2126 * toLin(src[0]) + 0.7152 * toLin(src[1]) + 0.0722 * toLin(src[2]),
    tgtL = 0.2126 * tl[0] + 0.7152 * tl[1] + 0.0722 * tl[2];
  // light fabric shows folds gently, dark fabric shows them as stronger highlights
  const gain = tgtL < srcL ? 1.25 : 0.8;
  for (let k = 0; k < W * H; k++) {
    const a = alpha[k];
    if (!a) continue;
    const i = k * 4,
      yv = 0.2126 * toLin(p[i]) + 0.7152 * toLin(p[i + 1]) + 0.0722 * toLin(p[i + 2]),
      sh = Math.max(0.2, Math.min(gain > 1 ? 1.7 : 2.2, Math.pow(yv / yRef, gain))); // no bright streaks on dark fabric
    for (let ch = 0; ch < 3; ch++)
      p[i + ch] = Math.round(p[i + ch] * (1 - a) + toSrgb(Math.min(1, tl[ch] * sh)) * a);
  }
  g.putImageData(id, 0, 0);
  c.naturalWidth = W;
  c.naturalHeight = H;
  return c;
}

/** Garment units → photo pixels, and back. Across and down have their own scales (sx and s). */
const sxOf = (f) => f.sx || f.s;
export const toPhoto = (f, x, y) => {
  const p = f.warp ? f.warp(x, y) : { x, y };
  return { X: f.cx + (p.x - f.pm.cx) * sxOf(f), Y: f.top + (p.y - f.pm.top) * f.s };
};
export const fromPhoto = (f, X, Y) => {
  const t = { x: f.pm.cx + (X - f.cx) / sxOf(f), y: f.pm.top + (Y - f.top) / f.s };
  if (!f.warp) return t;
  // undo the sleeve turn: step toward the garment point whose turned position is the one under the pointer
  let g = { ...t };
  for (let i = 0; i < 12; i++) {
    const w = f.warp(g.x, g.y);
    g = { x: g.x + (t.x - w.x), y: g.y + (t.y - w.y) };
  }
  return g;
};
/** Pictures keep their shape: they scale by the average of the two scales. */
const picScale = (f) => Math.sqrt(f.s * sxOf(f));
/** Where a placement lands on the photo, in % of the photo, as stored with the order. */
export const photoPercent = (f, x, y) => {
  const p = toPhoto(f, x, y);
  return { px: (p.X / f.W) * 100, py: (p.Y / f.H) * 100 };
};

/** Paints the picture onto the photo: wrapped round the body, shaded by the photo's folds, cut to the garment. */
const loadImg = (src) =>
  new Promise((ok) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  });

/**
 * One side of the garment as the customer will get it: the product photo in the chosen colour (a real colour photo
 * if there is one, otherwise dyed) with the pictures on it. Returns a canvas, or null without a usable photo.
 */
export async function photoMockup({ photo, pid, sleeve, color, layers }) {
  if (!photo) return null;
  const alt = color && colourPhotoFitted(photo, color),
    dye = !alt && color && dyeSource(photo), // other colours are dyed from the black photo
    url = alt || dye || photo,
    img = await loadImg(imgSrc(url).split('#')[0]);
  if (!img) return null;
  const gsrc = dye && dyeGuide(photo),
    guide = gsrc ? await loadImg(imgSrc(gsrc)) : null;
  const sl = pid === 'hoodie' ? 'full' : sleeve,
    f = fitPhoto(img, pid, sl, url),
    shown = !alt && color ? recolorPhoto(img, f, color, guide) || img : img,
    imgs = {};
  for (const l of layers) if (l.src && !imgs[l.src]) imgs[l.src] = await loadImg(l.src);
  const c = document.createElement('canvas');
  paintPhoto(
    c,
    shown,
    layers.map((d) => ({ d, img: imgs[d.src] })),
    f
  );
  return c;
}

/** Paints the photo and each layer on it, bottom to top. Returns each drawn layer's box, for dragging. */
function paintPhoto(canvas, photo, layers, f) {
  const W = f.W,
    H = f.H;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(photo, 0, 0, W, H);
  const boxes = [];
  for (const { d, img } of layers) {
    const b = img && paintLayer(g, photo, img, d, f);
    if (b) boxes.push({ ...b, id: d.id, d });
  }
  return boxes;
}

function paintLayer(g, photo, dimg, d, f) {
  const W = f.W,
    H = f.H;
  const { w, h } = designBox(dimg, d.size),
    dw = Math.max(2, Math.round(w * picScale(f))),
    dh = Math.max(2, Math.round(h * picScale(f))),
    c = toPhoto(f, d.x, d.y),
    x0 = Math.round(c.X - dw / 2),
    y0 = Math.round(c.Y - dh / 2);
  const emb = d.mode === 'embroidery',
    src = emb ? embroider(dimg, dw, dh) : dimg;
  // wrap: the body is close to a cylinder, so the picture is squeezed toward the sides
  const L = document.createElement('canvas');
  L.width = W;
  L.height = H;
  const lg = L.getContext('2d', { willReadFrequently: true }),
    R = (f.pm.body * sxOf(f)) / 2 / 1.05,
    strips = Math.min(dw, 120),
    sw = src.width / strips;
  for (let i = 0; i < strips; i++) {
    const u0 = x0 + (i * dw) / strips - c.X + (c.X - f.cx),
      u1 = u0 + dw / strips,
      onBody = Math.abs(c.X - f.cx) < R * 1.1;
    const map = (u) =>
      onBody ? f.cx + R * Math.sin(Math.max(-1.45, Math.min(1.45, u / R))) : f.cx + u;
    const a = map(u0),
      b = map(u1);
    lg.drawImage(src, i * sw, 0, sw + 0.6, src.height, a, y0, Math.max(0.5, b - a + 0.6), dh);
  }
  const ix = Math.max(0, x0 - 4),
    iy = Math.max(0, y0 - 4),
    ex = Math.min(W, x0 + dw + 4),
    ey = Math.min(H, y0 + dh + 4);
  if (ex <= ix || ey <= iy) return null;
  // shading: the photo's brightness, relative to the area around, lights the ink
  // read the photo's light through a soft blur, so fabric grain and old prints don't speckle the ink
  let bg;
  try {
    const B = document.createElement('canvas');
    B.width = ex - ix;
    B.height = ey - iy;
    const bgc = B.getContext('2d', { willReadFrequently: true });
    bgc.filter = 'blur(' + Math.max(1.5, dw / 45) + 'px)';
    bgc.drawImage(photo, ix, iy, ex - ix, ey - iy, 0, 0, ex - ix, ey - iy);
    bg = bgc.getImageData(0, 0, ex - ix, ey - iy);
  } catch (_) {
    bg = null;
  }
  const ld = lg.getImageData(ix, iy, ex - ix, ey - iy),
    lp = ld.data;
  if (bg) {
    const bp = bg.data;
    let sum = 0,
      cnt = 0;
    for (let i = 0; i < bp.length; i += 16) {
      const l = 0.299 * bp[i] + 0.587 * bp[i + 1] + 0.114 * bp[i + 2];
      sum += l;
      cnt++;
    }
    const ref = Math.max(6, sum / cnt),
      calm = Math.min(1, ref / 90); // on dark fabric the folds are faint, so they shade the ink less
    for (let i = 0; i < lp.length; i += 4) {
      if (!lp[i + 3]) continue;
      const l = 0.299 * bp[i] + 0.587 * bp[i + 1] + 0.114 * bp[i + 2],
        fct = Math.max(0.62, Math.min(1.25, 1 + (l / ref - 1) * (emb ? 0.4 : 0.75) * calm));
      lp[i] = Math.min(255, lp[i] * fct);
      lp[i + 1] = Math.min(255, lp[i + 1] * fct);
      lp[i + 2] = Math.min(255, lp[i + 2] * fct);
      if (!emb) lp[i + 3] *= 0.95;
    }
  }
  lg.clearRect(0, 0, W, H);
  lg.putImageData(ld, ix, iy);
  if (f.mask) {
    // keep the ink on the fabric: not on skin, the collar opening or the background
    lg.save();
    lg.globalCompositeOperation = 'destination-in';
    lg.imageSmoothingEnabled = true;
    lg.filter = 'blur(' + Math.max(0.5, W / 900) + 'px)';
    lg.drawImage(f.mask, 0, 0, W, H);
    lg.restore();
  }
  g.save();
  if (emb) {
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = Math.max(2, dw / 70);
    g.shadowOffsetY = Math.max(1, dw / 140);
  }
  g.drawImage(L, 0, 0);
  g.restore();
  return { x0, y0, dw, dh };
}

export default function PhotoStage(props) {
  // a photo taken in the chosen colour beats a dyed one
  const alt = props.color && colourPhotoFitted(props.photo, props.color);
  if (alt) return <PhotoView {...props} key={alt} photo={imgSrc(alt)} color={null} />;
  // other colours (beige, navy…) are dyed from the black photo when there is one: a dark shirt stands apart from
  // the light backdrop, so the whole shirt is found (a white one blends into it at the shaded sleeve)
  const src = props.color && dyeSource(props.photo),
    guide = src && dyeGuide(props.photo);
  return src ? (
    <PhotoView {...props} key={src} photo={imgSrc(src)} guide={guide ? imgSrc(guide) : null} />
  ) : (
    <PhotoView {...props} />
  );
}

function PhotoView({
  photo,
  name,
  design,
  pid = 'tee',
  sleeve = 'short',
  onMove,
  onPick,
  onFit,
  color,
  guide = null,
  className = '',
}) {
  const cv = useRef(null),
    drag = useRef(null),
    box = useRef(null);
  const [gimg, setGimg] = useState(null); // the white photo, guiding the dye
  useEffect(() => {
    setGimg(null);
    if (!guide) return;
    let live = true;
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => live && setGimg(im);
    im.onerror = () => live && setGimg(false); // no guide: dye as before
    im.src = guide;
    return () => (live = false);
  }, [guide]);
  const [img, setImg] = useState(null),
    [dimg, setDimg] = useState(null),
    [fit, setFit] = useState(null),
    [broken, setBroken] = useState(false);
  // one design or a list of layers, bottom to top
  const layers = !design ? [] : Array.isArray(design) ? design : [{ id: 'one', ...design }],
    srcs = [...new Set(layers.map((l) => l.src).filter(Boolean))],
    srcKey = srcs.map((x) => x.length + x.slice(-24)).join(','),
    layerKey = layers
      .map((l) => [l.id, l.x, l.y, l.size, l.mode, l.src && l.src.length].join('|'))
      .join(';');
  const sl = pid === 'hoodie' ? 'full' : sleeve;
  useEffect(() => {
    setBroken(false);
    setImg(null);
    const im = new Image();
    im.crossOrigin = 'anonymous';
    // phone photos can be 4000 px wide: preview at most 1400 px, which is sharper than any screen shows it
    im.onload = () => {
      const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
      if (k === 1) return setImg(im);
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k);
      c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      c.naturalWidth = c.width;
      c.naturalHeight = c.height;
      setImg(c);
    };
    im.onerror = () => setBroken(true);
    im.src = photo;
  }, [photo]);
  useEffect(() => {
    if (!img) return;
    const f = fitPhoto(img, pid, sl, photo);
    setFit(f);
    if (onFit) onFit(f);
  }, [img, pid, sl, photo]);
  useEffect(() => {
    let live = true;
    setDimg((m) => {
      const keep = {};
      srcs.forEach((x) => m && m[x] && (keep[x] = m[x]));
      return keep;
    });
    srcs.forEach((x) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => live && setDimg((m) => (m && m[x] ? m : { ...m, [x]: im }));
      im.src = x;
    });
    return () => (live = false);
  }, [srcKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // the photo dyed in the chosen colour, made once per colour
  const shown = (() => {
    if (!img || !fit || !color) return img;
    if (guide && gimg === null) return null; // wait for the guide: a second, better dye would flicker
    const cache = fit.dyed || (fit.dyed = {}); // a new photo brings a new fit, and so a fresh cache
    const key = color + (gimg ? '+g' : '');
    if (!(key in cache)) cache[key] = recolorPhoto(img, fit, color, gimg || null);
    return cache[key] || img;
  })();
  useEffect(() => {
    if (shown && fit && cv.current)
      box.current = paintPhoto(
        cv.current,
        shown,
        layers.map((d) => ({ d, img: dimg && dimg[d.src] })),
        fit
      );
  }, [shown, fit, dimg, layerKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e) => {
    const r = cv.current.getBoundingClientRect();
    return {
      X: ((e.clientX - r.left) / r.width) * fit.W,
      Y: ((e.clientY - r.top) / r.height) * fit.H,
    };
  };
  /** The top layer under the pointer. */
  const over = (p) => {
    const bs = box.current || [];
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i];
      if (p.X > b.x0 - 6 && p.X < b.x0 + b.dw + 6 && p.Y > b.y0 - 6 && p.Y < b.y0 + b.dh + 6)
        return b;
    }
    return null;
  };
  const down = (e) => {
    if (!onMove || !layers.length || !fit) return;
    const p = at(e),
      b = over(p);
    if (!b) return;
    const g = fromPhoto(fit, p.X, p.Y);
    drag.current = { x: b.d.x - g.x, y: b.d.y - g.y, id: b.id };
    if (onPick) onPick(b.id);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* some browsers refuse to capture; dragging still works while the pointer stays on the photo */
    }
    e.currentTarget.style.cursor = 'grabbing';
    e.preventDefault();
  };
  const move = (e) => {
    if (!fit) return;
    const p = at(e);
    if (!drag.current) {
      if (onMove) e.currentTarget.style.cursor = over(p) ? 'grab' : 'default';
      return;
    }
    const g = fromPhoto(fit, p.X, p.Y);
    onMove(
      Math.max(8, Math.min(392, g.x + drag.current.x)),
      Math.max(8, Math.min(432, g.y + drag.current.y)),
      drag.current.id
    );
  };
  const up = (e) => {
    drag.current = null;
    e.currentTarget.style.cursor = onMove ? 'grab' : 'default';
  };
  if (broken)
    return (
      <div className={'photobox ' + className}>
        <p className="hint">The product photo could not be loaded.</p>
      </div>
    );
  return (
    <div className={'photobox ' + className}>
      <canvas
        ref={cv}
        role="img"
        aria-label={name}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{ touchAction: onMove ? 'none' : 'auto' }}
      />
    </div>
  );
}

/**
 * Admin tool: line the shirt outline up with a product photo by dragging the shoulder line, the hem line
 * and the centre line. The result is saved in the photo's address (see withFit).
 */
const NO_ARMS = { L: { a: 0, k: 1 }, R: { a: 0, k: 1 } };
/** The middle of a sleeve's cuff, left (viewer's) or right, in garment units. */
const cuffOf = (A, k) => {
  const x = (A.cuff[0].x + A.cuff[1].x) / 2,
    y = (A.cuff[0].y + A.cuff[1].y) / 2;
  return k === 'L' ? { x, y } : { x: 400 - x, y };
};
/** Extra points along long straight edges, so a turned sleeve bends smoothly at the armhole. */
const densify = (pts) => {
  const out = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length],
      n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 8));
    for (let j = 0; j < n; j++)
      out.push({ x: p.x + ((q.x - p.x) * j) / n, y: p.y + ((q.y - p.y) * j) / n });
  });
  return out;
};

export function PhotoFitter({ photo, pid, sleeve = 'short', onChange }) {
  const cv = useRef(null),
    drag = useRef(null);
  const [img, setImg] = useState(null),
    [mf, setMf] = useState(null);
  const styles = SLEEVE_STYLES(pid),
    // a shape made in one sleeve style only (the hoodie, the crop tank) is always fitted in that style
    sl = styles.length === 1 ? styles[0] : (mf && mf.sl) || (manualFit(photo) || {}).sl || sleeve;
  useEffect(() => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      setImg(im);
      const given = manualFit(photo);
      if (given) return setMf({ ...given, arms: given.arms || NO_ARMS });
      const sl = styles.length === 1 ? styles[0] : sleeve;
      const f = fitPhoto(im, pid, sl); // start from the automatic guess
      setMf({
        cx: f.cx / f.W,
        top: f.top / f.H,
        hem: (f.top + (f.pm.hem - f.pm.top) * f.s) / f.H,
        w: (f.pm.body * (f.sx || f.s)) / f.W,
        arms: NO_ARMS,
      });
    };
    im.src = photo.split('#')[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.split('#')[0], pid]);
  useEffect(() => {
    if (!img || !mf || !cv.current) return;
    const W = 360,
      H = Math.round((W * img.naturalHeight) / img.naturalWidth),
      c = cv.current;
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, W, H);
    const A = anatomy(pid, sl),
      body = pathMetrics(pid, sl).body,
      pm = { top: A.n.y0, hem: A.hem },
      s = ((mf.hem - mf.top) * H) / (pm.hem - pm.top),
      sx = mf.w ? (mf.w * W) / body : s;
    // the 3D shirt's outline, laid over the photo with this fit, sleeves turned as set
    const warp = fitWarp(pid, sl, mf),
      at = (p) => {
        const q = warp ? warp(p.x, p.y) : p;
        return [mf.cx * W + (q.x - 200) * sx, mf.top * H + (q.y - pm.top) * s];
      },
      pts = densify(pointsOf(filledPath(A.d)));
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p))));
    g.closePath();
    g.fillStyle = 'rgba(243, 214, 75, 0.25)';
    g.strokeStyle = '#d9b52a';
    g.lineWidth = 2;
    g.fill();
    g.stroke();
    // the polo's collar, as a guide only (it moves nothing): two flaps over the neckline, the placket below
    if (pid === 'polo') {
      // on a real polo the flaps meet at the bottom of the neckline and their points end just below it
      const n = A.n,
        low = (n.y0 + n.qy) / 2, // the neckline's lowest point
        flap = (m) => {
          const f = (x, y) => at({ x: m ? 400 - x : x, y });
          return [
            f(n.x0, n.y0),
            f(n.x0 + 4, n.y0 + 16),
            f(184, low + 7),
            f(200, low),
            f(200, n.y0 - 6),
          ];
        };
      g.lineWidth = 2;
      g.strokeStyle = '#d9b52a';
      g.fillStyle = 'rgba(243, 214, 75, 0.35)';
      for (const m of [false, true]) {
        g.beginPath();
        flap(m).forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
        g.closePath();
        g.fill();
        g.stroke();
      }
      g.beginPath();
      [
        [192, low + 2],
        [192, 166],
        [208, 166],
        [208, low + 2],
      ].forEach(([x, y], i) => (i ? g.lineTo(...at({ x, y })) : g.moveTo(...at({ x, y }))));
      g.stroke();
    }
    // a handle on each cuff: drag it to turn and stretch that sleeve (sleeveless: nothing to turn)
    if (!A.bare)
      for (const k of ['L', 'R']) {
        const [hx, hy] = at(cuffOf(A, k));
        g.beginPath();
        g.arc(hx, hy, 7, 0, Math.PI * 2);
        g.fillStyle = '#f3d64b';
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = '#1d2357';
        g.stroke();
      }
    // a handle on each shoulder point: drag it out or in to widen or narrow the shoulders
    for (const m of [false, true]) {
      const [hx, hy] = at(m ? mirror(A.shoulder) : A.shoulder);
      g.beginPath();
      g.arc(hx, hy, 7, 0, Math.PI * 2);
      g.fillStyle = '#ffffff';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#1d2357';
      g.stroke();
    }
    const line = (x0, y0, x1, y1, col, label) => {
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.setLineDash([6, 4]);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = col;
      g.font = '600 12px system-ui';
      g.fillText(label, Math.min(x0, x1) + 6, Math.min(y0, y1) + 14);
    };
    line(0, mf.top * H, W, mf.top * H, '#1d2357', 'Shoulders');
    line(0, mf.hem * H, W, mf.hem * H, '#b3261e', 'Hem');
    line(mf.cx * W, 0, mf.cx * W, H, '#1f7a47', 'Centre');
    const half = ((mf.w || (body * s) / W) * W) / 2,
      y0 = mf.top * H + (mf.hem - mf.top) * H * 0.3,
      y1 = mf.top * H + (mf.hem - mf.top) * H * 0.8;
    line(mf.cx * W - half, y0, mf.cx * W - half, y1, '#7a3fb0', 'Sides');
    line(mf.cx * W + half, y0, mf.cx * W + half, y1, '#7a3fb0', '');
  }, [img, mf, pid, sl]);
  const pos = (e) => {
    const r = cv.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  /** Canvas fraction → garment units, with this fit but before any sleeve turn. */
  const units = (p) => {
    const W = cv.current.width,
      H = cv.current.height,
      A = anatomy(pid, sl),
      body = pathMetrics(pid, sl).body,
      s = ((mf.hem - mf.top) * H) / (A.hem - A.n.y0),
      sx = mf.w ? (mf.w * W) / body : s;
    return {
      x: 200 + (p.x * W - mf.cx * W) / sx,
      y: A.n.y0 + (p.y * H - mf.top * H) / s,
      s,
      sx,
      W,
      H,
      A,
    };
  };
  const cuffHit = (p) => {
    if (anatomy(pid, sl).bare) return null;
    const u = units(p),
      warp = fitWarp(pid, sl, mf);
    for (const k of ['L', 'R']) {
      const c = cuffOf(u.A, k),
        q = warp ? warp(c.x, c.y) : c;
      if (Math.hypot((q.x - u.x) * u.sx, (q.y - u.y) * u.s) < 14) return k;
    }
    return null;
  };
  /** The shoulder handle under the pointer, if any. */
  const shoulderHit = (p) => {
    const u = units(p),
      warp = fitWarp(pid, sl, mf),
      S = u.A.shoulder;
    return [S, mirror(S)].some((c) => {
      const q = warp ? warp(c.x, c.y) : c;
      return Math.hypot((q.x - u.x) * u.sx, (q.y - u.y) * u.s) < 14;
    });
  };
  const down = (e) => {
    if (!mf) return;
    if (shoulderHit(pos(e))) {
      drag.current = 'sh';
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const ck = cuffHit(pos(e));
    if (ck) {
      drag.current = 'arm' + ck;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const p = pos(e),
      bodyW = mf.w || 0.4,
      inBody = p.y > mf.top + (mf.hem - mf.top) * 0.25 && p.y < mf.hem - (mf.hem - mf.top) * 0.15,
      d = [
        ['top', Math.abs(p.y - mf.top)],
        ['hem', Math.abs(p.y - mf.hem)],
        ['cx', Math.abs(p.x - mf.cx) * 0.8],
        ['w', inBody ? Math.abs(Math.abs(p.x - mf.cx) - bodyW / 2) * 0.8 : 1],
      ].sort((a, b) => a[1] - b[1])[0];
    if (d[1] > 0.06) return;
    drag.current = d[0];
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drag.current) return;
    const p = pos(e),
      k = drag.current;
    if (k === 'sh') {
      // the shoulder point follows the pointer sideways: its distance from the centre sets the width
      const u = units(p),
        half = 200 - u.A.shoulder.x,
        v = Math.abs(u.x - 200) / half;
      setMf((m) => ({ ...m, sh: Math.max(0.6, Math.min(1.6, v)) }));
      return;
    }
    if (k.startsWith('arm')) {
      // the sleeve turns to point at the pointer and stretches to reach it, measured from the shoulder point
      const side = k.slice(3),
        u = units(p),
        A = u.A,
        c = cuffOf(A, 'L'),
        sh = A.shoulder,
        tx = side === 'L' ? u.x : 400 - u.x, // the right sleeve is worked out as its mirror image
        a0 = Math.atan2(c.y - sh.y, c.x - sh.x),
        a1 = Math.atan2(u.y - sh.y, tx - sh.x),
        len = Math.hypot(tx - sh.x, u.y - sh.y) / Math.hypot(c.x - sh.x, c.y - sh.y);
      let deg = ((a1 - a0) * 180) / Math.PI;
      deg = ((deg + 540) % 360) - 180;
      setMf((m) => ({
        ...m,
        arms: {
          ...m.arms,
          [side]: { a: Math.max(-80, Math.min(80, deg)), k: Math.max(0.5, Math.min(1.8, len)) },
        },
      }));
      return;
    }
    setMf((m) => {
      // the side lines move together, mirrored around the centre
      const v = k === 'w' ? Math.abs(p.x - m.cx) * 2 : k === 'cx' ? p.x : p.y;
      return { ...m, [k]: Math.max(k === 'w' ? 0.05 : 0, Math.min(1, v)) };
    });
  };
  const up = () => {
    if (drag.current && mf) onChange(withFit(photo, mf));
    drag.current = null;
  };
  if (!img) return null;
  return (
    <div className="fitter">
      <canvas
        ref={cv}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{ touchAction: 'none', cursor: 'ns-resize' }}
        aria-label="Drag the shoulder, hem, centre and side lines until the yellow outline sits on the shirt"
      />
      {styles.length > 1 && (
        <div className="seg sm" role="group" aria-label="Sleeves in this photo">
          {styles.map((k) => (
            <button
              key={k}
              type="button"
              className={sl === k ? 'on' : ''}
              aria-pressed={sl === k}
              onClick={() => {
                if (!mf) return;
                const next = { ...mf, sl: k, arms: NO_ARMS };
                setMf(next);
                onChange(withFit(photo, next));
              }}
            >
              {SLEEVE_NAMES[k]}
            </button>
          ))}
        </div>
      )}
      <p className="cap">
        Pick the sleeves the shirt in the photo has, then drag the lines until the yellow outline
        sits on the shirt: Shoulders on the shoulder seam, Hem on the bottom edge, Sides on the
        body’s edges below the arms. Drag the white dot on either shoulder to make the shoulders
        wider or narrower. Then drag the yellow dot on each cuff to line the sleeve up with the arm.
        Pictures then land on the photo where they sit on the 3D shirt.
      </p>
      {mf && (mf.arms.L.a || mf.arms.R.a || mf.arms.L.k !== 1 || mf.arms.R.k !== 1) ? (
        <button
          type="button"
          className="textbtn"
          onClick={() => {
            const next = { ...mf, arms: NO_ARMS };
            setMf(next);
            onChange(withFit(photo, next));
          }}
        >
          Reset the sleeves
        </button>
      ) : null}
      {mf && Math.abs((mf.sh || 1) - 1) > 0.005 ? (
        <button
          type="button"
          className="textbtn"
          onClick={() => {
            const next = { ...mf, sh: 1 };
            setMf(next);
            onChange(withFit(photo, next));
          }}
        >
          Reset the shoulders
        </button>
      ) : null}
    </div>
  );
}
