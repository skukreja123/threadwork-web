import { useEffect, useState } from 'react';
import Flat from '@/components/garment/Flat';
import { photoMockup } from '@/components/garment/PhotoStage';
import {
  COLOR_NAMES,
  MAX_PIECES,
  SIZES,
  SIZE_CHART,
  SLEEVE_NAMES,
  pieces,
} from '@/lib/garment/shapes';

/*
  The delivery page: the second of three steps (design, delivery, done). The design itself stays in the studio's
  memory, so going back to edit it loses nothing. Sizes on the left with the delivery details below them; the
  order on the right, both sides drawn, the price worked out line by line.
*/
const REMEMBER = 'tw-delivery';
const recall = () => {
  try {
    return JSON.parse(localStorage.getItem(REMEMBER) || 'null');
  } catch {
    return null;
  }
};
/** Pakistani mobile numbers: 03xx xxxxxxx, or +92 3xx xxxxxxx. */
const phoneOk = (v) => /^(\+92|0092|0)3\d{9}$/.test(v.replace(/[\s-]/g, ''));

export default function Checkout({
  p,
  pid,
  color,
  sleeve,
  designs,
  f,
  setF,
  unit,
  qty,
  emb,
  fullExtra,
  user,
  err,
  onSubmit,
  onBack,
  photos = {},
}) {
  const [seen, setSeen] = useState({}), // fields the customer has left, so errors show only after that
    [tried, setTried] = useState(false),
    [sending, setSending] = useState(false),
    [remember, setRemember] = useState(() => !!recall()),
    [shots, setShots] = useState({}); // each side's design on the real product photo, as an image

  // the same picture the studio showed: the design on the product photo, in the chosen colour
  useEffect(() => {
    let live = true;
    (async () => {
      for (const s of ['front', 'back']) {
        if (!designs[s].length || !photos[s]) continue;
        const c = await photoMockup({
          photo: photos[s],
          pid,
          sleeve,
          color,
          layers: designs[s],
        }).catch(() => null);
        if (live && c) setShots((x) => ({ ...x, [s]: c.toDataURL('image/jpeg', 0.88) }));
      }
    })();
    return () => (live = false);
  }, [designs, photos.front, photos.back, pid, sleeve, color]);

  // details saved on this device last time fill in empty fields; nothing is saved without the tick
  useEffect(() => {
    const r = recall();
    if (r)
      setF((x) => ({
        ...x,
        name: x.name || r.name || '',
        phone: x.phone || r.phone || '',
        address: x.address || r.address || '',
      }));
    else if (user && user.name) setF((x) => ({ ...x, name: x.name || user.name }));
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      if (remember)
        localStorage.setItem(
          REMEMBER,
          JSON.stringify({ name: f.name, phone: f.phone, address: f.address })
        );
      else localStorage.removeItem(REMEMBER);
    } catch {
      /* private browsing: nothing to remember */
    }
  }, [remember, f.name, f.phone, f.address]);

  const problems = {
    name: !f.name.trim() && 'Enter the name to deliver to.',
    phone: !f.phone.trim()
      ? 'Enter a phone number, so the courier can reach you.'
      : !phoneOk(f.phone) && 'Enter a mobile number like 0300 1234567.',
    address:
      f.address.trim().length < 10 && 'Enter the full address: house, street, area and city.',
    qty: !qty && 'Choose at least one piece.',
  };
  const show = (k) => (seen[k] || tried) && problems[k];
  const blur = (k) => () => setSeen((s) => ({ ...s, [k]: true }));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const place = async () => {
    setTried(true);
    const first = ['qty', 'name', 'phone', 'address'].find((k) => problems[k]);
    if (first) {
      document.getElementById('co-' + first)?.focus();
      return;
    }
    setSending(true);
    await onSubmit();
    setSending(false);
  };

  const chart = SIZE_CHART[pid] || SIZE_CHART.tee,
    sidesUsed = ['front', 'back'].filter((s) => designs[s].length),
    base = p.price,
    total = unit * qty;

  return (
    <div className="co">
      <div className="co-top">
        <button type="button" className="textbtn" onClick={onBack}>
          Back to the design
        </button>
        <ol className="co-steps" aria-label="Order steps">
          <li className="done">Design</li>
          <li className="now" aria-current="step">
            Delivery
          </li>
          <li>Done</li>
        </ol>
      </div>

      <div className="co-grid">
        <div className="co-form">
          <h1>Delivery</h1>

          <section className="co-block" aria-labelledby="co-sizes-h">
            <h2 id="co-sizes-h">Sizes and quantities</h2>
            <p className="mu">
              Mix sizes in one order, for a team or a group. Chest and length in cm, measured flat.
            </p>
            <div className="co-sizes" id="co-qty" tabIndex={-1}>
              {SIZES.map((k, i) => {
                const n = f.sizes[k] || 0,
                  setN = (v) =>
                    setF((x) => {
                      const now = x.sizes[k] || 0,
                        to = typeof v === 'function' ? v(now) : v,
                        next = { ...x.sizes, [k]: Math.max(0, Math.min(MAX_PIECES, to)) };
                      return pieces(next) > MAX_PIECES ? x : { ...x, sizes: next };
                    });
                return (
                  <div key={k} className={'co-size' + (n ? ' on' : '')}>
                    <b>{k}</b>
                    <span className="mu">
                      {chart[i][0]} × {chart[i][1]}
                    </span>
                    <div className="stepper">
                      <button
                        aria-label={'One less ' + k}
                        disabled={!n}
                        onClick={() => setN((c) => c - 1)}
                      >
                        −
                      </button>
                      <input
                        className="bare"
                        aria-label={'How many in size ' + k}
                        inputMode="numeric"
                        value={n}
                        onChange={(e) =>
                          setN(parseInt(e.target.value.replace(/\D/g, '') || '0', 10))
                        }
                      />
                      <button aria-label={'One more ' + k} onClick={() => setN((c) => c + 1)}>
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className={'pieces' + (show('qty') ? ' err' : '')} aria-live="polite">
              {qty === 0
                ? 'Choose at least one piece.'
                : `${qty} piece${qty > 1 ? 's' : ''}, up to ${MAX_PIECES} in one order.`}
            </p>
          </section>

          <section className="co-block" aria-labelledby="co-del-h">
            <h2 id="co-del-h">Where it goes</h2>
            <div className="co-fields">
              <div className={'co-field' + (show('name') ? ' bad' : '')}>
                <label htmlFor="co-name">Full name</label>
                <input
                  id="co-name"
                  autoComplete="name"
                  value={f.name}
                  onChange={set('name')}
                  onBlur={blur('name')}
                  aria-invalid={!!show('name')}
                  aria-describedby="co-name-e"
                />
                <p id="co-name-e" className="co-err">
                  {show('name')}
                </p>
              </div>
              <div className={'co-field' + (show('phone') ? ' bad' : '')}>
                <label htmlFor="co-phone">Mobile number</label>
                <input
                  id="co-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="0300 1234567"
                  value={f.phone}
                  onChange={set('phone')}
                  onBlur={blur('phone')}
                  aria-invalid={!!show('phone')}
                  aria-describedby="co-phone-e"
                />
                <p id="co-phone-e" className="co-err">
                  {show('phone') || (
                    <span className="mu">The workshop and the courier use this number.</span>
                  )}
                </p>
              </div>
              <div className={'co-field wide' + (show('address') ? ' bad' : '')}>
                <label htmlFor="co-address">Delivery address</label>
                <textarea
                  id="co-address"
                  rows="3"
                  autoComplete="street-address"
                  placeholder="House, street, area, city"
                  value={f.address}
                  onChange={set('address')}
                  onBlur={blur('address')}
                  aria-invalid={!!show('address')}
                  aria-describedby="co-address-e"
                />
                <p id="co-address-e" className="co-err">
                  {show('address')}
                </p>
              </div>
              <div className="co-field wide">
                <label htmlFor="co-note">
                  Note for the workshop <span className="mu">(optional)</span>
                </label>
                <input
                  id="co-note"
                  placeholder="A deadline, a colour to match, a landmark for the courier"
                  value={f.note}
                  onChange={set('note')}
                />
              </div>
            </div>
            <label className="check co-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Remember these details on this device
            </label>
          </section>
        </div>

        <aside className="co-sum" aria-labelledby="co-sum-h">
          <h2 id="co-sum-h">Your order</h2>
          <div className="co-draw">
            {(sidesUsed.length ? sidesUsed : ['front']).map((s) => (
              <figure key={s} className={shots[s] ? 'photo' : ''}>
                {shots[s] ? (
                  <img src={shots[s]} alt={`Your design on the ${s} of the ${p.name}`} />
                ) : (
                  <Flat pid={pid} color={color} sleeve={sleeve} side={s} design={designs[s]} />
                )}
                <figcaption>{s === 'front' ? 'Front' : 'Back'}</figcaption>
              </figure>
            ))}
          </div>
          <p className="co-what">
            <b>{p.name}</b>
            <span className="mu">
              {COLOR_NAMES[color] || color}, {(SLEEVE_NAMES[sleeve] || sleeve).toLowerCase()}
            </span>
          </p>
          <dl className="co-lines">
            <div>
              <dt>{p.name}</dt>
              <dd>Rs. {base.toLocaleString()}</dd>
            </div>
            {fullExtra > 0 && (
              <div>
                <dt>Full sleeves</dt>
                <dd>Rs. {fullExtra.toLocaleString()}</dd>
              </div>
            )}
            {emb > 0 && (
              <div>
                <dt>
                  Embroidery, {emb} picture{emb > 1 ? 's' : ''}
                </dt>
                <dd>Rs. {(400 * emb).toLocaleString()}</dd>
              </div>
            )}
            <div className="sub">
              <dt>Each piece</dt>
              <dd>Rs. {unit.toLocaleString()}</dd>
            </div>
            <div className="sub">
              <dt>Pieces</dt>
              <dd>× {qty}</dd>
            </div>
            <div className="tot">
              <dt>Total</dt>
              <dd>Rs. {total.toLocaleString()}</dd>
            </div>
          </dl>
          {err && (
            <p className="err" role="alert">
              {err}
            </p>
          )}
          <button className="btn chalk full" disabled={sending} onClick={place}>
            {sending ? 'Placing your order…' : user ? 'Place order' : 'Log in to place order'}
          </button>
          <p className="hint small">We start cutting once your order is confirmed.</p>
        </aside>
      </div>
      {/* on a phone the summary sits below the form: the total and the button stay in reach at the bottom */}
      <div className="co-bar">
        <div>
          <span className="mu">Total</span>
          <b>Rs. {total.toLocaleString()}</b>
        </div>
        <button className="btn chalk" disabled={sending} onClick={place}>
          {sending ? 'Placing…' : user ? 'Place order' : 'Log in to order'}
        </button>
      </div>
    </div>
  );
}
