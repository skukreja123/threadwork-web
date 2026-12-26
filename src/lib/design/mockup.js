import { photoMockup } from '@/components/garment/PhotoStage';
import { pathFor, shade } from '@/lib/garment/shapes';
import { designBox } from '@/lib/garment/drawing';

/*
  A picture of the customer's design to keep or send to friends: each side that has a design, on the product photo
  when there is one (otherwise on the flat drawing), side by side, with the product's name underneath.
*/
const H = 1100; // height of each side's panel, in pixels

const loadImg = (src) =>
  new Promise((ok) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  });

async function flatSide({ pid, sleeve, color, layers }) {
  const c = document.createElement('canvas'),
    k = H / 440;
  c.width = 400 * k;
  c.height = H;
  const g = c.getContext('2d');
  g.scale(k, k);
  const p = new Path2D(pathFor(pid, pid === 'hoodie' ? 'full' : sleeve));
  g.fillStyle = color;
  g.fill(p);
  g.strokeStyle = shade(color, -45);
  g.lineWidth = 2.5;
  g.stroke(p);
  g.save();
  g.clip(p);
  for (const l of layers) {
    const im = l.src && (await loadImg(l.src));
    if (!im) continue;
    const { w, h } = designBox(im, l.size);
    g.drawImage(im, l.x - w / 2, l.y - h / 2, w, h);
  }
  g.restore();
  return c;
}

/**
 * @param {object} o
 * @param {boolean} [o.mark] free plan: a light "Made with Naqsh" pattern across the picture
 * @param {number} [o.height] each side's panel height in pixels (Pro saves larger pictures)
 */
export async function buildMockup({
  name,
  pid,
  sleeve,
  color,
  designs,
  photos,
  mark = false,
  height = H,
}) {
  const sides = ['front', 'back'].filter((s) => designs[s].length);
  if (!sides.length) return null;
  const panels = [];
  for (const s of sides) {
    const args = { pid, sleeve, color, layers: designs[s] };
    panels.push((await photoMockup({ ...args, photo: photos[s] })) || (await flatSide(args)));
  }
  const f = height / H, // everything scales with the panel height
    ph = height,
    pad = 48 * f,
    gap = 32 * f,
    foot = 120 * f,
    ws = panels.map((p) => (p.width * ph) / p.height),
    W = ws.reduce((a, b) => a + b, 0) + gap * (panels.length - 1) + pad * 2,
    c = document.createElement('canvas');
  c.width = Math.round(W);
  c.height = Math.round(ph + pad * 2 + foot);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#eef0f5';
  g.fillRect(0, 0, c.width, c.height);
  let x = pad;
  panels.forEach((p, i) => {
    g.save();
    g.beginPath();
    g.roundRect(x, pad, ws[i], ph, 18 * f);
    g.clip();
    g.drawImage(p, x, pad, ws[i], ph);
    if (mark) watermark(g, x, pad, ws[i], ph, f);
    g.restore();
    g.fillStyle = 'rgba(29,35,87,.85)';
    g.font = `600 ${26 * f}px "Familjen Grotesk", system-ui, sans-serif`;
    g.fillText(sides[i] === 'front' ? 'Front' : 'Back', x + 18 * f, pad + ph - 22 * f);
    x += ws[i] + gap;
  });
  g.fillStyle = '#1d2357';
  g.font = `800 ${54 * f}px "Big Shoulders Display", "Arial Narrow", sans-serif`;
  g.fillText(name, pad, ph + pad + 74 * f);
  g.font = `500 ${26 * f}px "Familjen Grotesk", system-ui, sans-serif`;
  g.fillStyle = '#555a6b';
  const tag = mark ? 'Made with Naqsh · Get Pro for a clean picture' : 'Designed on Naqsh';
  g.fillText(tag, c.width - pad - g.measureText(tag).width, ph + pad + 70 * f);
  return c;
}

/** "Made with Naqsh" across a panel, light enough to see the design, in rows turned slightly. */
function watermark(g, x, y, w, h, f) {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(-Math.PI / 9);
  g.font = `700 ${34 * f}px "Familjen Grotesk", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 3 * f;
  g.lineJoin = 'round';
  const text = 'Made with Naqsh',
    step = g.measureText(text).width + 90 * f,
    rows = 150 * f,
    span = Math.hypot(w, h);
  for (let ry = -span / 2, r = 0; ry < span / 2; ry += rows, r++)
    for (let rx = -span / 2 + (r % 2 ? step / 2 : 0); rx < span / 2; rx += step) {
      g.strokeStyle = 'rgba(20,25,67,.16)'; // seen on light fabric
      g.strokeText(text, rx, ry);
      g.fillStyle = 'rgba(255,255,255,.22)'; // and on dark fabric
      g.fillText(text, rx, ry);
    }
  g.restore();
}

/** A small picture of a design for the gallery: its front (or back) on the product photo, as a JPEG data URL. */
export async function previewImage({ pid, sleeve, color, designs, photos }) {
  const side = designs.front.length ? 'front' : designs.back.length ? 'back' : null;
  if (!side) return null;
  const args = { pid, sleeve, color, layers: designs[side] },
    full =
      (await photoMockup({ ...args, photo: photos[side] }).catch(() => null)) ||
      (await flatSide(args)),
    w = 640,
    c = document.createElement('canvas');
  c.width = w;
  c.height = Math.round((full.height * w) / full.width);
  const g = c.getContext('2d');
  g.fillStyle = '#eef0f5';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(full, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

export const toBlob = (c) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
