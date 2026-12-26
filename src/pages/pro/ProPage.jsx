import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { NAQSH_PATH, NAQSH_VIEWBOX } from '@/assets/naqshMark';
import Flat from '@/components/garment/Flat';
import { useAuth } from '@/auth/AuthContext';
import { makeMark } from '@/lib/design/brandMark';
import { ORDERS_OPEN, longDate, rs } from '@/lib/plan';

/*
  Naqsh Pro (/pro): what Pro adds, priced on a swing tag like the ones on new clothes, the difference it makes to
  a saved picture, and how to pay by JazzCash or Easypaisa. Prices come from the admin (Admin → Naqsh Pro).
  Someone who already has Pro sees their months and what they've used instead.
*/
export default function ProPage() {
  const { user, plan, plans, openUpgrade, openLogin } = useAuth(),
    mark = useMemo(makeMark, []),
    pro = plan?.plan === 'pro',
    get = () => (user ? openUpgrade('plans') : openLogin()),
    shirt = [{ src: mark, x: 200, y: 190, size: 120, mode: 'print' }];
  const faq = [
    [
      'Does Pro renew by itself?',
      'No. Pro lasts for the months you paid for, then your account goes back to the free plan. Nothing is ever taken from your account automatically.',
    ],
    [
      'What happens to my designs when Pro ends?',
      `They all stay in My designs. The free plan saves up to ${plans.free.designs}, so to save a new one you’d delete a few first, or renew Pro.`,
    ],
    [
      'How do I pay?',
      'By JazzCash or Easypaisa: send the amount, then send the transaction ID in the Get Pro form. Pro is switched on as soon as the payment is checked.',
    ],
    [
      'What is a print file?',
      'Your pictures exactly as they sit on the shirt, at their real size in centimetres, on a clear background. Any print or embroidery shop can work from it.',
    ],
    ORDERS_OPEN
      ? [
          'Can I still order shirts?',
          'Yes. Orders work the same on both plans; Pro is about designing.',
        ]
      : [
          'Can I order shirts with Pro?',
          'Shirt orders open soon, for free and Pro accounts alike. Until then, Pro’s print files work with any printer.',
        ],
  ];
  return (
    <main className="pro">
      <section className="pro-hero">
        <div className="wrap pro-hero-in">
          <div className="pro-hero-copy">
            <h1>Naqsh Pro</h1>
            {pro ? (
              <>
                <p className="pro-lead">
                  You have Pro until <b>{longDate(plan.pro_until)}</b>.
                </p>
                <div className="pro-meters">
                  <Meter label="AI pictures this month" u={plan.ai} />
                  <Meter label="Saved designs" u={plan.designs} />
                </div>
                <div className="pro-cta">
                  <Link to="/#collection" className="btn chalk">
                    Open the studio
                  </Link>
                  <button className="btn ghost light" onClick={get}>
                    Add more months
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="pro-lead">
                  {plans.pro.ai} AI pictures a month, {plans.pro.designs} saved designs, and files
                  clean enough for any printer.
                </p>
                <div className="pro-cta">
                  <button className="btn chalk" onClick={get}>
                    Get Pro for {rs(plans.price)} a month
                  </button>
                  <a href="#compare" className="btn ghost light">
                    Compare with Free
                  </a>
                </div>
                <p className="pro-note">
                  Pay by JazzCash or Easypaisa. No card, nothing renews by itself.
                </p>
              </>
            )}
          </div>

          <div className="pro-tag-hang" aria-hidden="true">
            <svg className="pro-thread" viewBox="0 0 60 140">
              <path d="M30 0 C 18 40, 44 80, 30 138" />
            </svg>
            <div className="pro-tag">
              <span className="pro-tag-hole" />
              <span className="pro-tag-label">
                <svg viewBox={NAQSH_VIEWBOX}>
                  <path d={NAQSH_PATH} />
                </svg>
                Pro
              </span>
              <span className="pro-tag-price">{rs(plans.price)}</span>
              <span className="pro-tag-per">a month</span>
              <span className="pro-tag-rule" />
              <span className="pro-tag-line">{plans.pro.ai} AI pictures</span>
              <span className="pro-tag-line">{plans.pro.designs} saved designs</span>
              <span className="pro-tag-line">Clean images, print files</span>
            </div>
          </div>
        </div>
      </section>

      <section id="compare" className="wrap pro-sec">
        <h2>Free or Pro</h2>
        <p className="sub">The whole studio is free. Pro is for when you make a lot.</p>
        <div className="pro-tags">
          <article className="ptag ptag-free">
            <span className="ptag-hole" aria-hidden="true" />
            <h3>Free</h3>
            <p className="ptag-price">Rs. 0</p>
            <ul>
              <li>{plans.free.ai} AI pictures a month</li>
              <li>{plans.free.designs} saved designs</li>
              <li>Upload, from a photo, text and popular picks</li>
              <li>Share links to friends</li>
              <li>Your first {plans.free.clean} images clean, then a light Naqsh mark</li>
            </ul>
            <Link to="/#collection" className="btn ghost full">
              Start designing
            </Link>
          </article>
          <article className="ptag ptag-pro">
            <span className="ptag-hole" aria-hidden="true" />
            <h3>Pro</h3>
            <p className="ptag-price">
              {rs(plans.price)} <small>a month</small>
            </p>
            <ul>
              <li>
                <b>{plans.pro.ai}</b> AI pictures a month
              </li>
              <li>
                <b>{plans.pro.designs}</b> saved designs
              </li>
              <li>Everything in Free</li>
              <li>Full-size images with no mark</li>
              <li>Print files for any print or embroidery shop</li>
            </ul>
            <button className="btn full" onClick={get}>
              {pro ? 'Add more months' : 'Get Pro'}
            </button>
          </article>
        </div>
      </section>

      <section className="pro-diff">
        <div className="wrap pro-sec">
          <h2>See the difference</h2>
          <p className="sub">The same design, saved on each plan.</p>
          <div className="pro-diff-row">
            <figure>
              <div className="pro-shot">
                <Flat pid="tee" color="#ffffff" design={shirt} />
                <svg className="pro-wm" viewBox="0 0 400 440" aria-hidden="true">
                  <defs>
                    <pattern
                      id="wm"
                      width="200"
                      height="70"
                      patternUnits="userSpaceOnUse"
                      patternTransform="rotate(-20)"
                    >
                      <text x="0" y="40">
                        Made with Naqsh
                      </text>
                    </pattern>
                  </defs>
                  <rect width="400" height="440" fill="url(#wm)" />
                </svg>
              </div>
              <figcaption>
                <b>Free</b> After your first {plans.free.clean} clean images, a light “Made with
                Naqsh” pattern across the picture.
              </figcaption>
            </figure>
            <figure>
              <div className="pro-shot">
                <Flat pid="tee" color="#ffffff" design={shirt} />
              </div>
              <figcaption>
                <b>Pro</b> Larger, and clean.
              </figcaption>
            </figure>
            <figure>
              <div className="pro-shot pro-file">
                <img src={mark} alt="" />
                <span className="pro-file-size">24 × 24 cm</span>
              </div>
              <figcaption>
                <b>Pro</b> The print file: real size, clear background.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      <section className="wrap pro-sec">
        <h2>Pay the way you already do</h2>
        <p className="sub">No card needed. Pro goes on as soon as the payment is checked.</p>
        <ol className="pro-steps">
          <li>
            <h3>Choose your months</h3>
            <p>
              1, 3 or 12 months. {rs(plans.price)} for one, {rs(plans.price * 12)} for a year.
            </p>
          </li>
          <li>
            <h3>Send it from your phone</h3>
            <p>
              {plans.pay.jazzcash || plans.pay.easypaisa ? (
                <>
                  {plans.pay.jazzcash && <>JazzCash {plans.pay.jazzcash}</>}
                  {plans.pay.jazzcash && plans.pay.easypaisa && ' or '}
                  {plans.pay.easypaisa && <>Easypaisa {plans.pay.easypaisa}</>}
                  {plans.pay.name && <> ({plans.pay.name})</>}.
                </>
              ) : (
                'JazzCash or Easypaisa. We email you the number when you ask for Pro.'
              )}
            </p>
          </li>
          <li>
            <h3>Send the transaction ID</h3>
            <p>Paste it in the Get Pro form. We check it and switch Pro on for your account.</p>
          </li>
        </ol>
      </section>

      <section className="wrap pro-sec narrow">
        <h2>Questions</h2>
        <div className="faq">
          {faq.map((f) => (
            <details key={f[0]}>
              <summary>{f[0]}</summary>
              <p>{f[1]}</p>
            </details>
          ))}
        </div>
      </section>

      {!pro && (
        <section className="pro-end">
          <div className="wrap pro-end-in">
            <p>Make as much as you like.</p>
            <button className="btn chalk" onClick={get}>
              Get Pro for {rs(plans.price)} a month
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

function Meter({ label, u }) {
  if (!u || u.limit == null) return null;
  const pct = Math.min(100, Math.round((u.used / u.limit) * 100));
  return (
    <div className="pro-meter">
      <span>
        {label}
        <b>
          {u.used} of {u.limit}
        </b>
      </span>
      <span
        className="pro-meter-bar"
        role="progressbar"
        aria-valuenow={u.used}
        aria-valuemin={0}
        aria-valuemax={u.limit}
        aria-label={label}
      >
        <i style={{ width: pct + '%' }} />
      </span>
    </div>
  );
}
