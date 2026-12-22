import { useEffect, useRef, useState } from 'react';
import { anatomy, designBox, embroider, filledPath } from './garment';

/*
 * The product photo preview.
 *
 * The photo is measured once: we find the garment in it (flood fill from the chest), read where its
 * shoulders sit and how wide the body is, and compare that with the same measurements on the
 * garment outline. That gives one scale and one anchor, so a picture placed at garment x/y lands on
 * the same spot of the real shirt, at the same size, as on the 3D shirt.
 */

const AW = 220; // analysis width in pixels

const dist2 = (p, i, c) => (p[i] - c[0]) ** 2 + (p[i + 1] - c[1]) ** 2 + (p[i + 2] - c[2]) ** 2;

/** Width of the run of garment cells that contains column cx in row y, or 0. */
function runAt(m, w, y, cx) {
  if (!m[y * w + cx]) return [0, cx, cx];
  let a = cx,
    b = cx;
  while (a > 0 && m[y * w + a - 1]) a--;
  while (b < w - 1 && m[y * w + b + 1]) b++;
  return [b - a + 1, a, b];
}
const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0;
};
/** Shoulder line, body width and centre of a mask. */
function measure(m, w, h) {
  let maxCount = 0;
  const counts = [];
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = 0; x < w; x++) c += m[y * w + x];
    counts.push(c);
    maxCount = Math.max(maxCount, c);
  }
  let first = -1,
    last = -1;
  for (let y = 0; y < h; y++)
    if (counts[y] > maxCount * 0.05) (first < 0 && (first = y), (last = y));
  if (first < 0) return null;
  // the centre column: average of the mask's middle
  let sx = 0,
    sn = 0;
  for (let y = first; y <= last; y++)
    for (let x = 0; x < w; x++)
      if (m[y * w + x]) {
        sx += x;
        sn++;
      }
  const cx = Math.round(sx / sn);
  const span = last - first,
    widths = [],
    centres = [];
  for (let y = Math.round(first + span * 0.35); y <= Math.round(first + span * 0.85); y++) {
    const [wd, a, b] = runAt(m, w, y, cx);
    if (wd) {
      widths.push(wd);
      centres.push((a + b) / 2);
    }
  }
  const body = pct(widths, 0.2);
  if (!body) return null;
  let top = first;
  for (let y = first; y <= last; y++)
    if (counts[y] >= body * 0.5) {
      top = y;
      break;
    }
  return { body, top, cx: pct(centres, 0.5), first, last };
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
  return (pathMetricsCache[key] = { body: r.body * 2, top: r.top * 2, cx: 200 });
}

