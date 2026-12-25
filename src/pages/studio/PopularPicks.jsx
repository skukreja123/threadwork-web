import { useEffect, useState } from 'react';
import { api, imgSrc } from '@/api/client';
import { TOPICS, isDark, pickPng, pickUrl } from '@/lib/design/picks';

/*
  Studio: Popular picks. Ready-made pictures by topic, made for print or for embroidery, managed in Admin → Picks.
  On dark fabric, a pick shows its dark-fabric picture (white outlines) when it has one.
*/
const KINDS = [
  ['all', 'All'],
  ['print', 'Print'],
  ['embroidery', 'Embroidery'],
];
const FEW = 6; // picks shown before Show all

/**
 * @param {object} p
 * @param {(src: string, extra: object) => void} p.onAdd adds the picture to the garment
 * @param {boolean} p.disabled the side is full
 * @param {string} p.fabric the fabric colour, #rrggbb
 */
export default function PopularPicks({ onAdd, disabled, fabric }) {
  const [picks, setPicks] = useState(null),
    [topic, setTopic] = useState(null),
    [kind, setKind] = useState('all'),
    [more, setMore] = useState(false),
    [err, setErr] = useState('');
  useEffect(() => {
    api
      .picks()
      .then(setPicks)
      .catch(() => setPicks([]));
  }, []);
  if (!picks || !picks.length) return null;

  const dark = isDark(fabric),
    topics = TOPICS.filter((t) => picks.some((p) => p.topic === t)),
    on = topics.includes(topic) ? topic : topics[0],
    list = picks.filter((p) => p.topic === on && (kind === 'all' || p.kind === kind)),
    shown = more ? list : list.slice(0, FEW);
  const use = async (p) => {
    setErr('');
    try {
      const url = pickUrl(p, dark),
        src = await pickPng(url);
      // remember both pictures and the one in use, so the pick can follow a change of fabric colour
      onAdd(src, {
        mode: p.kind,
        pick: { light: p.image_url, dark: p.dark_image_url || null },
        pickOn: url,
      });
    } catch (e) {
      setErr(e.message);
    }
  };
  const choose = (set) => (v) => {
    set(v);
    setMore(false);
  };
  return (
    <section className="picks" aria-labelledby="picks-h">
      <h3 id="picks-h">Popular picks</h3>
      <p className="hint small">Tap one to add it, then move it, resize it or add your name.</p>
      <div className="picks-tabs" role="tablist" aria-label="Topics">
        {topics.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={on === t}
            className={on === t ? 'on' : ''}
            onClick={() => choose(setTopic)(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="picks-kinds" role="group" aria-label="Made for">
        {KINDS.map(([k, l]) => (
          <button
            key={k}
            aria-pressed={kind === k}
            className={kind === k ? 'on' : ''}
            onClick={() => choose(setKind)(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="mu small">
          No {kind} picks in {on} yet.
        </p>
      ) : (
        <ul className={'picks-grid' + (dark ? ' dark' : '')}>
          {shown.map((p) => (
            <li key={p.id}>
              <button
                className="pick"
                disabled={disabled}
                onClick={() => use(p)}
                aria-label={`Add ${p.name}, made for ${p.kind}`}
              >
                <span className="pick-img">
                  <img src={imgSrc(pickUrl(p, dark))} alt="" loading="lazy" />
                </span>
                <span className="pick-name">{p.name}</span>
                <span className={'pick-kind ' + p.kind}>
                  {p.kind === 'embroidery' ? 'Embroidery' : 'Print'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {list.length > FEW && (
        <button
          className="textbtn picks-more"
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
        >
          {more ? 'Show fewer' : `Show all ${list.length}`}
        </button>
      )}
      {err && <p className="err">{err}</p>}
    </section>
  );
}
