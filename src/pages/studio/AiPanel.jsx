import { useEffect, useRef, useState } from 'react';

/*
  Studio: Draw with AI. A box to describe the picture, a style to draw it in, ideas to start from,
  and while the picture is being made, an embroidery hoop that stitches itself with the steps written under it.
*/

// what each style adds to the description (the server adds its own print-friendly instructions after it)
const STYLES = [
  ['any', 'Any style', ''],
  ['flat', 'Flat colours', ', in flat bold colours with clean edges'],
  ['line', 'Line art', ', as simple line art with even outlines'],
  ['badge', 'Badge', ', as a round badge or patch with a border'],
  ['truck', 'Truck art', ', in Pakistani truck-art style with bright colours and floral borders'],
  ['hand', 'Hand-drawn', ', as a playful hand-drawn sketch'],
];
const IDEAS = [
  'A peacock with its tail open',
  'A cup of chai with steam rising',
  'Mountains under a crescent moon',
  'A rickshaw seen from the front',
];
// the steps the hoop shows while the picture is made, and when each starts (ms)
const STEPS = [
  [0, 'Reading your idea'],
  [2500, 'Sketching the shape'],
  [6000, 'Stitching in the colours'],
  [11000, 'Cutting away the background'],
];
export const MAX_PROMPT = 400; // the server allows 500, which leaves room for the style

/** One flower outline, stitched with a running stitch while the picture is made. */
const PATH =
  'M60 22 C70 22 74 36 70 46 C80 40 96 44 96 56 C96 68 80 72 70 66 C74 76 70 92 60 92 C50 92 46 76 50 66 C40 72 24 68 24 56 C24 44 40 40 50 46 C46 36 50 22 60 22 Z';

/**
 * @param {object} p
 * @param {(prompt: string) => Promise<{src: string, remaining?: number} | null>} p.onDraw makes the picture and
 *   adds it to the garment; resolves null when nothing was drawn (for example, the customer has to log in first)
 * @param {boolean} p.disabled the side is full
 * @param {string} p.side the side the picture goes on, for the message after it's added
 * @param {{used: number, limit: number|null}} [p.allowance] this month's AI pictures, from the plan
 * @param {boolean} [p.pro] the customer has Naqsh Pro
 * @param {() => void} [p.onUpgrade] shows Naqsh Pro
 */
