import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { fileToDataUrl } from '@/lib/garment/shapes';
import { handOver } from '@/lib/design/handoff';
import { go } from '@/utils/scroll';

/*
  Homepage: "Saw a print you love? Snap it. Tap it. Wear it." The From a photo tool, shown working
  (a fabric, a tap on one leaf, the leaf on a shirt) with a button that goes straight to it.
*/

// the fabric: our own leaf print, on a pale swatch (x, y, turn, colour)
const LEAVES = [
  [62, 70, -30, '#3f9d62'],
  [150, 52, 25, '#2fa3a8'],
  [204, 128, -10, '#3f9d62'],
  [84, 168, 40, '#2fa3a8'],
  [170, 214, -40, '#3f9d62'],
];
const leaf = (x, y, turn, colour, cls) => (
  <g className={cls} transform={`translate(${x} ${y}) rotate(${turn})`} key={x + '-' + y}>
    <path d="M0 -34 C18 -20 18 20 0 34 C-18 20 -18 -20 0 -34Z" fill={colour} />
    <path d="M0 -28 L0 28" stroke="#1f5b3a" strokeWidth="2.5" strokeLinecap="round" />
  </g>
);

/** The three steps, drawn: tap one leaf on the fabric, it lifts off and lands on the shirt. */
function Demo() {
  return (
    <svg
      className="snap-demo"
      viewBox="0 0 520 300"
      role="img"
      aria-label="A tap on one leaf of a printed fabric, and the leaf placed on a T-shirt"
    >
      {/* the shirt first, so the leaf lands on top of it */}
      <path
        className="snap-shirt"
        d="M352 70 L394 54 C402 70 438 70 446 54 L488 70 L506 116 L478 126 L470 110 L470 262 L370 262 L370 110 L362 126 L334 116Z"
      />
      <rect x="14" y="14" width="250" height="272" rx="18" fill="#dfe9f2" />
      <g>
        {LEAVES.map(([x, y, t, c]) => leaf(x, y, t, c))}
        <circle cx="222" cy="44" r="16" fill="#e0679b" />
        <circle cx="40" cy="250" r="12" fill="#f3c74f" />
        <circle cx="236" cy="258" r="10" fill="#e0679b" />
      </g>
      {/* everything but the tapped leaf dims once it is picked */}
      <rect className="snap-dim" x="14" y="14" width="250" height="272" rx="18" fill="#141943" />
      {/* the tapped leaf: picked, lifted, carried to the shirt */}
      <g className="snap-pick">{leaf(204, 128, -10, '#3f9d62')}</g>
      <circle className="snap-tap" cx="204" cy="128" r="16" />
    </svg>
  );
}

export default function SnapTapWear({ products }) {
  const nav = useNavigate(),
    [err, setErr] = useState(''),
    [waitPiece, setWaitPiece] = useState(false);
  const chosen = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    try {
      handOver(await fileToDataUrl(f));
      const first = (products || []).find((p) => p.active !== false);
      if (first) nav('/design/' + first.id);
      else {
        // the shop is still loading: the photo waits for whichever piece they open
        setWaitPiece(true);
        go('collection');
      }
    } catch (x) {
      setErr(x.message);
    }
  };
  return (
    <section id="snap" className="wrap sec snap" aria-labelledby="snap-h">
      <div className="snap-copy">
        <h2 id="snap-h">Saw a print you love? Snap it. Tap it. Wear it.</h2>
        <p className="sub">
          Take any shape from a photo, like one leaf from a pattern, and put it on your shirt in
          seconds. It all happens on your phone: your photo isn’t uploaded unless you order.
        </p>
        <ol className="snap-steps">
          <li>
            <span>
              <b>Snap</b> a photo of the print
            </span>
          </li>
          <li>
            <span>
              <b>Tap</b> the part you want
            </span>
          </li>
          <li>
            <span>
              <b>Wear</b> it: printed or embroidered
            </span>
          </li>
        </ol>
        <label className="btn lg snap-try">
          Try it with a photo
          <input type="file" accept="image/*" onChange={chosen} />
        </label>
        {waitPiece && (
          <p className="snap-note" role="status">
            Got your photo. Choose a piece above, and it opens there.
          </p>
        )}
        {err && <p className="err">{err}</p>}
        <p className="mu small">Only use designs you made or have permission to use.</p>
      </div>
      <Demo />
    </section>
  );
}
