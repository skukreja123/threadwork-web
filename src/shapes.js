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
    { k: 'Left sleeve', x: (400 - sx) / 400, y: sy / 440 },
    { k: 'Right sleeve', x: sx / 400, y: sy / 440 },
  ];
  if (view === 'front')
    return [
      { k: 'Center chest', x: 0.5, y: 185 / 440 },
      { k: 'Left chest', x: 245 / 400, y: 140 / 440 },
      { k: 'Right chest', x: 155 / 400, y: 140 / 440 },
      { k: 'Left shoulder', x: 255 / 400, y: 92 / 440 },
      { k: 'Right shoulder', x: 145 / 400, y: 92 / 440 },
      ...sl,
    ];
  return [
    { k: 'Upper back', x: 0.5, y: 135 / 440 },
    { k: 'Center back', x: 0.5, y: 215 / 440 },
    { k: 'Lower back', x: 0.5, y: 330 / 440 },
    ...sl,
  ];
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, c + amt));
  return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}

export const COLORS = ['#ffffff', '#1b1b1f', '#2b59ff', '#c0392b', '#2e7d5b', '#f2c14e', '#8e8e93'];

const PHOTO_AREAS = {
  tee: {
    front: [
      [0.12, 0.08],
      [0.88, 0.08],
      [0.96, 0.94],
      [0.04, 0.94],
    ],
    back: [
      [0.12, 0.08],
      [0.88, 0.08],
      [0.96, 0.94],
      [0.04, 0.94],
    ],
  },
  polo: {
    front: [
      [0.1, 0.07],
      [0.9, 0.07],
      [0.97, 0.95],
      [0.03, 0.95],
    ],
    back: [
      [0.1, 0.07],
      [0.9, 0.07],
      [0.97, 0.95],
      [0.03, 0.95],
    ],
  },
  drop: {
    front: [
      [0.07, 0.08],
      [0.93, 0.08],
      [0.99, 0.95],
      [0.01, 0.95],
    ],
    back: [
      [0.07, 0.08],
      [0.93, 0.08],
      [0.99, 0.95],
      [0.01, 0.95],
    ],
  },
  hoodie: {
    front: [
      [0.11, 0.06],
      [0.89, 0.06],
      [0.97, 0.96],
      [0.03, 0.96],
    ],
    back: [
      [0.11, 0.06],
      [0.89, 0.06],
      [0.97, 0.96],
      [0.03, 0.96],
    ],
  },
  wtop: {
    front: [
      [0.18, 0.09],
      [0.82, 0.09],
      [0.9, 0.91],
      [0.1, 0.91],
    ],
    back: [
      [0.18, 0.09],
      [0.82, 0.09],
      [0.9, 0.91],
      [0.1, 0.91],
    ],
  },
};

export function photoAreaFor(pid, side) {
  const areas = PHOTO_AREAS[pid] || PHOTO_AREAS.tee;
  return areas[side] || areas.front;
}

const homographyCache = new WeakMap();
function homographyFor(area) {
  if (homographyCache.has(area)) return homographyCache.get(area);
  const rows = [];
  const source = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  area.forEach(([u, v], i) => {
    const [x, y] = source[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let column = 0; column < 8; column++) {
    let pivot = column;
    for (let row = column + 1; row < 8; row++)
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    if (Math.abs(divisor) < 1e-10)
      throw new Error('Photo printable area corners must form a valid quadrilateral.');
    for (let i = column; i <= 8; i++) rows[column][i] /= divisor;
    for (let row = 0; row < 8; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let i = column; i <= 8; i++) rows[row][i] -= factor * rows[column][i];
    }
  }
  const matrix = rows.map((row) => row[8]);
  homographyCache.set(area, matrix);
  return matrix;
}

export function mapToPhotoPoint(area, x, y) {
  const h = homographyFor(area);
  const divisor = h[6] * x + h[7] * y + 1;
  return {
    x: (h[0] * x + h[1] * y + h[2]) / divisor,
    y: (h[3] * x + h[4] * y + h[5]) / divisor,
  };
}

export function mapFromPhotoPoint(area, point) {
  let x = 0.5;
  let y = 0.5;
  const epsilon = 0.0001;
  for (let i = 0; i < 8; i++) {
    const mapped = mapToPhotoPoint(area, x, y);
    const mappedX = mapToPhotoPoint(area, x + epsilon, y);
    const mappedY = mapToPhotoPoint(area, x, y + epsilon);
    const dx = (mappedX.x - mapped.x) / epsilon;
    const dy = (mappedX.y - mapped.y) / epsilon;
    const ex = (mappedY.x - mapped.x) / epsilon;
    const ey = (mappedY.y - mapped.y) / epsilon;
    const determinant = dx * ey - ex * dy;
    if (Math.abs(determinant) < 1e-10) break;
    const errorX = mapped.x - point.x;
    const errorY = mapped.y - point.y;
    x -= (errorX * ey - errorY * ex) / determinant;
    y -= (dx * errorY - dy * errorX) / determinant;
  }
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
}

export function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 520 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = image.width * scale;
        canvas.height = image.height * scale;
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/** Makes only white background connected to the image edge transparent. */
export function removeWhite(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = imageData.data;
      const width = canvas.width;
      const height = canvas.height;
      const seen = new Uint8Array(width * height);
      const stack = [];
      const push = (index) => {
        const offset = index * 4;
        if (
          !seen[index] &&
          pixels[offset + 3] > 0 &&
          Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]) >= 228
        ) {
          seen[index] = 1;
          stack.push(index);
        }
      };
      for (let x = 0; x < width; x++) {
        push(x);
        push((height - 1) * width + x);
      }
      for (let y = 0; y < height; y++) {
        push(y * width);
        push(y * width + width - 1);
      }
      while (stack.length) {
        const index = stack.pop();
        pixels[index * 4 + 3] = 0;
        const x = index % width;
        const y = Math.floor(index / width);
        if (x > 0) push(index - 1);
        if (x < width - 1) push(index + 1);
        if (y > 0) push(index - width);
        if (y < height - 1) push(index + width);
      }
      context.putImageData(imageData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    image.src = src;
  });
}
