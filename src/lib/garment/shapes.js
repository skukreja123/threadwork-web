import { anatomy } from './drawing';
/*
  Garment outlines in garment units (400 across, 440 down), front view. Sleeves hang at the angle they have on
  a person standing relaxed, as in product photos, so the 3D garment, the admin outline and the photos agree.
*/
export const PATHS = {
  // classic tee, short sleeves angled down
  s: 'M130 62L88 80L56 152L92 170L108 140L108 400L292 400L292 140L308 170L344 152L312 80L270 62Q200 100 130 62Z',
  // long sleeves hang down beside the body, as in photos of people wearing them, with a small gap at the sides
  l: 'M130 70L80 88L58 380L98 388L106 190L118 196L118 400L282 400L282 196L294 190L302 388L342 380L320 88L270 70Q200 110 130 70Z',
  // sleeveless tee: armholes cut in from the shoulder
  n: 'M134 62L106 68L116 98L128 128L120 160L114 176L114 400L286 400L286 176L280 160L272 128L284 98L294 68L266 62Q200 100 134 62Z',
  // women's top: short, long and sleeveless; shorter body
  w: 'M135 62L98 76L76 128L104 142L114 124L116 300L284 300L286 124L296 142L324 128L302 76L265 62Q200 95 135 62Z',
  wl: 'M135 62L98 76L82 288L110 294L114 148L120 152L120 300L280 300L280 152L286 148L290 294L318 288L302 76L265 62Q200 95 135 62Z',
  // crop tank: high round neck, armholes cut deep in from narrow straps, ribbed body ending above the waist
  c: 'M166 56L144 60L141 84L136 108L128 130L120 148L116 166L120 250L280 250L284 166L280 148L272 130L264 108L259 84L256 60L234 56Q200 90 166 56Z',
  wn: 'M138 62L114 67L122 92L131 116L125 138L120 150L120 300L280 300L280 150L275 138L269 116L278 92L286 67L262 62Q200 95 138 62Z',
  // drop shoulder (oversized): wide body, the shoulder seam low on the arm, elbow-length sleeves angled down
  ds: 'M124 66L60 94L40 204L86 220L98 170L98 400L302 400L302 170L314 220L360 204L340 94L276 66Q200 104 124 66Z',
  dl: 'M124 66L64 92L50 380L92 388L100 200L112 205L112 400L288 400L288 205L300 200L308 388L350 380L336 92L276 66Q200 104 124 66Z',
};
/** Sleeve styles each shape offers: sleeveless is for t-shirts and women's tops. */
export const SLEEVE_STYLES = (pid) =>
  pid === 'hoodie'
    ? ['full']
    : pid === 'crop'
      ? ['none']
      : pid === 'tee' || pid === 'wtop'
        ? ['none', 'short', 'full']
        : ['short', 'full'];
export const SLEEVE_NAMES = { none: 'Sleeveless', short: 'Short sleeves', full: 'Full sleeves' };
export function pathFor(pid, sleeve) {
  if (pid === 'crop') return PATHS.c;
  if (pid === 'wtop') return sleeve === 'none' ? PATHS.wn : sleeve === 'full' ? PATHS.wl : PATHS.w;
  if (sleeve === 'none' && pid !== 'hoodie') return PATHS.n;
  const long = pid === 'hoodie' || sleeve === 'full';
  return pid === 'drop' ? (long ? PATHS.dl : PATHS.ds) : long ? PATHS.l : PATHS.s;
}
export function zonesFor(pid, sleeve, view) {
  const long = pid === 'hoodie' || sleeve === 'full';
  // a sleeve's print spot: the middle of the sleeve (shoulder point, cuff and armpit averaged)
  const A = anatomy(pid, pid === 'hoodie' ? 'full' : sleeve),
    pts = [A.shoulder, A.cuff[0], A.cuff[1], A.armpit],
    sx = Math.round(pts.reduce((t, p) => t + p.x, 0) / 4),
    sy = Math.round(pts.reduce((t, p) => t + p.y, 0) / 4 + (A.long ? 40 : 0));
  const sl = A.bare
    ? []
    : [
        { k: 'Left sleeve', x: 400 - sx, y: sy },
        { k: 'Right sleeve', x: sx, y: sy },
      ];
  if (view === 'front')
    return [
      { k: 'Center chest', x: 200, y: 185 },
      { k: 'Left chest', x: 245, y: 140 },
      { k: 'Right chest', x: 155, y: 140 },
      { k: 'Left shoulder', x: 255, y: 92 },
      { k: 'Right shoulder', x: 145, y: 92 },
      // the polo's collar flaps: the 3D collar takes its look from the front artwork, so a small picture here
      // sits on the collar itself (wearer's left is the viewer's right, as with the chest)
      ...(pid === 'polo'
        ? [
            { k: 'Left collar', x: 245, y: 81 },
            { k: 'Right collar', x: 155, y: 81 },
          ]
        : []),
      ...sl,
    ];
  return [
    {
      k: 'Under the collar',
      x: 200,
      y: pid === 'hoodie' ? 118 : (long || pid === 'drop' ? 70 : 62) + 34,
    },
    { k: 'Upper back', x: 200, y: 135 },
    // shorter garments (women's top, crop tank) keep the lower spots on the fabric
    {
      k: 'Center back',
      x: 200,
      y: Math.min(215, Math.round((135 + Math.min(330, A.hem - 40)) / 2 + 10)),
    },
    { k: 'Lower back', x: 200, y: Math.min(330, A.hem - 40) },
    ...sl,
  ];
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, c + amt));
  return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}
