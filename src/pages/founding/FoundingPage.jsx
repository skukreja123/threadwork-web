import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';

/*
  The Founding 100 (/founding): sign up before launch; the first 100 get their first month of Pro free when Naqsh
  opens. The board of 100 buttons, sewn on one by one, shows how many spots are taken. After signing up the person
  sees their number and can send the page to a friend on WhatsApp.
*/
const TOTAL_FALLBACK = 100;
export const WANTS = [
  ['name', 'My name in Urdu'],
  ['society', 'A society logo'],
  ['own', 'My own picture'],
  ['other', 'Something else'],
];
const SITE = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/+$/, '');

/** 100 buttons, like the ones sewn on a shirt: the taken ones are sewn on, the rest are empty outlines. */
function Board({ taken, total, mine }) {
  return (
    <div
      className="fb-board"
      role="img"
      aria-label={`${Math.min(taken, total)} of ${total} founding spots taken`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={'fb-btn' + (i < taken ? ' on' : '') + (mine === i + 1 ? ' mine' : '')}
          style={{ '--d': `${Math.min(i, 60) * 12}ms` }}
        />
      ))}
    </div>
  );
}

function Done({ r, onAgain }) {
  const text = `I got a spot in Naqsh's Founding 100: design your own shirt, with your name in Urdu calligraphy. ${SITE}/founding`;
  return (
    <div className="fb-done" role="status">
      {r.founding ? (
        <>
          <p className="fb-done-k">{r.already ? 'You’re already in' : 'You’re in'}</p>
          <p className="fb-num">#{r.place}</p>
          <p>
            Your first month of Pro is saved for when Naqsh opens. We’ll message you on the email or
            WhatsApp you gave us.
          </p>
        </>
      ) : (
        <>
          <p className="fb-done-k">
            {r.already ? 'You’re already on the list' : 'You’re on the list'}
          </p>
          <p className="fb-num">#{r.place}</p>
          <p>
            The 100 founding spots are gone, but you’ll hear the moment Naqsh opens, before everyone
            else.
          </p>
        </>
      )}
      <a
        className="btn chalk"
        href={'https://wa.me/?text=' + encodeURIComponent(text)}
        target="_blank"
        rel="noreferrer"
      >
        Send it to a friend on WhatsApp
      </a>
      <p className="fb-done-more">
        <Link to="/#collection">Try the studio now</Link>
        <button type="button" className="textbtn" onClick={onAgain}>
          Sign up someone else
        </button>
      </p>
    </div>
  );
}

export default function FoundingPage() {
  const [count, setCount] = useState(null),
    [f, setF] = useState({ name: '', contact: '', wants: '', society: '', website: '' }),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [done, setDone] = useState(null),
    card = useRef(null);
  useEffect(() => {
    api.waitlist
      .count()
      .then(setCount)
      .catch(() => setCount({ taken: 0, total: TOTAL_FALLBACK }));
  }, []);
  const total = count?.total || TOTAL_FALLBACK,
    taken = Math.min(done ? done.taken : count?.taken || 0, total),
    left = total - taken,
    set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function send(e) {
    e.preventDefault();
    if (!f.wants) return setErr('Choose what you’d make first.');
    setBusy(true);
    setErr('');
    try {
      const r = await api.waitlist.join(f);
      setDone(r);
      setCount({ taken: r.taken, total: r.total });
      // on a phone the card is below the board: bring the number into view
      card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="fb">
      <section className="fb-hero">
        <div className="wrap fb-in">
          <div className="fb-copy">
            <h1>The Founding 100</h1>
            <p className="fb-lead">
              Be one of the first 100 people on Naqsh. When we open, your first month of{' '}
              <Link to="/pro">Naqsh Pro</Link> is free.
            </p>
            <Board taken={count ? taken : 0} total={total} mine={done?.founding ? done.place : 0} />
            <p className="fb-count" aria-live="polite">
              {count ? (
                left > 0 ? (
                  <>
                    <b>{taken}</b> of {total} spots taken, <b>{left}</b> left
                  </>
                ) : (
                  <>All {total} founding spots are taken. Join the list to hear first.</>
                )
              ) : (
                'Counting the spots…'
              )}
            </p>
            <ul className="fb-gets">
              <li>
                <b>A month of Pro, free:</b> 100 AI pictures, 100 saved designs, full-size images
                without the mark and print files.
              </li>
              <li>
                <b>First to know:</b> when Naqsh opens, and when shirt orders start.
              </li>
            </ul>
          </div>

          <div className="fb-card" ref={card}>
            {done ? (
              <Done
                r={done}
                onAgain={() => {
                  setDone(null);
                  setF({ name: '', contact: '', wants: '', society: '', website: '' });
                }}
              />
            ) : (
              <form onSubmit={send} noValidate>
                <h2>Save my spot</h2>
                <label htmlFor="fb-name">Your name</label>
                <input
                  id="fb-name"
                  value={f.name}
                  onChange={set('name')}
                  maxLength={80}
                  autoComplete="name"
                  required
                />
                <label htmlFor="fb-contact">Email or WhatsApp number</label>
                <input
                  id="fb-contact"
                  value={f.contact}
                  onChange={set('contact')}
                  maxLength={120}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com or 0300 1234567"
                  required
                />
                <fieldset>
                  <legend>What would you make first?</legend>
                  <div className="fb-chips">
                    {WANTS.map(([k, label]) => (
                      <label key={k} className={'fb-chip' + (f.wants === k ? ' on' : '')}>
                        <input
                          type="radio"
                          name="wants"
                          value={k}
                          checked={f.wants === k}
                          onChange={set('wants')}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {f.wants === 'society' && (
                  <>
                    <label htmlFor="fb-soc">Which society? (optional)</label>
                    <input
                      id="fb-soc"
                      value={f.society}
                      onChange={set('society')}
                      maxLength={120}
                      placeholder="e.g. Literary Society"
                    />
                  </>
                )}
                {/* people never see this; bots fill it in */}
                <input
                  className="fb-trap"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  value={f.website}
                  onChange={set('website')}
                  name="website"
                />
                {err && (
                  <p className="err" role="alert">
                    {err}
                  </p>
                )}
                <button
                  className="btn chalk lg"
                  disabled={busy || !f.name.trim() || !f.contact.trim()}
                >
                  {busy
                    ? 'Saving your spot…'
                    : left > 0 || !count
                      ? 'Save my spot'
                      : 'Join the list'}
                </button>
                <p className="cap fb-small">
                  We only use this to tell you when Naqsh opens. No spam, and we never share it.
                </p>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
