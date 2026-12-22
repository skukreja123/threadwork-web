export const PATHS = {
  s: 'M130 62L90 77L40 132L75 162L105 137L105 400L295 400L295 137L325 162L360 132L310 77L270 62Q200 100 130 62Z',
  l: 'M130 70L85 85L35 330L75 340L108 170L108 400L292 400L292 170L325 340L365 330L315 85L270 70Q200 110 130 70Z',
  w: 'M135 62L100 75L60 120L90 145L110 125L115 300L285 300L290 125L310 145L340 120L300 75L265 62Q200 95 135 62Z',
  ds: 'M125 70L75 85L30 175L68 195L92 160L92 400L308 400L308 160L332 195L370 175L325 85L275 70Q200 108 125 70Z',
  dl: 'M125 70L75 85L25 340L65 350L92 190L92 400L308 400L308 190L335 350L375 340L325 85L275 70Q200 108 125 70Z',
};
export function pathFor(pid, sleeve) {
  if (pid === 'wtop') return PATHS.w;
  const long = pid === 'hoodie' || sleeve === 'full';
  return pid === 'drop' ? (long ? PATHS.dl : PATHS.ds) : long ? PATHS.l : PATHS.s;
}
export function zonesFor(pid, sleeve, view) {
  const long = pid === 'hoodie' || sleeve === 'full';
  const sy = pid === 'drop' ? (long ? 260 : 140) : long ? 250 : 122;
  const sx = pid === 'drop' ? (long ? 58 : 55) : 72;
  const sl = [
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
      ...sl,
    ];
  return [
    {
      k: 'Under the collar',
      x: 200,
      y: pid === 'hoodie' ? 118 : (long || pid === 'drop' ? 70 : 62) + 34,
    },
    { k: 'Upper back', x: 200, y: 135 },
    { k: 'Center back', x: 200, y: 215 },
    { k: 'Lower back', x: 200, y: 330 },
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

export function fileToDataUrl(file) {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const m = Math.min(1, 1200 / Math.max(im.width, im.height)); // enough pixels to stay sharp on the 3D texture
        const c = document.createElement('canvas');
        c.width = im.width * m;
        c.height = im.height * m;
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/png'));
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

export const COLORS = ['#ffffff', '#1b1b1f', '#2b59ff', '#c0392b', '#2e7d5b', '#f2c14e', '#8e8e93'];
export const COLOR_NAMES = {
  '#ffffff': 'White',
  '#1b1b1f': 'Black',
  '#2b59ff': 'Royal blue',
  '#c0392b': 'Brick red',
  '#2e7d5b': 'Bottle green',
  '#f2c14e': 'Mustard',
  '#8e8e93': 'Heather grey',
};

/** Makes the white background around a picture transparent (only white connected to the edge, so white inside the picture stays). */
export function removeWhite(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas');
      c.width = im.width;
      c.height = im.height;
      const g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height),
        p = d.data,
        w = c.width,
        h = c.height,
        seen = new Uint8Array(w * h),
        st = [];
      const push = (i) => {
        if (!seen[i] && p[i * 4 + 3] > 0 && Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) >= 228) {
          seen[i] = 1;
          st.push(i);
        }
      };
      for (let x = 0; x < w; x++) {
        push(x);
        push((h - 1) * w + x);
      }
      for (let y = 0; y < h; y++) {
        push(y * w);
        push(y * w + w - 1);
      }
      while (st.length) {
        const i = st.pop();
        p[i * 4 + 3] = 0;
        const x = i % w,
          y = (i / w) | 0;
        if (x > 0) push(i - 1);
        if (x < w - 1) push(i + 1);
        if (y > 0) push(i - w);
        if (y < h - 1) push(i + w);
      }
      g.putImageData(d, 0, 0);
      res(c.toDataURL('image/png'));
    };
    im.src = src;
  });
}
