// Typefaces for text on garments; loaded with the studio only
import '@fontsource/pacifico/400';
import '@fontsource/permanent-marker/400';
import '@fontsource/playfair-display/700';
import '@fontsource/playfair-display/700-italic';
import '@fontsource/noto-nastaliq-urdu/700';

/** The text styles customers choose from: what each is good for is in its name. */
export const FONTS = [
  { k: 'team', name: 'Team', family: 'Big Shoulders Display', weight: 800, upper: true },
  { k: 'clean', name: 'Clean', family: 'Familjen Grotesk', weight: 600 },
  { k: 'script', name: 'Script', family: 'Pacifico', weight: 400 },
  { k: 'marker', name: 'Marker', family: 'Permanent Marker', weight: 400 },
  { k: 'classic', name: 'Classic', family: 'Playfair Display', weight: 700, style: 'italic' },
  // Urdu in Nastaliq, the calligraphy Naqsh is named after: written right to left, with tall letters and deep tails
  {
    k: 'urdu',
    name: 'اردو',
    label: 'Urdu calligraphy',
    family: 'Noto Nastaliq Urdu',
    weight: 700,
    rtl: true,
    tall: true,
  },
  // Lettering for other scripts, used when the translator writes in them. They show among the chips only while
  // chosen, and their fonts load the first time they're needed (only the characters used are downloaded).
  {
    k: 'naskh',
    name: 'عربي',
    label: 'Arabic lettering',
    family: 'Noto Naskh Arabic',
    weight: 700,
    rtl: true,
    mid: true,
    script: true,
    load: () => import('@fontsource/noto-naskh-arabic/700.css'),
  },
  {
    k: 'deva',
    name: 'हिन्दी',
    label: 'Hindi lettering',
    family: 'Noto Sans Devanagari',
    weight: 700,
    mid: true,
    script: true,
    load: () => import('@fontsource/noto-sans-devanagari/700.css'),
  },
  {
    k: 'beng',
    name: 'বাংলা',
    label: 'Bengali lettering',
    family: 'Noto Sans Bengali',
    weight: 700,
    mid: true,
    script: true,
    load: () => import('@fontsource/noto-sans-bengali/700.css'),
  },
  {
    k: 'sc',
    name: '中文',
    label: 'Chinese lettering',
    family: 'Noto Sans SC',
    weight: 700,
    script: true,
    load: () => import('@fontsource/noto-sans-sc/700.css'),
  },
  {
    k: 'jp',
    name: '日本語',
    label: 'Japanese lettering',
    family: 'Noto Sans JP',
    weight: 700,
    script: true,
    load: () => import('@fontsource/noto-sans-jp/700.css'),
  },
  {
    k: 'kr',
    name: '한국어',
    label: 'Korean lettering',
    family: 'Noto Sans KR',
    weight: 700,
    script: true,
    load: () => import('@fontsource/noto-sans-kr/700.css'),
  },
  {
    k: 'noto',
    name: 'Кириллица',
    label: 'Cyrillic lettering',
    family: 'Noto Sans',
    weight: 700,
    script: true,
    load: () => import('@fontsource/noto-sans/700.css'),
  },
];

// letters beyond plain English (ş, é, ß, Cyrillic…) that a display face may not have: Noto Sans fills them in
const loadFallback = () => import('@fontsource/noto-sans/700.css');
/** Loads a lettering's font file (and the fallback for accented letters) before it is drawn or shown. */
export async function loadFont(f, text = '') {
  const jobs = [];
  if (f && f.load) jobs.push(f.load());
  if (/[^ -~\s]/.test(text) && !f?.rtl) jobs.push(loadFallback());
  await Promise.all(jobs).catch(() => {});
}
export const TEXT_COLORS = ['#1b1b1f', '#ffffff', '#c8102e', '#1d2357', '#f3d64b', '#1f7a47'];
export const MAX_TEXT = 40;

const font = (f, px) =>
  `${f.style || 'normal'} ${f.weight} ${px}px "${f.family}", "Noto Sans", sans-serif`;

/**
 * Draws text as a transparent PNG, large enough to print sharp (about 220 px letters), trimmed to the ink.
 * A line break makes a second line. An outline in a contrasting colour keeps text readable on any fabric.
 */
export async function renderText({ value, font: fk, color, outline }) {
  const f = FONTS.find((x) => x.k === fk) || FONTS[0],
    px = 220,
    lines = String(value || '')
      .slice(0, MAX_TEXT)
      .split('\n')
      .slice(0, 2)
      .map((l) => (f.upper ? l.toUpperCase() : l))
      .filter((l, i) => l.trim() || i === 0);
  await loadFont(f, lines.join(' '));
  try {
    await document.fonts.load(font(f, px), lines.join(' ') || 'A');
  } catch {
    /* fall back to whatever the browser has */
  }
  const m = document.createElement('canvas').getContext('2d');
  m.font = font(f, px);
  // Nastaliq letters climb high and their tails hang low, so its lines need much more room
  const lineH = px * (f.tall ? 1.9 : f.mid ? 1.5 : 1.12),
    stroke = outline ? Math.round(px * 0.09) : 0,
    pad = Math.round(px * (f.tall ? 0.9 : f.mid ? 0.5 : 0.35)) + stroke,
    w = Math.ceil(Math.max(1, ...lines.map((l) => m.measureText(l).width))) + pad * 2,
    h = Math.ceil(lineH * lines.length) + pad * 2,
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = font(f, px);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (f.rtl) g.direction = 'rtl';
  g.lineJoin = 'round';
  lines.forEach((l, i) => {
    const y = pad + lineH * (i + 0.5);
    if (stroke) {
      g.strokeStyle = outline;
      g.lineWidth = stroke * 2;
      g.strokeText(l, w / 2, y);
    }
    g.fillStyle = color;
    g.fillText(l, w / 2, y);
  });
  // trim to the ink, keeping a small margin
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const mg = 6,
    o = document.createElement('canvas');
  x0 = Math.max(0, x0 - mg);
  y0 = Math.max(0, y0 - mg);
  o.width = Math.min(w, x1 + mg + 1) - x0;
  o.height = Math.min(h, y1 + mg + 1) - y0;
  o.getContext('2d').drawImage(c, -x0, -y0);
  return o.toDataURL('image/png');
}

/** A colour that stands out against both the text and the fabric, for the outline. */
export const outlineFor = (color) => {
  const n = parseInt(color.slice(1), 16),
    l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 140 ? '#1b1b1f' : '#ffffff';
};
