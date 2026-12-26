import { useState } from 'react';
import { api } from '@/api/client';
import { Link } from 'react-router-dom';
import { longDate, rs } from '@/lib/plan';

/*
  Naqsh Pro: what it adds, and how to pay while payments are taken by hand. The customer sends the money by JazzCash
  or Easypaisa and the transaction ID through this form; it arrives in Admin → Messages, and the admin switches Pro
  on in Admin → Customers and staff.
*/
const HEAD = {
  ai: (p, pl) => `You’ve used your ${p?.ai?.limit ?? pl.free.ai} free AI pictures this month`,
  designs: (p, pl) =>
    `You’ve saved ${p?.designs?.limit ?? pl.free.designs} designs, the most on the free plan`,
  plans: () => 'Naqsh Pro',
};
const MONTHS = [1, 3, 12];

export default function UpgradeDialog({ reason, user, plan, plans: pl, close }) {
  const PAY = pl.pay;
  const [months, setMonths] = useState(1),
    [via, setVia] = useState(PAY.jazzcash ? 'JazzCash' : PAY.easypaisa ? 'Easypaisa' : 'JazzCash'),
    [tid, setTid] = useState(''),
    [state, setState] = useState('form'), // form | sending | sent
    [err, setErr] = useState('');
  const pro = plan?.plan === 'pro',
    hasNumbers = !!(PAY.jazzcash || PAY.easypaisa),
    total = pl.price * months;
  const send = async () => {
    if (hasNumbers && !tid.trim())
      return setErr('Add the transaction ID from your payment message.');
    setErr('');
    setState('sending');
    try {
      await api.message({
        name: user.name,
        email: user.email,
        body: [
          hasNumbers ? 'Naqsh Pro payment' : 'Naqsh Pro request (send payment details)',
          `Months: ${months} (${rs(total)})`,
          `Paid with: ${via}`,
          tid.trim() ? `Transaction ID: ${tid.trim()}` : 'Transaction ID: not paid yet',
          `Account: ${user.email}`,
        ].join('\n'),
      });
      setState('sent');
    } catch (e) {
      setErr('Your request wasn’t sent: ' + e.message);
      setState('form');
    }
  };
  return (
    <div className="modal" onClick={close}>
      <div
        className="box upgrade"
        role="dialog"
        aria-labelledby="upgrade-h"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="x" onClick={close} aria-label="Close">
          ×
        </button>
        <h2 id="upgrade-h">
          {pro && reason === 'plans'
            ? 'You have Naqsh Pro'
            : HEAD[reason]?.(plan, pl) || HEAD.plans()}
        </h2>
        {pro ? (
          <p className="mu">
            Pro until {longDate(plan.pro_until)}. Pay again below to add more months after that.
          </p>
        ) : (
          <p className="mu">
            Get Naqsh Pro for more AI pictures, more saved designs and clean, full-size images.
          </p>
        )}

        <div className="up-compare" role="table" aria-label="Free and Pro compared">
          <div role="row" className="up-row up-headrow">
            <span role="columnheader" />
            <span role="columnheader">Free</span>
            <span role="columnheader">Pro</span>
          </div>
          {[
            ['AI pictures', `${pl.free.ai} a month`, `${pl.pro.ai} a month`],
            ['Saved designs', `${pl.free.designs}`, `${pl.pro.designs}`],
            ['Save image', `First ${pl.free.clean} clean, then a Naqsh mark`, 'Full size, no mark'],
            ['Print files', '—', 'Ready for any printer'],
          ].map(([k, f, p]) => (
            <div role="row" className="up-row" key={k}>
              <span role="rowheader">{k}</span>
              <span role="cell">{f}</span>
              <span role="cell" className="up-pro">
                {p}
              </span>
            </div>
          ))}
        </div>

        <p className="up-more">
          <Link to="/pro" onClick={close}>
            See everything in Pro
          </Link>
        </p>

        {state === 'sent' ? (
          <div className="up-sent" role="status">
            <p className="up-sent-h">Thanks, we’ve got it.</p>
            <p>
              {hasNumbers
                ? `We’ll check the payment and switch Pro on for ${user.email}. You’ll see it here as soon as it’s on.`
                : `We’ll email ${user.email} the JazzCash or Easypaisa number to pay. Pro goes on once the payment arrives.`}
            </p>
            <button className="btn" onClick={close}>
              Done
            </button>
          </div>
        ) : (
          <>
            <p className="up-price">
              {rs(pl.price)} <small>a month</small>
            </p>
            <fieldset className="up-months">
              <legend>How many months</legend>
              {MONTHS.map((m) => (
                <label key={m} className={months === m ? 'on' : ''}>
                  <input
                    type="radio"
                    name="months"
                    checked={months === m}
                    onChange={() => setMonths(m)}
                  />
                  {m} month{m > 1 ? 's' : ''}
                  <small>{rs(pl.price * m)}</small>
                </label>
              ))}
            </fieldset>

            <ol className="up-steps">
              {hasNumbers ? (
                <li>
                  Send <b>{rs(total)}</b> to
                  {PAY.jazzcash && (
                    <>
                      {' '}
                      JazzCash <b className="up-num">{PAY.jazzcash}</b>
                    </>
                  )}
                  {PAY.jazzcash && PAY.easypaisa && ' or'}
                  {PAY.easypaisa && (
                    <>
                      {' '}
                      Easypaisa <b className="up-num">{PAY.easypaisa}</b>
                    </>
                  )}
                  {PAY.name && <> ({PAY.name})</>}.
                </li>
              ) : (
                <li>Send this form. We’ll email you the JazzCash or Easypaisa number to pay.</li>
              )}
              <li>
                {hasNumbers
                  ? 'Add the transaction ID from your payment message and send it.'
                  : 'Pay, and reply to our email with the transaction ID.'}
              </li>
              <li>We switch Pro on for {user.email} as soon as the payment is checked.</li>
            </ol>

            <div className="up-form">
              <label>
                Paid with
                <select value={via} onChange={(e) => setVia(e.target.value)}>
                  <option>JazzCash</option>
                  <option>Easypaisa</option>
                </select>
              </label>
              {hasNumbers && (
                <label>
                  Transaction ID
                  <input
                    value={tid}
                    onChange={(e) => setTid(e.target.value)}
                    placeholder="e.g. 012345678901"
                    inputMode="numeric"
                    maxLength={40}
                  />
                </label>
              )}
            </div>
            {err && (
              <p className="err" role="alert">
                {err}
              </p>
            )}
            <button className="btn full" onClick={send} disabled={state === 'sending'}>
              {state === 'sending'
                ? 'Sending…'
                : hasNumbers
                  ? 'I’ve paid, switch Pro on'
                  : 'Ask for Pro'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