/** Finds the garment in a product photo. Returns the photo-to-garment mapping and a cut-out mask. */
export function fitPhoto(img, pid, sleeve) {
  const W = img.naturalWidth,
    H = img.naturalHeight,
    k = AW / W,
    w = AW,
    h = Math.max(2, Math.round(H * k));
  const pm = pathMetrics(pid, sleeve);
  const fallback = () => {
    const s = (W * 0.6) / pm.body;
    return { ok: false, s, cx: W / 2, top: H * 0.1, pm, W, H, mask: null };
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
  const tryFrom = (sx, sy) => {
    // seed colour: the average of a small patch
    const c = [0, 0, 0];
    let n = 0;
    for (let y = sy - 3; y <= sy + 3; y++)
      for (let x = sx - 3; x <= sx + 3; x++) {
        const i = (y * w + x) * 4;
        c[0] += px[i];
        c[1] += px[i + 1];
        c[2] += px[i + 2];
        n++;
      }
    c[0] /= n;
    c[1] /= n;
    c[2] /= n;
    const m = new Uint8Array(w * h),
      st = [sy * w + sx];
    m[sy * w + sx] = 1;
    let area = 1;
    while (st.length) {
      const p = st.pop(),
        x = p % w,
        y = (p / w) | 0;
      for (const q of [x > 0 && p - 1, x < w - 1 && p + 1, y > 0 && p - w, y < h - 1 && p + w]) {
        if (q === false || m[q]) continue;
        // follows gentle changes (folds, shadows) but stops at skin, background and hard edges
        if (
          dist2(px, q * 4, [px[p * 4], px[p * 4 + 1], px[p * 4 + 2]]) < 26 * 26 &&
          dist2(px, q * 4, c) < 95 * 95
        ) {
          m[q] = 1;
          area++;
          st.push(q);
        }
      }
    }
    return { m, area };
  };
  let best = null;
  for (const fy of [0.5, 0.42, 0.6, 0.35]) {
    const r = tryFrom(Math.round(w / 2), Math.round(h * fy)),
      share = r.area / (w * h);
    if (share > 0.08 && share < 0.8 && (!best || r.area > best.area)) best = r;
  }
  if (!best) return fallback();
  // close little holes (logos, shadows) so the mask is solid
  const m = best.m,
    m2 = m.slice();
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!m[i] && m[i - 1] + m[i + 1] + m[i - w] + m[i + w] >= 3) m2[i] = 1;
    }
  const r = measure(m2, w, h);
  if (!r || r.body < w * 0.15) return fallback();
  const s = r.body / k / pm.body; // photo pixels per garment unit
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const mg = mask.getContext('2d'),
    md = mg.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    md.data[i * 4 + 3] = m2[i] ? 255 : 0;
  }
  mg.putImageData(md, 0, 0);
  return { ok: true, s, cx: r.cx / k, top: r.top / k, pm, W, H, mask };
}
/** Garment units → photo pixels, and back. */
export const toPhoto = (f, x, y) => ({
  X: f.cx + (x - f.pm.cx) * f.s,
  Y: f.top + (y - f.pm.top) * f.s,
});
export const fromPhoto = (f, X, Y) => ({
  x: f.pm.cx + (X - f.cx) / f.s,
  y: f.pm.top + (Y - f.top) / f.s,
});
/** Where a placement lands on the photo, in % of the photo, as stored with the order. */
export const photoPercent = (f, x, y) => {
  const p = toPhoto(f, x, y);
  return { px: (p.X / f.W) * 100, py: (p.Y / f.H) * 100 };
};

/** Paints the picture onto the photo: wrapped round the body, shaded by the photo's folds, cut to the garment. */
function paintPhoto(canvas, photo, dimg, d, f) {
  const W = f.W,
    H = f.H;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(photo, 0, 0, W, H);
  if (!dimg || !d) return null;
  const { w, h } = designBox(dimg, d.size),
    dw = Math.max(2, Math.round(w * f.s)),
    dh = Math.max(2, Math.round(h * f.s)),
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
    R = (f.pm.body * f.s) / 2 / 1.05,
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

export default function PhotoStage({
  photo,
  name,
  design,
  pid = 'tee',
  sleeve = 'short',
  onMove,
  onFit,
  className = '',
}) {
  const cv = useRef(null),
    drag = useRef(null),
    box = useRef(null);
  const [img, setImg] = useState(null),
    [dimg, setDimg] = useState(null),
    [fit, setFit] = useState(null),
    [broken, setBroken] = useState(false),
    src = design && design.src;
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
    const f = fitPhoto(img, pid, sl);
    setFit(f);
    if (onFit) onFit(f);
  }, [img, pid, sl]);
  useEffect(() => {
    if (!src) {
      setDimg(null);
      return;
    }
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => setDimg(im);
    im.src = src;
  }, [src]);
  useEffect(() => {
    if (img && fit && cv.current)
      box.current = paintPhoto(cv.current, img, dimg, design && design.src ? design : null, fit);
  }, [
    img,
    fit,
    dimg,
    design && design.x,
    design && design.y,
    design && design.size,
    design && design.mode,
  ]);
  const at = (e) => {
    const r = cv.current.getBoundingClientRect();
    return {
      X: ((e.clientX - r.left) / r.width) * fit.W,
      Y: ((e.clientY - r.top) / r.height) * fit.H,
    };
  };
  const over = (p) => {
    const b = box.current;
    return b && p.X > b.x0 - 6 && p.X < b.x0 + b.dw + 6 && p.Y > b.y0 - 6 && p.Y < b.y0 + b.dh + 6;
  };
  const down = (e) => {
    if (!onMove || !design || !fit) return;
    const p = at(e);
    if (!over(p)) return;
    const g = fromPhoto(fit, p.X, p.Y);
    drag.current = { x: design.x - g.x, y: design.y - g.y };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}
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
      Math.max(8, Math.min(432, g.y + drag.current.y))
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
