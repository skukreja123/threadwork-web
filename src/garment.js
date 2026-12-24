/*
 * Garment engine shared by the 3D view, the flat previews and the photo preview.
 *
 * Every placement lives in "garment units": a 400 × 440 box that holds the
 * outline of each base (see PATHS in shapes.js). The 3D shirt, the product
 * photo and the order all read the same x / y / size, so a picture sits in the
 * same place everywhere.
 */
import { pathFor } from './shapes';

export const GW = 400,
  GH = 440;

export const pointsOf = (d) =>
  [...d.matchAll(/[ML](\d+) (\d+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));

/** The neckline of a path: its two shoulder corners and how deep the front scoop goes. */
export function neckOf(d) {
  const m = d.match(/L(\d+) (\d+)Q200 (\d+) (\d+) (\d+)Z$/);
  return { x1: +m[1], y1: +m[2], qy: +m[3], x0: +m[4], y0: +m[5] };
}
/** Outline with the neck hole closed: the shape the body volume is built from. */
export const filledPath = (d) => d.replace(/Q200 \d+ (\d+ \d+)Z$/, 'L$1Z');
/** Back necklines sit much higher than front ones. */
export function backPath(d) {
  const n = neckOf(d);
  return d.replace(/Q200 \d+ /, 'Q200 ' + Math.round(n.y0 + (n.qy - n.y0) * 0.32) + ' ');
}
export const sidePath = (d, side) => (side === 'back' ? backPath(d) : d);

/** Measurements the seams, ribs and placement maths are drawn from. */
export function anatomy(pid, sleeve) {
  const d = pathFor(pid, sleeve),
    P = pointsOf(d),
    n = neckOf(d);
  if (sleeve === 'none' && pid !== 'hoodie') {
    // sleeveless: the armhole runs from the shoulder point (P1) down to the armpit (P5); no cuff to find
    const armpit = P[5],
      hem = Math.max(...P.map((p) => p.y));
    return {
      d,
      P,
      n,
      shoulder: P[1],
      cuff: [P[1], P[2]],
      armpit,
      hem,
      torso: [armpit.x, 400 - armpit.x],
      top: n.y0,
      long: false,
      bare: true,
      armhole: P.slice(1, 6),
    };
  }
  // the cuff is the low, outer end of the left sleeve: the pair of points furthest left and furthest down
  let ci = 1,
    best = 1e9;
  for (let i = 1; i < P.length / 2; i++) {
    const a = (P[i].x + P[i + 1].x) / 2 - 0.3 * ((P[i].y + P[i + 1].y) / 2);
    if (a < best) {
      best = a;
      ci = i;
    }
  }
  const shoulder = P[ci - 1],
    cuff = [P[ci], P[ci + 1]],
    armpit = P[ci + 2],
    hem = Math.max(...P.map((p) => p.y)),
    side = Math.max(P[ci + 2].x, P[ci + 3].x), // where the body's side runs down (past a gap when arms hang down)
    torso = [side, 400 - side];
  return { d, P, n, shoulder, cuff, armpit, hem, torso, top: n.y0, long: cuff[1].y > 250 };
}

export const mirror = (p) => ({ x: GW - p.x, y: p.y });

/* ---------- body volume ---------- */

const INF = 1e20;
function dt1(f, n) {
  const d = new Float64Array(n),
    v = new Int32Array(n),
    z = new Float64Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
  return d;
}
/** Exact Euclidean distance from every inside cell to the outline. */
function edt(mask, w, h) {
  const g = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = mask[i] ? INF : 0;
  const col = new Float64Array(h),
    row = new Float64Array(w);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) col[y] = g[y * w + x];
    const r = dt1(col, h);
    for (let y = 0; y < h; y++) g[y * w + x] = r[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) row[x] = g[y * w + x];
    const r = dt1(row, w);
    for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(r[x]);
  }
  return g;
}
function maxFilter(a, w, h, r) {
  const t = new Float64Array(w * h),
    o = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++)
        m = Math.max(m, a[y * w + k]);
      t[y * w + x] = m;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++)
        m = Math.max(m, t[k * w + x]);
      o[y * w + x] = m;
    }
  return o;
}
function boxBlur(a, w, h, r) {
  const t = new Float64Array(w * h),
    o = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0,
        c = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) {
        s += a[y * w + k];
        c++;
      }
      t[y * w + x] = s / c;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0,
        c = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) {
        s += t[k * w + x];
        c++;
      }
      o[y * w + x] = s / c;
    }
  return o;
}
const smooth = (a, b, t) => {
  t = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const CELL = 2; // garment units per grid cell
export const NX = GW / CELL,
  NY = GH / CELL; // grid segments

/**
 * Height of the garment surface above its centre plane, in world units (1 world unit = 100 garment units).
 * Each point is lifted like a cross-section of a tube whose radius is the local half-width,
 * so sleeves come out round and slim while the torso gets a full, flat-fronted body.
 */
export function heightField(d) {
  const w = NX + 1,
    h = NY + 1,
    SS = 4, // the distance is measured on a 4× finer grid, so the edge rows of the surface stay smooth
    hw = NX * SS + 1,
    hh = NY * SS + 1,
    c = document.createElement('canvas');
  c.width = hw;
  c.height = hh;
  const g = c.getContext('2d');
  g.scale(SS / CELL, SS / CELL);
  g.fill(new Path2D(filledPath(d)));
  const px = g.getImageData(0, 0, hw, hh).data,
    hm = new Uint8Array(hw * hh);
  for (let i = 0; i < hw * hh; i++) hm[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  const hd = edt(hm, hw, hh),
    mask = new Uint8Array(w * h),
    dist = new Float64Array(w * h); // in cells
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        q = j * SS * hw + i * SS;
      mask[k] = hm[q];
      dist[k] = hd[q] / SS;
    }
  const R = 26; // cells: the torso never gets deeper than this radius
  // each point's own width: the biggest circle that fits inside the shape and covers the point. Circles are
  // centred on the ridge of the distance map, so an arm hanging beside the body takes the arm's width, not the
  // body's, even though the body is close by.
  let m = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = dist[i];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x,
        r = dist[k];
      if (r < 1.5) continue;
      if (dist[k - 1] > r || dist[k + 1] > r || dist[k - w] > r || dist[k + w] > r) continue; // not on the ridge
      const rr = Math.min(r, R),
        ri = Math.ceil(r);
      for (let dy = -ri; dy <= ri; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        const span = Math.floor(Math.sqrt(r * r - dy * dy));
        for (let dx = -span; dx <= span; dx++) {
          const q = yy * w + x + dx;
          if (x + dx >= 0 && x + dx < w && mask[q] && m[q] < rr) m[q] = rr;
        }
      }
    }
  for (let i = 0; i < m.length; i++) m[i] = Math.min(R, Math.max(1, m[i]));
  m = boxBlur(m, w, h, 5);
  const z = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (!mask[k]) continue;
      const dd = dist[k],
        mm = m[k],
        t = Math.min(1, dd / mm);
      let hz = mm * Math.sqrt(1 - (1 - t) * (1 - t)) * CELL; // garment units
      const gx = i * CELL - 200,
        gy = j * CELL,
        inner = smooth(0, 1, dd / 38);
      hz += 15 * inner * Math.max(0, 1 - (gx / 150) ** 2); // chest and back curve
      z[k] = (hz / 100) * 1.02;
      z[k] *= 1 - 0.1 * smooth(240, 420, gy) * inner; // the body narrows a little toward the hem
    }
  // one gentle pass that only averages cloth with cloth
  const zs = z.slice();
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i;
      if (!mask[k] || dist[k] < 1.2) continue;
      let s = 0,
        n = 0;
      for (const q of [k, k - 1, k + 1, k - w, k + w])
        if (mask[q]) {
          s += z[q];
          n++;
        }
      zs[k] = s / n;
    }
  return { z: zs, mask, w, h };
}
/** Surface height at a garment point, bilinear. */
export function zAt(f, x, y) {
  const fx = Math.min(f.w - 1.001, Math.max(0, x / CELL)),
    fy = Math.min(f.h - 1.001, Math.max(0, y / CELL)),
    x0 = Math.floor(fx),
    y0 = Math.floor(fy),
    ax = fx - x0,
    ay = fy - y0,
    g = (i, j) => f.z[j * f.w + i];
  return (
    (g(x0, y0) * (1 - ax) + g(x0 + 1, y0) * ax) * (1 - ay) +
    (g(x0, y0 + 1) * (1 - ax) + g(x0 + 1, y0 + 1) * ax) * ay
  );
}
/** Soft drape folds: strongest at the hem and around the elbows, none on the chest. */
export function folds(f, seed) {
  const out = new Float32Array(f.z.length);
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++) {
      const k = j * f.w + i;
      if (!f.mask[k]) continue;
      const x = i * CELL,
        y = j * CELL,
        hem = smooth(250, 410, y),
        edge = smooth(0.02, 0.12, f.z[k]);
      const wave =
        Math.sin(x * 0.075 + seed + Math.sin(y * 0.02 + seed) * 1.6) * 0.6 +
        Math.sin(x * 0.16 - seed * 2 + y * 0.01) * 0.4;
      out[k] = f.z[k] + 0.028 * hem * edge * wave;
    }
  return out;
}

