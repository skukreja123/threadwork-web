import { useEffect, useRef, useState } from 'react';

/*
  Takes the design off a photo of a garment someone is wearing, so it can be used as a picture in the studio.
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
  let best = null;
  for (const e of bins.values()) if (!best || e[0] > best[0]) best = e;
  return ref(best[1] / best[0], best[2] / best[0], best[3] / best[0]);
}

const FABRIC = 26; // closer than this to the fabric colour counts as fabric

/** Suggests a box around the design, in the analysed image's pixels. */
function findDesign(px, F) {
  const { w, h, data } = px,
    n = w * h,
    fab = new Uint8Array(n);
  for (let k = 0; k < n; k++) fab[k] = dist(data[k * 4], data[k * 4 + 1], data[k * 4 + 2], F) < FABRIC ? 1 : 0;
  // everything that is not fabric and reaches the photo's edge is background, skin or hair
  const out = new Uint8Array(n),
    st = [];
  const seed = (k) => {
    if (!fab[k] && !out[k]) {
      out[k] = 1;
      st.push(k);
    }
  };
  for (let x = 0; x < w; x++) seed(x), seed((h - 1) * w + x);
  for (let y = 0; y < h; y++) seed(y * w), seed(y * w + w - 1);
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
    if (fab[k] || out[k]) continue;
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
        if (x + r < w) (s += a[y * w + x + r]), c++;
        if (x - r - 1 >= 0) (s -= a[y * w + x - r - 1]), c--;
        if (x >= 0) t[y * w + x] = s / c;
      }
    }
    for (let x = 0; x < w; x++) {
      let s = 0,
        c = 0;
      for (let y = -r; y < h; y++) {
        if (y + r < h) (s += t[(y + r) * w + x]), c++;
        if (y - r - 1 >= 0) (s -= t[(y - r - 1) * w + x]), c--;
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
function extract(img, box, F, keep) {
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
  if (keep) return c.toDataURL('image/png');
  const im = g.getImageData(0, 0, w, h),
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
        for (const [ax, ay] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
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
      if (lab[k] >= 0 || x < x0 - keepR || x > x1 + keepR || y < y0 - keepR || y > y1 + keepR) d[k * 4 + 3] = 0;
    }
  if (x1 < 0) return null;
  g.putImageData(im, 0, 0);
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

export default function DesignPicker({ src, onUse, onClose }) {
  const [img, setImg] = useState(null),
    [F, setF] = useState(null),
    [box, setBox] = useState(null), // fractions of the photo
    [keep, setKeep] = useState(false),
    [out, setOut] = useState(null),
    [err, setErr] = useState(''),
    stage = useRef(null),
    drag = useRef(null);

  useEffect(() => {
    let live = true;
    loadImg(src)
      .then((i) => {
        if (!live) return;
        const px = pixels(i, 320),
          f = fabricOf(px),
          b = findDesign(px, f);
        setImg(i);
        setF(f);
        setBox({ x: b.x / px.w, y: b.y / px.h, w: b.w / px.w, h: b.h / px.h });
      })
      .catch((e) => setErr(e.message));
    return () => (live = false);
  }, [src]);

  // the cut-out follows the box, a moment after it stops moving
  useEffect(() => {
    if (!img || !box) return;
    const t = setTimeout(() => {
      const r = extract(img, box, F, keep);
      setOut(r);
      setErr(r ? '' : 'Nothing but fabric in the box. Draw it around the design.');
    }, 180);
    return () => clearTimeout(t);
  }, [img, box, F, keep]);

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
      mode = e.target.dataset.h || (e.target.classList.contains('pick-box') ? 'move' : 'new');
    drag.current = { mode, p, b: box };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const moveTo = (e) => {
    const D = drag.current;
    if (!D) return;
    const p = at(e),
      dx = p.x - D.p.x,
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
    if (D.mode === 'new') (x0 = Math.min(D.p.x, p.x)), (x1 = Math.max(D.p.x, p.x)), (y0 = Math.min(D.p.y, p.y)), (y1 = Math.max(D.p.y, p.y));
    else {
      if (D.mode.includes('w')) x0 = Math.min(x1 - MIN, b.x + dx);
      if (D.mode.includes('e')) x1 = Math.max(x0 + MIN, b.x + b.w + dx);
      if (D.mode.includes('n')) y0 = Math.min(y1 - MIN, b.y + dy);
      if (D.mode.includes('s')) y1 = Math.max(y0 + MIN, b.y + b.h + dy);
    }
    if (x1 - x0 < MIN || y1 - y0 < MIN) return;
    setBox({ x: Math.max(0, x0), y: Math.max(0, y0), w: Math.min(1, x1) - Math.max(0, x0), h: Math.min(1, y1) - Math.max(0, y0) });
  };
  const nudge = (e) => {
    // arrow keys move the box, with Shift they resize it
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!k || !box) return;
    e.preventDefault();
    const s = 0.01;
    if (e.shiftKey)
      setBox({ ...box, w: Math.max(MIN, Math.min(1 - box.x, box.w + k[0] * s)), h: Math.max(MIN, Math.min(1 - box.y, box.h + k[1] * s)) });
    else setBox({ ...box, x: Math.min(1 - box.w, Math.max(0, box.x + k[0] * s)), y: Math.min(1 - box.h, Math.max(0, box.y + k[1] * s)) });
  };

  const pct = (v) => v * 100 + '%';
  return (
    <div className="picker-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
        <h2 id="picker-title">Take the design from your photo</h2>
        <p className="hint">
          We boxed what looks like the design. Drag the box or its corners to fit it, or draw a new one. The
          garment’s fabric is removed, folds and shadows included.
        </p>
        <div className="picker-body">
          <div
            className="pick-stage"
            ref={stage}
            onPointerDown={down}
            onPointerMove={moveTo}
            onPointerUp={() => (drag.current = null)}
          >
            <img src={src} alt="Your photo" draggable="false" />
            {box && (
              <div
                className="pick-box"
                tabIndex={0}
                role="group"
                aria-label="Area to take the design from. Arrow keys move it, Shift and arrows resize it."
                onKeyDown={nudge}
                style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}
              >
                {['nw', 'ne', 'sw', 'se'].map((h) => (
                  <span key={h} className={'pick-h ' + h} data-h={h} />
                ))}
              </div>
            )}
          </div>
          <div className="pick-side">
            <div className="pick-result">
              {out ? <img src={out} alt="The design taken from your photo" /> : <span>{err || 'Finding the design…'}</span>}
            </div>
            <label className="check">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
              Keep the fabric behind it
            </label>
            <p className="hint small">Only use designs you made or have permission to use.</p>
            <div className="pick-actions">
              <button className="btn" disabled={!out} onClick={() => onUse(out)}>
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