export function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 150;
}

/**
 * Reads an uploaded picture, keeping enough pixels to print sharp: 2400 px on the longest side is about 30 cm at
 * 200 dots per inch. Pictures with see-through parts stay PNG; photos without any become JPEG, a fraction of the size.
 */
export const MAX_PICTURE_PX = 2400;
export function fileToDataUrl(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = () => rej(new Error('This file could not be read.'));
    r.onload = () => {
      const im = new Image();
      im.onerror = () => rej(new Error('This file isn’t a picture we can open. Try a JPG or PNG.'));
      im.onload = () => {
        const m = Math.min(1, MAX_PICTURE_PX / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * m));
        c.height = Math.max(1, Math.round(im.height * m));
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(im, 0, 0, c.width, c.height);
        const a = g.getImageData(0, 0, c.width, c.height).data;
        let clear = false;
        for (let i = 3; i < a.length; i += 4 * 7)
          if (a[i] < 250) {
            clear = true;
            break;
          }
        res(clear ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92));
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

/**
 * How sharp a picture prints at a size on the garment. Print shops aim for 150 dots per inch or more; below about
 * 100 the dots show.
 */
export function printQuality(px, cm) {
  const dpi = px / (cm / 2.54),
    sharpCm = Math.floor((px / 150) * 2.54);
  return {
    dpi: Math.round(dpi),
    level: dpi >= 150 ? 'good' : dpi >= 100 ? 'soft' : 'blurry',
    sharpCm,
  };
}

// colours customers can choose in the studio. White and black have their own photos; the others are dyed from the
// white photo (folds and shadows kept), so keep to colours that dye cleanly. Not stock: shirt orders are paused,
// so these are for designing; check them with the workshop before orders open.
export const COLORS = [
  '#ffffff',
  '#1b1b1f',
  '#d8c3a5', // beige
  '#9ec5e6', // sky blue
  '#22305a', // navy blue
  '#5c6340', // olive green
  '#6e1f2e', // maroon
];
export const COLOR_NAMES = {
  '#ffffff': 'White',
  '#1b1b1f': 'Black',
  '#d8c3a5': 'Beige',
  '#9ec5e6': 'Sky blue',
  '#22305a': 'Navy blue',
  '#5c6340': 'Olive green',
  '#6e1f2e': 'Maroon',
  '#2b59ff': 'Royal blue',
  '#c0392b': 'Brick red',
  '#2e7d5b': 'Bottle green',
  '#f2c14e': 'Mustard',
  '#8e8e93': 'Heather grey',
};

/** Makes the white background around a picture transparent (only white connected to the edge, so white inside the picture stays). */
/**
 * Cuts the background off a picture and returns a transparent PNG trimmed to the artwork.
 * The background is whatever colour runs along the picture's edges (white from AI, or any plain colour);
 * it is removed only where it touches the edge, so white inside the artwork (eyes, wing spots) stays.
 * Edge pixels get partial transparency and lose the background's tint, so there is no white halo.
 */
export function cutBackground(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous'; // AI pictures come from the API server; without this the canvas can't be read
    im.onerror = () => rej(new Error('That picture could not be loaded.'));
    im.onload = () => {
      const w = im.naturalWidth,
        h = im.naturalHeight,
        c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, w, h),
        p = d.data;
      // background colour: the median of the edge pixels
      const ch = [[], [], []],
        take = (i) => ch.forEach((a, k) => a.push(p[i * 4 + k]));
      for (let x = 0; x < w; x += 2) (take(x), take((h - 1) * w + x));
      for (let y = 0; y < h; y += 2) (take(y * w), take(y * w + w - 1));
      const bg = ch.map((a) => a.sort((x, y) => x - y)[a.length >> 1]);
      const dist = (i) => Math.hypot(p[i * 4] - bg[0], p[i * 4 + 1] - bg[1], p[i * 4 + 2] - bg[2]);
      const seen = new Uint8Array(w * h),
        st = [];
      const push = (i) => {
        if (!seen[i] && p[i * 4 + 3] > 0 && dist(i) < 46) {
          seen[i] = 1;
          st.push(i);
        }
      };
      for (let x = 0; x < w; x++) (push(x), push((h - 1) * w + x));
      for (let y = 0; y < h; y++) (push(y * w), push(y * w + w - 1));
      while (st.length) {
        const i = st.pop(),
          x = i % w,
          y = (i / w) | 0;
        if (x > 0) push(i - 1);
        if (x < w - 1) push(i + 1);
        if (y > 0) push(i - w);
        if (y < h - 1) push(i + w);
      }
      for (let i = 0; i < w * h; i++) if (seen[i]) p[i * 4 + 3] = 0;
      // soften the cut edge and take the background's colour out of it
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (seen[i]) continue;
          const nearCut =
            (x > 0 && seen[i - 1]) ||
            (x < w - 1 && seen[i + 1]) ||
            (y > 0 && seen[i - w]) ||
            (y < h - 1 && seen[i + w]);
          if (!nearCut) continue;
          const a = Math.min(1, Math.max(0.05, (dist(i) - 20) / 90));
          for (let k = 0; k < 3; k++)
            p[i * 4 + k] = Math.max(
              0,
              Math.min(255, Math.round((p[i * 4 + k] - bg[k] * (1 - a)) / a))
            );
          p[i * 4 + 3] = Math.round(p[i * 4 + 3] * a);
        }
      // trim to the artwork, so its size and position on the shirt match what you see
      let x0 = w,
        y0 = h,
        x1 = -1,
        y1 = -1;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (p[(y * w + x) * 4 + 3] > 24) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
      g.putImageData(d, 0, 0);
      if (x1 < 0) return res(c.toDataURL('image/png')); // nothing left: keep it as it was
      const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02),
        o = document.createElement('canvas');
      x0 = Math.max(0, x0 - pad);
      y0 = Math.max(0, y0 - pad);
      x1 = Math.min(w - 1, x1 + pad);
      y1 = Math.min(h - 1, y1 + pad);
      o.width = x1 - x0 + 1;
      o.height = y1 - y0 + 1;
      o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
      res(o.toDataURL('image/png'));
    };
    im.src = src;
  });
}
/** Old name, kept so nothing that still calls it breaks. */
export const removeWhite = cutBackground;

