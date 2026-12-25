import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { NAQSH_PATH, NAQSH_VIEWBOX } from './naqshMark';
import Flat from './Flat';
import { api, imgSrc } from './api';
import { useAuth } from './auth';
import { go } from './App';
import Safe3D from './Safe3D';

/* the little badge the hero shirt wears: thread-orange ring, indigo letters */
const makeMark = () =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#F3D64B"/><circle cx="50" cy="50" r="38" fill="none" stroke="#1D2357" stroke-width="2.5" stroke-dasharray="5 4"/><svg x="20" y="22" width="60" height="56" viewBox="${NAQSH_VIEWBOX}"><path fill="#1D2357" d="${NAQSH_PATH}"/></svg></svg>`
  );
const SPOTS = [
  { k: 'left chest', x: 245, y: 140, s: 54 },
  { k: 'centre chest', x: 200, y: 195, s: 104 },
  { k: 'right shoulder', x: 145, y: 96, s: 48 },
  { k: 'sleeve', x: 328, y: 122, s: 42 },
];
const STEPS = [
  [
    'Choose a piece',
    'T-shirt, polo, oversized tee, hoodie, women’s top or crop tank, in white or black.',
  ],
  [
    'Place your picture',
    'Upload one, take it from a photo, type a name, have AI draw it, or start from a ready design.',
  ],
  [
    'Pick a finish and order',
    'Print or embroidery for each side. We make it and send it to your door.',
  ],
];
const PLANS = [
  { n: 'Free', p: 'Rs. 0', f: ['2 AI pictures', 'Upload your own pictures', 'Print on any piece'] },
  {
    n: 'Creator',
    p: 'Rs. 999',
    per: 'a month',
    f: ['30 AI pictures a month', 'Embroidery previews', 'Priority production'],
    hot: 1,
  },
  {
    n: 'Studio',
    p: 'Rs. 2,499',
    per: 'a month',
    f: ['Unlimited AI pictures', 'Bulk order pricing', 'A dedicated contact'],
  },
];
const FAQ = [
  [
    'Can I put a design on the front and the back?',
    'Yes. Switch between Front and Back in the designer, or just turn the shirt round, and add one picture to each side.',
  ],
  [
    'What’s the difference between print and embroidery?',
    'Print is ink pressed into the fabric: smooth, and good for photos and detail. Embroidery is stitched thread with a raised finish, best for logos and bold shapes. It costs Rs. 400 more per design.',
  ],
  [
    'Can I upload my own picture?',
    'Yes, any image from your phone or computer. You can also have AI draw one. Free accounts get 2 AI pictures.',
  ],
  [
    'Do I need an account to order?',
    'Yes, you log in to place an order, so you can follow it and find it later.',
  ],
];

/** A garment card that leans toward the pointer, like picking a shirt off the rail. */
function Card({ p, open }) {
  const tilt = (e) => {
    const r = e.currentTarget.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty('--ry', x * 10 + 'deg');
    e.currentTarget.style.setProperty('--rx', -y * 8 + 'deg');
  };
  const reset = (e) => {
    e.currentTarget.style.setProperty('--ry', '0deg');
    e.currentTarget.style.setProperty('--rx', '0deg');
  };
  return (
    <button className="pcard" onClick={open} onPointerMove={tilt} onPointerLeave={reset}>
      <span className="pic">
        {p.imageUrl ? (
          <img src={imgSrc(p.imageUrl)} alt="" />
        ) : (
          <Flat pid={p.base} color={p.color} />
        )}
      </span>
      <span className="meta">
        <span className="pname">{p.name}</span>
        <span className="mu">{p.section}</span>
      </span>
      <span className="swing" aria-label={'Rs. ' + Number(p.price).toLocaleString()}>
        <i aria-hidden="true" />
        Rs. {Number(p.price).toLocaleString()}
      </span>
    </button>
  );
}

