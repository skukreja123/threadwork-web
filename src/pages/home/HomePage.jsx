import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { NAQSH_PATH, NAQSH_VIEWBOX } from '@/assets/naqshMark';
import Flat from '@/components/garment/Flat';
import { api } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { go } from '@/utils/scroll';
import { recall, remember } from '@/utils/cache';
import Safe3D from '@/components/garment/Safe3D';
import TopDesigns from './TopDesigns';
import SnapTapWear from './SnapTapWear';
import ProductCard from './ProductCard';
import '@fontsource/noto-nastaliq-urdu/700';
import { ORDERS_OPEN, rs } from '@/lib/plan';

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
  ORDERS_OPEN
    ? [
        'Pick a finish and order',
        'Print or embroidery for each side. We make it and send it to your door.',
      ]
    : [
        'Pick a finish and keep it',
        'Print or embroidery for each side. Save the image, send it to friends, and keep the design for when shirt orders open.',
      ],
];
const plansList = (pl) => [
  {
    n: 'Free',
    p: 'Rs. 0',
    f: [
      `${pl.free.ai} AI pictures a month`,
      `${pl.free.designs} saved designs`,
      'Every studio tool: photos, text, popular picks',
      `First ${pl.free.clean} images clean, then a small Naqsh mark`,
    ],
  },
  {
    n: 'Pro',
    p: rs(pl.price),
    per: 'a month',
    f: [
      `${pl.pro.ai} AI pictures a month`,
      `${pl.pro.designs} saved designs`,
      'Full-size images, no mark',
      'Print files ready for any printer',
    ],
    hot: 1,
  },
];
const faqList = (pl) => [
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
    `Yes, any image from your phone or computer. You can also have AI draw one: ${pl.free.ai} pictures a month on the free plan, ${pl.pro.ai} with Pro.`,
  ],
  [
    'How do I pay for Pro?',
    'By JazzCash or Easypaisa. Choose Get Pro, send the payment, and add the transaction ID in the form. Pro is switched on as soon as the payment is checked.',
  ],
  ORDERS_OPEN
    ? [
        'Do I need an account to order?',
        'Yes, you log in to place an order, so you can follow it and find it later.',
      ]
    : [
        'When can I order a shirt?',
        'Shirt orders and delivery open soon. Until then the studio is free to use: design, save and share as much as your plan allows.',
      ],
];

export default function Home() {
  const nav = useNavigate(),
    { hash } = useLocation(),
    { user, openLogin, plan, openUpgrade, plans } = useAuth(),
    PLANS = plansList(plans),
    FAQ = faqList(plans);
  const mark = useMemo(makeMark, []);
  // last visit's products show at once; fresh ones replace them when the server answers
  const [list, setList] = useState(() => recall('products')),
    [loadErr, setLoadErr] = useState(''),
    [slow, setSlow] = useState(false), // the server is taking long: it is probably waking up
    [topReady, setTopReady] = useState(false),
    [sec, setSec] = useState('All'),
    [i, setI] = useState(0),
    [toast, setToast] = useState('');
  const [cf, setCf] = useState({ name: '', email: '', body: '' }),
    [sent, setSent] = useState('');
  const load = () => {
    setLoadErr('');
    api
      .products()
      .then((l) => {
        setList(l);
        remember('products', l);
      })
      .catch((e) => {
        // with last visit's products on screen, a failed refresh is not worth an error
        if (recall('products')) return;
        setLoadErr(
          e.message === 'Failed to fetch'
            ? 'The shop isn’t answering right now. Check your connection, then try again.'
            : e.message
        );
      });
  };
  useEffect(load, []);
  useEffect(() => {
    if (list) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, [list]);
  // a link to a section (/#plans): go there, and again once the products and top designs have come in,
  // since they push the section down. Not if the visitor has started scrolling by then.
  const moved = useRef(false);
  useEffect(() => {
    moved.current = false;
    const stop = () => (moved.current = true);
    const evs = ['wheel', 'touchstart', 'keydown'];
    evs.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, stop));
  }, [hash]);
  useEffect(() => {
    if (!hash || moved.current) return;
    // straight there, like any link to a part of a page; a long smooth scroll would fight the content coming in
    requestAnimationFrame(() =>
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, !!list, topReady]);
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
    if (p.n === 'Pro') return openUpgrade('plans');
    nav('/#collection');
    setToast('Pick a piece to start designing.');
    setTimeout(() => setToast(''), 3000);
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
              exactly where it should go, front and back.{' '}
              {ORDERS_OPEN
                ? 'Printed or embroidered, then sent to your door.'
                : 'See it printed or embroidered, free.'}
            </p>
            <div className="hero-cta">
              <button className="btn chalk lg" onClick={() => go('collection')}>
                Start designing
              </button>
              <Link className="textbtn light" to="/how-it-works">
                How it works
              </Link>
            </div>
            <div className="hero-news">
              <button className="hero-new" onClick={() => go('snap')}>
                <span>New</span> Take a design from any photo
              </button>
              <Link className="hero-new" to="/founding">
                <span>Founding 100</span> A month of Pro free for our first 100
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
          {!loadErr &&
            !list &&
            [...Array(8).keys()].map((k) => (
              // the same shape as a product card, so the page doesn't move when the products arrive
              <div key={k} className="pcard pskel" aria-hidden={k > 0 || !slow}>
                <span className="pic skel">
                  {k === 0 && slow && (
                    <span className="waking" role="status">
                      Getting the shop ready. The first visit can take up to a minute.
                    </span>
                  )}
                </span>
                <span className="meta">
                  <span className="pname">&nbsp;</span>
                  <span className="mu">&nbsp;</span>
                </span>
              </div>
            ))}
          {shown.map((p) => (
            <ProductCard key={p.id} p={p} open={() => nav('/design/' + p.id)} />
          ))}
        </div>
        {list && !shown.length && <p className="mu">Nothing in this section yet.</p>}
      </section>

      <SnapTapWear products={list} />

      <TopDesigns onReady={() => setTopReady(true)} />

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
              نقش
            </div>
            <figcaption>
              <b>Print</b>
              <span>Ink pressed into the cotton. Best for photos and fine detail.</span>
            </figcaption>
          </figure>
          <figure className="fabric">
            <div className="sample emb" aria-hidden="true">
              نقش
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
        <p className="sub">
          The studio is free. Get Pro for more AI pictures, more saved designs and clean images.{' '}
          <Link to="/pro">See everything in Pro</Link>
        </p>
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
                {p.n === 'Pro'
                  ? plan?.plan === 'pro'
                    ? 'You have Pro'
                    : 'Get Pro'
                  : 'Start designing'}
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