/* ---------- surface detail: seams, stitches, ribs, pockets ---------- */

/** Draws the construction lines of a garment side. `kind` is 'shade' (multiplied over the colour) or 'bump' (relief). */
export function drawDetails(g, pid, sleeve, side, kind) {
  const A = anatomy(pid, sleeve),
    shade = kind === 'shade',
    S = g.getTransform().a; // canvas pixels per garment unit: blur sizes are given in pixels
  const groove = (path, w = 1.6, a = 0.2) => {
    g.save();
    g.lineCap = 'round';
    if (shade) {
      g.strokeStyle = `rgba(0,0,0,${a})`;
      g.lineWidth = w;
      g.shadowColor = `rgba(0,0,0,${a * 0.9})`;
      g.shadowBlur = 1.4 * S;
      g.shadowOffsetY = 0.3 * S;
    } else {
      g.strokeStyle = 'rgba(40,40,40,.9)';
      g.lineWidth = w * 1.3;
    }
    g.stroke(typeof path === 'string' ? new Path2D(path) : path);
    g.restore();
  };
  const stitch = (path, a = 0.28) => {
    g.save();
    g.setLineDash([2.2, 1.6]);
    g.lineWidth = 0.7;
    g.strokeStyle = shade ? `rgba(0,0,0,${a})` : 'rgba(225,225,225,.95)';
    g.stroke(typeof path === 'string' ? new Path2D(path) : path);
    g.restore();
  };
  const soft = (path, w, a) => {
    if (!shade) return;
    g.save();
    g.filter = 'blur(' + (w / 2) * S + 'px)';
    g.strokeStyle = `rgba(0,0,0,${a})`;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.stroke(new Path2D(path));
    g.restore();
  };
  const ribs = (clip, ang, gap = 1.5) => {
    g.save();
    g.clip(clip);
    g.translate(200, 220);
    g.rotate(ang);
    g.lineWidth = 0.6;
    g.strokeStyle = shade ? 'rgba(0,0,0,.09)' : 'rgba(60,60,60,.7)';
    for (let i = -400; i < 400; i += gap) {
      g.beginPath();
      g.moveTo(i, -400);
      g.lineTo(i, 400);
      g.stroke();
    }
    g.restore();
  };
  const both = (fn) => {
    fn(false);
    fn(true);
  };
  const M = (p, m) => (m ? mirror(p) : p);
  const off = (a, b, dist, toward) => {
    // a segment moved `dist` toward a point
    const dx = b.x - a.x,
      dy = b.y - a.y,
      L = Math.hypot(dx, dy);
    let nx = -dy / L,
      ny = dx / L;
    const mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    if ((toward.x - mx) * nx + (toward.y - my) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    return [
      { x: a.x + nx * dist, y: a.y + ny * dist },
      { x: b.x + nx * dist, y: b.y + ny * dist },
    ];
  };
  const seg = (a, b) => `M${a.x} ${a.y}L${b.x} ${b.y}`;
  const drop = pid === 'drop',
    rib = pid === 'hoodie',
    polo = pid === 'polo';

  // crop tank: rib knit, fine vertical lines all over
  if (pid === 'crop') ribs(new Path2D(A.d), 0, 2.4);

  // armhole seams (sleeveless: a bound armhole with a stitch line beside it)
  if (A.bare)
    both((m) => {
      const pts = A.armhole.map((p) => M(p, m)),
        d = 'M' + pts.map((p) => p.x + ' ' + p.y).join('L'),
        inset = 'M' + pts.map((p) => p.x + (m ? -5 : 5) + ' ' + (p.y + 1)).join('L');
      groove(d, 1.1, 0.16);
      stitch(inset);
    });
  else
    both((m) => {
      const s0 = {
        x: 130 + (A.shoulder.x - 130) * (drop ? 1 : 0.55),
        y: A.n.y0 + (A.shoulder.y - A.n.y0) * (drop ? 1 : 0.55),
      };
      const s = M(s0, m),
        a = M(A.armpit, m),
        c = { x: (m ? Math.max : Math.min)(s.x, a.x) + (m ? 7 : -7), y: (s.y + a.y) / 2 };
      groove(`M${s.x} ${s.y}Q${c.x} ${c.y} ${a.x} ${a.y}`, 1.2, 0.16);
      // creases that radiate from the armpit
      const dir = m ? -1 : 1;
      soft(`M${a.x} ${a.y + 4}q${12 * dir} 10 ${22 * dir} 36`, 9, 0.1);
      soft(`M${a.x} ${a.y + 2}q${16 * dir} 3 ${34 * dir} 16`, 7, 0.07);
    });
  // sleeve ends: rib cuff on hoodies and polos with long sleeves, a double stitch elsewhere
  if (!A.bare)
    both((m) => {
      const c0 = M(A.cuff[0], m),
        c1 = M(A.cuff[1], m),
        sh = M(A.shoulder, m);
      if (rib || (polo && A.long)) {
        const [a, b] = off(c0, c1, 16, sh);
        const band = new Path2D(`M${c0.x} ${c0.y}L${c1.x} ${c1.y}L${b.x} ${b.y}L${a.x} ${a.y}Z`);
        ribs(band, Math.atan2(c1.y - c0.y, c1.x - c0.x) + Math.PI / 2);
        groove(seg(a, b), 1.1, 0.18);
      } else {
        const [a, b] = off(c0, c1, polo ? 7 : 6, sh),
          [a2, b2] = off(c0, c1, polo ? 10 : 9, sh);
        stitch(seg(a, b));
        stitch(seg(a2, b2));
        if (polo) groove(seg(a2, b2), 0.8, 0.1);
      }
    });
  // hem
  const [hl, hr] = [A.torso[0], A.torso[1]];
  if (rib) {
    const band = new Path2D(`M${hl} ${A.hem - 26}H${hr}V${A.hem}H${hl}Z`);
    ribs(band, 0);
    groove(`M${hl} ${A.hem - 26}H${hr}`, 1.3, 0.2);
  } else {
    stitch(`M${hl + 2} ${A.hem - 8}H${hr - 2}`);
    stitch(`M${hl + 2} ${A.hem - 11.5}H${hr - 2}`);
    soft(`M${hl} ${A.hem - 1}H${hr}`, 3, 0.12);
  }
  if (side === 'front') {
    const n = A.n;
    // a soft shadow under the collar
    soft(`M${n.x0} ${n.y0 + 3}Q200 ${n.qy + 6} ${n.x1} ${n.y1 + 3}`, 10, polo ? 0.28 : 0.2);
    if (polo) {
      const top = n.qy - 18;
      groove(`M188 ${top}V172H212V${top}`, 1.2, 0.2);
      stitch(`M191 ${top + 26}V169H209V${top + 26}`);
      soft(
        `M150 ${n.y0 + 14}L176 ${n.qy + 14}L200 ${n.qy - 12}L224 ${n.qy + 14}L250 ${n.y0 + 14}`,
        12,
        0.18
      );
    }
    if (pid === 'hoodie') {
      const pk = new Path2D(`M146 ${A.hem - 106}H254L276 ${A.hem - 28}H124Z`);
      if (shade) {
        g.save();
        g.clip(pk);
        g.fillStyle = 'rgba(0,0,0,.035)';
        g.fillRect(0, 0, 400, 440);
        g.restore();
      }
      groove(pk, 1.3, 0.2);
      soft(`M146 ${A.hem - 100}L126 ${A.hem - 34}`, 8, 0.22);
      soft(`M254 ${A.hem - 100}L274 ${A.hem - 34}`, 8, 0.22);
      stitch(`M150 ${A.hem - 102}H250`);
    }
  } else {
    const n = A.n,
      by = Math.round(n.y0 + (n.qy - n.y0) * 0.32);
    stitch(`M${n.x0 + 8} ${n.y0 + 6}Q200 ${by + 14} ${n.x1 - 8} ${n.y1 + 6}`);
    soft(`M${n.x0} ${n.y0 + 2}Q200 ${by + 4} ${n.x1} ${n.y1 + 2}`, 8, 0.16);
  }
}

/* ---------- pictures on the garment ---------- */

/** Width and height of a design in garment units: the longest side equals `size`. */
export function designBox(img, size) {
  const ar = img.width / img.height;
  return ar > 1 ? { w: size, h: size / ar } : { w: size * ar, h: size };
}

/** A picture redrawn as thread: flatter colours, satin stitches running at 45°, a merrow edge. */
export function embroider(img, pw, ph) {
  const o = document.createElement('canvas');
  o.width = Math.max(2, Math.round(pw));
  o.height = Math.max(2, Math.round(ph));
  const q = o.getContext('2d', { willReadFrequently: true });
  q.drawImage(img, 0, 0, o.width, o.height);
  const id = q.getImageData(0, 0, o.width, o.height),
    p = id.data;
  for (let i = 0; i < p.length; i += 4) {
    // flatten into thread-like shades, in steps small enough that a colour keeps its hue (cream stays cream)
    for (let c = 0; c < 3; c++) p[i + c] = Math.min(255, Math.round(p[i + c] / 16) * 16);
    p[i + 3] = p[i + 3] > 110 ? 255 : 0; // thread is either there or not
  }
  q.putImageData(id, 0, 0);
  const gap = Math.max(3, o.width / 70);
  q.globalCompositeOperation = 'source-atop';
  q.lineWidth = gap * 0.42;
  for (let i = -o.height; i < o.width; i += gap) {
    q.strokeStyle = 'rgba(255,255,255,.16)';
    q.beginPath();
    q.moveTo(i, 0);
    q.lineTo(i + o.height, o.height);
    q.stroke();
    q.strokeStyle = 'rgba(0,0,0,.3)';
    q.beginPath();
    q.moveTo(i + gap * 0.5, 0);
    q.lineTo(i + gap * 0.5 + o.height, o.height);
    q.stroke();
  }
  // merrow edge: a darker rim of thread around every shape
  const rim = document.createElement('canvas');
  rim.width = o.width;
  rim.height = o.height;
  const r = rim.getContext('2d');
  r.drawImage(o, 0, 0);
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = 'rgba(0,0,0,.35)';
  r.fillRect(0, 0, o.width, o.height);
  q.globalCompositeOperation = 'destination-over';
  const t = Math.max(1, o.width / 160);
  for (const [dx, dy] of [
    [t, 0],
    [-t, 0],
    [0, t],
    [0, -t],
  ])
    q.drawImage(rim, dx, dy);
  return o;
}
/** Height map of embroidery thread, for the 3D relief. */
export function embroideryRelief(emb) {
  const o = document.createElement('canvas');
  o.width = emb.width;
  o.height = emb.height;
  const q = o.getContext('2d');
  q.drawImage(emb, 0, 0);
  q.globalCompositeOperation = 'source-in';
  q.fillStyle = 'rgb(210,210,210)';
  q.fillRect(0, 0, o.width, o.height);
  q.globalCompositeOperation = 'source-atop';
  const gap = Math.max(3, o.width / 70);
  q.lineWidth = gap * 0.5;
  q.strokeStyle = 'rgb(255,255,255)';
  for (let i = -o.height; i < o.width; i += gap) {
    q.beginPath();
    q.moveTo(i, 0);
    q.lineTo(i + o.height, o.height);
    q.stroke();
  }
  return o;
}

export { pathFor };