/**
 * Top designs: the gallery's most-ordered ready designs, in a row that scrolls sideways (swipe, arrows, or the
 * tape-measure bar under it). Hidden until there are designs to show.
 */
function TopDesigns() {
  const [list, setList] = useState(null),
    row = useRef(null),
    tape = useRef(null),
    // where the row is scrolled to: the visible share and its start, as fractions of the whole row
    [view, setView] = useState({ size: 1, at: 0 }),
    edge = { start: view.at < 0.01, end: view.at + view.size > 0.99 };
  useEffect(() => {
    api.designs
      .gallery()
      .then((l) => setList(l.slice(0, 12)))
      .catch(() => setList([]));
  }, []);
  const look = () => {
    const r = row.current;
    if (r) setView({ size: r.clientWidth / r.scrollWidth, at: r.scrollLeft / r.scrollWidth });
  };
  useEffect(() => {
    look();
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, [list]);
  // the tape measure: drag its yellow part, or press anywhere on it, to scroll the row there
  const fromTape = (e, grab) => {
    const t = tape.current.getBoundingClientRect(),
      r = row.current,
      f = (e.clientX - t.left) / t.width - grab;
    r.scrollLeft = Math.max(0, Math.min(1 - view.size, f)) * r.scrollWidth;
  };
  const tapeDown = (e) => {
    const t = tape.current.getBoundingClientRect(),
      f = (e.clientX - t.left) / t.width,
      on = f >= view.at && f <= view.at + view.size,
      grab = on ? f - view.at : view.size / 2; // keep the point under the finger where it was grabbed
    const r = row.current;
    r.style.scrollSnapType = 'none'; // follow the finger exactly; snap again on release
    r.style.scrollBehavior = 'auto';
    fromTape(e, grab);
    const move = (ev) => fromTape(ev, grab),
      up = () => {
        r.style.scrollSnapType = '';
        r.style.scrollBehavior = '';
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const tapeKey = (e) => {
    const k = { ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[e.key];
    if (k) {
      e.preventDefault();
      step(k);
    }
  };
  const step = (dir) => {
    const r = row.current;
    if (!r) return;
    const card = r.querySelector('.tcard'),
      by = card ? card.offsetWidth + 18 : r.clientWidth * 0.8;
    r.scrollBy({
      left: dir * by * Math.max(1, Math.floor(r.clientWidth / by) - 1),
      behavior: 'smooth',
    });
  };
  if (!list || !list.length) return null;
  return (
    <section id="top-designs" className="wrap sec tops" aria-labelledby="tops-h">
      <div className="tops-head">
        <div>
          <h2 id="tops-h">Top designs</h2>
          <p className="sub">The designs people order most. Start from one and make it yours.</p>
        </div>
        <div className="tops-nav">
          <button
            type="button"
            aria-label="Earlier designs"
            disabled={edge.start}
            onClick={() => step(-1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="More designs"
            disabled={edge.end}
            onClick={() => step(1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <Link to="/designs" className="textbtn">
            See all designs
          </Link>
        </div>
      </div>
      <ol
        className="tops-row"
        id="top-designs-row"
        ref={row}
        onScroll={look}
        tabIndex={0}
        aria-label="Top designs, scroll sideways"
      >
        {list.map((d, i) => (
          <li key={d.id} className="tcard">
            <Link to={`/design/${d.product_id}?design=${d.id}`} className="tlink">
              <div className="tprev">
                {d.preview_url ? (
                  <img
                    src={imgSrc(d.preview_url)}
                    alt={`${d.name} on the ${d.product_name}`}
                    loading="lazy"
                  />
                ) : null}
                <span className="trank" aria-label={'Number ' + (i + 1)}>
                  {i + 1}
                </span>
              </div>
              <div className="tbody">
                <h3>{d.name}</h3>
                <p className="mu">
                  {d.product_name}
                  {d.uses > 0 ? `, ordered ${d.uses} time${d.uses > 1 ? 's' : ''}` : ''}
                </p>
                <span className="tuse">Use this design</span>
              </div>
            </Link>
          </li>
        ))}
      </ol>
      {view.size < 0.999 && (
        <div
          className="tops-tape"
          ref={tape}
          role="scrollbar"
          aria-label="Scroll the top designs"
          aria-controls="top-designs-row"
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((view.at / Math.max(0.001, 1 - view.size)) * 100)}
          tabIndex={0}
          onPointerDown={tapeDown}
          onKeyDown={tapeKey}
        >
          <span
            className="tops-thumb"
            style={{ left: view.at * 100 + '%', width: view.size * 100 + '%' }}
          />
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const nav = useNavigate(),
    { hash } = useLocation(),
    { user, openLogin } = useAuth();
  const mark = useMemo(makeMark, []);
  const [list, setList] = useState(null),
    [loadErr, setLoadErr] = useState(''),
    [sec, setSec] = useState('All'),
    [i, setI] = useState(0),
    [toast, setToast] = useState('');
  const [cf, setCf] = useState({ name: '', email: '', body: '' }),
    [sent, setSent] = useState('');
  const load = () => {
    setLoadErr('');
    api
      .products()
      .then(setList)
      .catch((e) =>
        setLoadErr(
          e.message === 'Failed to fetch'
            ? 'The shop server isn’t answering. Start the backend, then try again.'
            : e.message
        )
      );
  };
  useEffect(load, []);
  useEffect(() => {
    if (!hash) return;
    requestAnimationFrame(() =>
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
    );
  }, [hash]);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((v) => (v + 1) % SPOTS.length), 3400);
    return () => clearInterval(t);
  }, []);
  const q = SPOTS[i],
    emb = i % 2 === 1,
    designs = {
      front: { src: mark, x: q.x, y: q.y, size: q.s, mode: emb ? 'embroidery' : 'print' },
      back: null,
    };
  const shown = (list || []).filter(
    (p) => p.active !== false && (sec === 'All' || p.section === sec)
  );
  const send = async () => {
    try {
      await api.message(cf);
      setSent('Message sent. We’ll reply to ' + cf.email + '.');
    } catch (e) {
      setSent('Your message wasn’t sent: ' + e.message);
    }
  };
  const pick = (p) => {
    if (!user) return openLogin();
    setToast(p.n + ' plan chosen. Payments open soon; we’ll email you when they do.');
    setTimeout(() => setToast(''), 3600);
  };
  return (
    <main>
      <section className="hero">
        <div className="wrap hero-in">
          <div className="hero-copy">
            <h1>
              <span>Put your picture</span> <span>on a shirt.</span> <span>Turn it round</span>{' '}
              <span>before you buy.</span>
            </h1>
            <p className="lead">
              Pick a tee, polo or hoodie, add your own picture or one drawn by AI, and drag it
              exactly where it should go, front and back. Printed or embroidered, then sent to your
              door.
            </p>
            <div className="hero-cta">
              <button className="btn chalk lg" onClick={() => go('collection')}>
                Start designing
              </button>
              <Link className="textbtn light" to="/how-it-works">
                How it works
              </Link>
            </div>
          </div>
          <div className="hero-stage">
            {/* three.js arrives after the page is on screen; until then, or without 3D, the flat drawing shows */}
            <Safe3D
              fallback={
                <Flat pid="tee" color="#f2f1ec" design={designs.front} className="hero-flat" />
              }
              pid="tee"
              color="#f2f1ec"
              designs={designs}
              view="front"
              animate
            />
            <p className="chalkline" aria-live="off">
              {emb ? 'Embroidered' : 'Printed'} on the {q.k}
            </p>
          </div>
        </div>
        <div className="tape" aria-hidden="true" />
      </section>

      <section id="collection" className="wrap sec">
        <div className="head">
          <div>
            <h2>The collection</h2>
            <p className="sub">Open any piece to start designing on it.</p>
          </div>
          <div className="seg" role="group" aria-label="Show">
            {['All', 'Men', 'Women'].map((t) => (
              <button
                key={t}
                aria-pressed={sec === t}
                className={sec === t ? 'on' : ''}
                onClick={() => setSec(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {loadErr && (
          <div className="notice">
            <p className="err">{loadErr}</p>
            <button className="btn ghost" onClick={load}>
              Try again
            </button>
          </div>
        )}
        <div className="rack">
          {!loadErr && !list && [0, 1, 2, 3].map((k) => <div key={k} className="skel" />)}
          {shown.map((p) => (
            <Card key={p.id} p={p} open={() => nav('/design/' + p.id)} />
          ))}
        </div>
        {list && !shown.length && <p className="mu">Nothing in this section yet.</p>}
      </section>

      <TopDesigns />

      <section id="how" className="wrap sec">
        <h2>How it works</h2>
        <ol className="howto">
          {STEPS.map((t, k) => (
            <li key={k}>
              <span className="num">{k + 1}</span>
              <h3>{t[0]}</h3>
              <p className="mu">{t[1]}</p>
            </li>
          ))}
        </ol>
        <p className="howmore">
          <Link to="/how-it-works">See every step, with pictures</Link>
        </p>
      </section>

      <section className="wrap sec finishes">
        <div>
          <h2>Two ways to put it on</h2>
          <p className="sub">Choose for the front and the back separately.</p>
        </div>
        <div className="swatch-pair">
          <figure className="fabric">
            <div className="sample print" aria-hidden="true">
              TW
            </div>
            <figcaption>
              <b>Print</b>
              <span>Ink pressed into the cotton. Best for photos and fine detail.</span>
            </figcaption>
          </figure>
          <figure className="fabric">
            <div className="sample emb" aria-hidden="true">
              TW
            </div>
            <figcaption>
              <b>Embroidery</b>
              <span>
                Raised, stitched thread. Best for logos and bold shapes. Rs. 400 more per design.
              </span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="plans" className="wrap sec">
        <h2>Plans</h2>
        <p className="sub">Every account starts with 2 AI pictures. Upgrade when you want more.</p>
        <div className="plans">
          {PLANS.map((p) => (
            <div key={p.n} className={'plan' + (p.hot ? ' hot' : '')}>
              {p.hot && <span className="badge">Most chosen</span>}
              <h3>{p.n}</h3>
              <div className="price">
                {p.p}
                {p.per && <small> {p.per}</small>}
              </div>
              <ul>
                {p.f.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <button
                className={'btn full' + (p.hot ? ' chalk' : ' ghost')}
                onClick={() => pick(p)}
              >
                Choose {p.n}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap sec narrow">
        <h2>Questions</h2>
        <div className="faq">
          {FAQ.map((f) => (
            <details key={f[0]}>
              <summary>{f[0]}</summary>
              <p>{f[1]}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="contact" className="wrap sec contact">
        <div>
          <h2>Write to us</h2>
          <p className="sub">
            Questions about an order, or a quote for 20 shirts or more? We reply by email.
          </p>
        </div>
        <div className="form">
          {sent ? (
            <p role="status">{sent}</p>
          ) : (
            <>
              <label htmlFor="cn">Name</label>
              <input
                id="cn"
                autoComplete="name"
                value={cf.name}
                onChange={(e) => setCf({ ...cf, name: e.target.value })}
              />
              <label htmlFor="ce">Email</label>
              <input
                id="ce"
                type="email"
                autoComplete="email"
                value={cf.email}
                onChange={(e) => setCf({ ...cf, email: e.target.value })}
              />
              <label htmlFor="cm">Message</label>
              <textarea
                id="cm"
                rows="4"
                value={cf.body}
                onChange={(e) => setCf({ ...cf, body: e.target.value })}
              />
              <button className="btn" disabled={!cf.name || !cf.email || !cf.body} onClick={send}>
                Send message
              </button>
            </>
          )}
        </div>
      </section>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