export default function AiPanel({ onDraw, disabled, side, allowance, pro, onUpgrade }) {
  const [text, setText] = useState(''),
    [style, setStyle] = useState('any'),
    [state, setState] = useState('idle'), // idle | drawing | done
    [step, setStep] = useState(0),
    [err, setErr] = useState(''),
    [made, setMade] = useState(null),
    [madeOn, setMadeOn] = useState(side), // the side it went on: the customer may turn the garment afterwards
    box = useRef(null);
  const busy = state === 'drawing',
    ready = text.trim().length > 0 && !busy && !disabled;

  // the box grows with the description, up to about six lines
  useEffect(() => {
    const b = box.current;
    if (!b) return;
    b.style.height = 'auto';
    b.style.height = Math.min(b.scrollHeight, 160) + 'px';
  }, [text]);

  // move through the steps while the picture is made
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const timers = STEPS.slice(1).map(([at], i) => setTimeout(() => setStep(i + 1), at));
    return () => timers.forEach(clearTimeout);
  }, [busy]);

  const draw = async () => {
    if (!ready) return;
    setErr('');
    setState('drawing');
    const on = side;
    try {
      const suffix = STYLES.find(([k]) => k === style)[2];
      const r = await onDraw(text.trim() + suffix);
      if (!r) return setState('idle');
      setMade(r);
      setMadeOn(on);
      setState('done');
    } catch (e) {
      setErr(e.message);
      setState('idle');
    }
  };

  if (busy)
    return (
      <div className="ai-drawing" role="status" aria-live="polite">
        <svg className="hoop" viewBox="0 0 120 120" aria-hidden="true">
          <circle className="hoop-cloth" cx="60" cy="60" r="50" />
          <circle className="hoop-ring" cx="60" cy="60" r="53" />
          <circle className="hoop-ring inner" cx="60" cy="60" r="49" />
          <rect className="hoop-screw" x="54" y="2" width="12" height="9" rx="2" />
          <path className="hoop-guide" d={PATH} />
          <mask id="ai-stitch-mask">
            <path className="hoop-reveal" d={PATH} pathLength="100" />
          </mask>
          <path className="hoop-stitch" d={PATH} mask="url(#ai-stitch-mask)" />
          <g className="hoop-needle" style={{ offsetPath: `path('${PATH}')` }}>
            <line x1="0" y1="0" x2="16" y2="-16" />
            <circle cx="14" cy="-14" r="1.6" />
          </g>
        </svg>
        <div className="ai-steps">
          <p className="ai-step-now">{STEPS[step][1]}…</p>
          <ol aria-label="Steps">
            {STEPS.map(([, label], i) => (
              <li key={label} className={i < step ? 'done' : i === step ? 'now' : ''}>
                {label}
              </li>
            ))}
          </ol>
          <p className="ai-quote">“{text.trim()}”</p>
        </div>
      </div>
    );

  if (state === 'done' && made)
    return (
      <div className="ai-done" role="status">
        <div className="ai-done-pic">
          <img src={made.src} alt="" />
        </div>
        <div>
          <p className="ai-done-h">Added to the {madeOn}</p>
          <p className="mu small">
            Drag it on the garment to move it, or change its size in Your pictures.
            {made.remaining != null &&
              ` ${made.remaining} AI picture${made.remaining === 1 ? '' : 's'} left this month.`}
          </p>
          <div className="ai-done-acts">
            <button className="btn sm" onClick={() => setState('idle')}>
              Change the description
            </button>
            <button
              className="textbtn"
              onClick={() => {
                setText('');
                setState('idle');
              }}
            >
              Draw something new
            </button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="ai-panel">
      <label htmlFor="ai" className="lbl">
        Describe the picture
      </label>
      <div className={'ai-box' + (disabled ? ' off' : '')}>
        <textarea
          id="ai"
          ref={box}
          rows={2}
          maxLength={MAX_PROMPT}
          placeholder="A tiger made of neon lines, roaring"
          value={text}
          disabled={disabled}
          aria-describedby="ai-help"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              draw();
            }
          }}
        />
        <div className="ai-box-foot">
          <span className={'ai-count' + (text.length > MAX_PROMPT - 40 ? ' near' : '')}>
            {text.length}/{MAX_PROMPT}
          </span>
          <button className="btn ai-go" disabled={!ready} onClick={draw}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 20 L15 9" />
              <circle cx="17.5" cy="6.5" r="2.5" />
              <path d="M8 20 h-4 v-4" />
            </svg>
            Draw it
          </button>
        </div>
      </div>
      <p id="ai-help" className="hint small">
        Press Enter to draw, Shift + Enter for a new line. It takes a few seconds, and the
        background is removed for you.
      </p>
      {allowance?.limit != null && (
        <p className={'allow' + (allowance.limit - allowance.used <= 2 ? ' low' : '')}>
          {Math.max(0, allowance.limit - allowance.used)} of {allowance.limit}
          {pro ? ' Pro' : ' free'} AI pictures left this month
          {!pro && onUpgrade && (
            <button type="button" className="textbtn" onClick={onUpgrade}>
              Get more with Pro
            </button>
          )}
        </p>
      )}

      <fieldset className="ai-styles">
        <legend className="lbl">Style</legend>
        <div className="ai-chip-list">
          {STYLES.map(([k, label]) => (
            <label key={k} className={'ai-chip' + (style === k ? ' on' : '')}>
              <input
                type="radio"
                name="ai-style"
                value={k}
                checked={style === k}
                onChange={() => setStyle(k)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="ai-ideas">
        <p className="lbl">Need an idea?</p>
        <div className="ai-idea-list">
          {IDEAS.map((i) => (
            <button key={i} type="button" className="ai-idea" onClick={() => setText(i)}>
              {i}
            </button>
          ))}
        </div>
      </div>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
