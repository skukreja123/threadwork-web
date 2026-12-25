import { useState } from 'react';

/*
  Studio: Popular picks. Ready-made pictures for her and for him, made for print or for embroidery.
  The art is in src/assets/picks: add an SVG or PNG there and a line to PICKS to add a pick.
*/
const FILES = import.meta.glob('@/assets/picks/*.{svg,png}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const art = (name) => Object.entries(FILES).find(([path]) => path.endsWith('/' + name))?.[1];

// kind: what it is made for. Embroidery picks have flat colours and clean edges, so they print well too.
export const PICKS = [
  { file: 'her-daisies.svg', name: 'Daisies', group: 'her', kind: 'embroidery' },
  { file: 'her-butterfly.svg', name: 'Butterfly', group: 'her', kind: 'embroidery' },
  { file: 'her-strawberry.svg', name: 'Strawberry', group: 'her', kind: 'embroidery' },
  { file: 'her-moon.svg', name: 'Moon and stars', group: 'her', kind: 'embroidery' },
  { file: 'her-blossom.svg', name: 'Cherry blossom', group: 'her', kind: 'print' },
  { file: 'her-tulips.svg', name: 'Tulips', group: 'her', kind: 'print' },
  { file: 'him-mountain.svg', name: 'Mountain badge', group: 'him', kind: 'embroidery' },
  { file: 'him-cricket.svg', name: 'Cricket', group: 'him', kind: 'embroidery' },
  { file: 'him-bolt.svg', name: 'Lightning patch', group: 'him', kind: 'embroidery' },
  { file: 'him-compass.svg', name: 'Compass', group: 'him', kind: 'embroidery' },
  { file: 'him-planet.svg', name: 'Planet', group: 'him', kind: 'print' },
  { file: 'him-sunset.svg', name: 'Retro sunset', group: 'him', kind: 'print' },
]
  .map((p) => ({ ...p, url: art(p.file) }))
  .filter((p) => p.url);

const GROUPS = [
  ['her', 'For her'],
  ['him', 'For him'],
];
const KINDS = [
  ['all', 'All'],
  ['print', 'Print'],
  ['embroidery', 'Embroidery'],
];

/** The pick as a sharp 1024 px PNG, the same kind of picture as an upload. */
function toPng(url) {
  return new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 1024;
      c.getContext('2d').drawImage(im, 0, 0, 1024, 1024);
      ok(c.toDataURL('image/png'));
    };
    im.onerror = () => fail(new Error('That picture could not be loaded. Try another.'));
    im.src = url;
  });
}

/**
 * @param {object} p
 * @param {(src: string, extra: object) => void} p.onAdd adds the picture to the garment
 * @param {boolean} p.disabled the side is full
 */
export default function PopularPicks({ onAdd, disabled }) {
  const [group, setGroup] = useState('her'),
    [kind, setKind] = useState('all'),
    [err, setErr] = useState('');
  const list = PICKS.filter((p) => p.group === group && (kind === 'all' || p.kind === kind));
  const use = async (p) => {
    setErr('');
    try {
      onAdd(await toPng(p.url), { mode: p.kind });
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <section className="picks" aria-labelledby="picks-h">
      <div className="picks-head">
        <h3 id="picks-h">Popular picks</h3>
        <div className="picks-tabs" role="tablist" aria-label="Who it's for">
          {GROUPS.map(([k, l]) => (
            <button
              key={k}
              role="tab"
              aria-selected={group === k}
              className={group === k ? 'on' : ''}
              onClick={() => setGroup(k)}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <p className="hint small">Tap one to add it, then move it, resize it or add your name.</p>
      <div className="picks-kinds" role="group" aria-label="Made for">
        {KINDS.map(([k, l]) => (
          <button
            key={k}
            aria-pressed={kind === k}
            className={kind === k ? 'on' : ''}
            onClick={() => setKind(k)}
          >
            {l}
          </button>
        ))}
      </div>
      <ul className="picks-grid">
        {list.map((p) => (
          <li key={p.file}>
            <button
              className="pick"
              disabled={disabled}
              onClick={() => use(p)}
              aria-label={`Add ${p.name}, made for ${p.kind}`}
            >
              <span className="pick-img">
                <img src={p.url} alt="" loading="lazy" />
              </span>
              <span className="pick-name">{p.name}</span>
              <span className={'pick-kind ' + p.kind}>
                {p.kind === 'embroidery' ? 'Embroidery' : 'Print'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {err && <p className="err">{err}</p>}
    </section>
  );
}