/**
 * Sizes and approximate garment measurements in cm, measured flat: chest from armpit to armpit, and length from
 * the highest point of the shoulder to the hem. Replace with your supplier's exact numbers.
 */
export const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
export const SIZE_CHART = {
  // crop tank: ribbed and stretchy, cut short
  crop: [
    [40, 38],
    [43, 40],
    [46, 42],
    [49, 44],
    [52, 46],
  ],
  tee: [
    [48, 69],
    [51, 72],
    [54, 74],
    [57, 76],
    [60, 78],
  ],
  polo: [
    [49, 70],
    [52, 72],
    [55, 74],
    [58, 76],
    [61, 78],
  ],
  drop: [
    [56, 70],
    [59, 72],
    [62, 74],
    [65, 76],
    [68, 78],
  ],
  hoodie: [
    [53, 68],
    [56, 70],
    [59, 72],
    [62, 74],
    [65, 76],
  ],
  wtop: [
    [44, 60],
    [47, 62],
    [50, 64],
    [53, 66],
    [56, 68],
  ],
};
export const MAX_PIECES = 500;
/** How the size mix is written on the order: one size alone ("M"), or each size with its count ("S:2, M:5"). */
export const sizeLabel = (sizes) => {
  const used = SIZES.filter((k) => sizes[k] > 0);
  return used.length === 1 ? used[0] : used.map((k) => k + ':' + sizes[k]).join(', ');
};
export const pieces = (sizes) => SIZES.reduce((n, k) => n + (sizes[k] || 0), 0);

/** Garment units to centimetres: a size M body is about 190 units, or 52 cm, across. */
export const CM_PER_UNIT = 0.27;
