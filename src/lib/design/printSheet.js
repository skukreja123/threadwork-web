import { CM_PER_UNIT, pathFor } from '@/lib/garment/shapes';
import { designBox, neckOf, backPath } from '@/lib/garment/drawing';

/*
  What the workshop needs to make an order: each picture's true size and where it goes, measured the way printers
  and embroiderers measure (down from the collar, across from the centre), and one print file per side.
*/
export const PRINT_DPI = 150;
const cm = (u) => Math.round(u * CM_PER_UNIT * 10) / 10;

/** The centre of the neckline at the front or back, in garment units: where placements are measured from. */
export function collarY(pid, sleeve, side) {
  const d = pathFor(pid, pid === 'hoodie' ? 'full' : sleeve),
    n = neckOf(side === 'back' ? backPath(d) : d);
  return 0.25 * n.y1 + 0.5 * n.qy + 0.25 * n.y0; // the curve's lowest point
}

export const loadImg = (src) =>
  new Promise((ok) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  });

/** Size and position of one picture in cm. */
export function placement(l, img, pid, sleeve, side) {
  const { w, h } = designBox(img, l.size),
    top = l.y - h / 2,
    off = l.x - 200,
    // on the front, the viewer's right is the wearer's left; on the back it's the wearer's right
    wearer = Math.abs(off) < 2 ? 'centred' : off > 0 === (side === 'front') ? 'left' : 'right';
  return {
    w: cm(w),
    h: cm(h),
    down: cm(top - collarY(pid, sleeve, side)),
    across: cm(Math.abs(off)),
    wearer,
  };
}

/**
 * One side's file for one finish: every picture of that finish at its real size and real distance from the
 * others, on a transparent background, at PRINT_DPI. For 'print' it goes straight to the printer; for
 * 'embroidery' it is the artwork the digitiser turns into a stitch file (.DST, .PES). Returns a canvas.
 */
export function printFile(items, mode = 'print') {
  const prints = items.filter(
    (i) => i.img && (mode === 'embroidery' ? i.l.mode === 'embroidery' : i.l.mode !== 'embroidery')
  );
  if (!prints.length) return null;
  const k = (CM_PER_UNIT / 2.54) * PRINT_DPI, // pixels per garment unit
    boxes = prints.map(({ l, img }) => ({ l, img, ...designBox(img, l.size) })),
    x0 = Math.min(...boxes.map((b) => b.l.x - b.w / 2)),
    y0 = Math.min(...boxes.map((b) => b.l.y - b.h / 2)),
    x1 = Math.max(...boxes.map((b) => b.l.x + b.w / 2)),
    y1 = Math.max(...boxes.map((b) => b.l.y + b.h / 2)),
    c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((x1 - x0) * k));
  c.height = Math.max(1, Math.round((y1 - y0) * k));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  boxes.forEach((b) =>
    g.drawImage(b.img, (b.l.x - b.w / 2 - x0) * k, (b.l.y - b.h / 2 - y0) * k, b.w * k, b.h * k)
  );
  return c;
}

export function download(canvas, name) {
  canvas.toBlob((b) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}
