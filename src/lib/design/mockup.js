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

export async function buildMockup({ name, pid, sleeve, color, designs, photos }) {
  const sides = ['front', 'back'].filter((s) => designs[s].length);
  if (!sides.length) return null;
  const panels = [];
  for (const s of sides) {
    const args = { pid, sleeve, color, layers: designs[s] };
    panels.push((await photoMockup({ ...args, photo: photos[s] })) || (await flatSide(args)));
  }
  const pad = 48,
    gap = 32,
    foot = 120,
    ws = panels.map((p) => (p.width * H) / p.height),
    W = ws.reduce((a, b) => a + b, 0) + gap * (panels.length - 1) + pad * 2,
    c = document.createElement('canvas');
  c.width = Math.round(W);
  c.height = H + pad * 2 + foot;
  const g = c.getContext('2d');
  g.fillStyle = '#eef0f5';
  g.fillRect(0, 0, c.width, c.height);
  let x = pad;
  panels.forEach((p, i) => {
    g.save();
    g.beginPath();
    g.roundRect(x, pad, ws[i], H, 18);
    g.clip();
    g.drawImage(p, x, pad, ws[i], H);
    g.restore();
    g.fillStyle = 'rgba(29,35,87,.85)';
    g.font = '600 26px "Familjen Grotesk", system-ui, sans-serif';
    g.fillText(sides[i] === 'front' ? 'Front' : 'Back', x + 18, pad + H - 22);
    x += ws[i] + gap;
  });
  g.fillStyle = '#1d2357';
  g.font = '800 54px "Big Shoulders Display", "Arial Narrow", sans-serif';
  g.fillText(name, pad, H + pad + 74);
  g.font = '500 26px "Familjen Grotesk", system-ui, sans-serif';
  g.fillStyle = '#555a6b';
  const tag = 'Designed on Naqsh';
  g.fillText(tag, c.width - pad - g.measureText(tag).width, H + pad + 70);
  return c;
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
