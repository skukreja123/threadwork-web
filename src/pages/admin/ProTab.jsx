import { useEffect, useState } from 'react';
import { api } from '@/api/client';
import { useAdmin } from '@/api/adminData';
import { useAuth } from '@/auth/AuthContext';
import { rs } from '@/lib/plan';

/*
  Admin: Naqsh Pro settings. The monthly price and the JazzCash / Easypaisa numbers customers pay to, saved on the
  server, so the Pro page, the homepage and the upgrade screen change at once (no redeploy). Customers who already
  have Pro keep their months. The limits (10 / 100) are the server's settings.
*/
export function ProTab({ onCustomers }) {
  const { plans, plansInfo, setPlansInfo } = useAuth(),
    [users] = useAdmin('users'),
    pros = users ? users.filter((x) => x.plan === 'pro').length : null,
    [f, setF] = useState(null),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(''),
    [err, setErr] = useState('');
  // start from the server's current values, as the whole site already has them (no second request)
  useEffect(() => {
    if (plansInfo && !f)
      setF({
        proPrice: String(plansInfo.pro_price),
        jazzcash: plansInfo.jazzcash || '',
        easypaisa: plansInfo.easypaisa || '',
        payName: plansInfo.pay_name || '',
      });
  }, [plansInfo]); // eslint-disable-line react-hooks/exhaustive-deps
  // the site's own request hasn't answered (the server is waking up, or it failed): ask once here
  useEffect(() => {
    if (!plansInfo)
      api
        .plans()
        .then(setPlansInfo)
        .catch((e) => setErr(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return err ? <p className="err">{err}</p> : <p>Loading…</p>;
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value });
    setMsg('');
  };
  const price = Number(f.proPrice);
  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!Number.isInteger(price) || price < 50) return setErr('Enter a price of at least Rs. 50.');
    setBusy(true);
    try {
      const i = await api.admin.planSettings({ ...f, proPrice: price });
      setPlansInfo(i);
      setMsg('Saved. The Pro page and the upgrade screen show it now.');
    } catch (x) {
      setErr(x.message);
    }
    setBusy(false);
  };
  return (
    <div className="pro-admin">
      <form className="box pro-settings" onSubmit={save}>
        <h3>Price</h3>
        <label className="pro-price-field">
          Pro, per month
          <span className="pro-price-input">
            <span aria-hidden="true">Rs.</span>
            <input
              inputMode="numeric"
              value={f.proPrice}
              onChange={set('proPrice')}
              aria-describedby="price-help"
            />
          </span>
        </label>
        <p id="price-help" className="mu small">
          3 months: {Number.isFinite(price) ? rs(price * 3) : '—'} · 12 months:{' '}
          {Number.isFinite(price) ? rs(price * 12) : '—'}. Customers who already have Pro keep their
          months.
        </p>

        <h3>Where customers pay</h3>
        <p className="mu small">
          Shown on the upgrade screen. Leave one empty to hide it. With both empty, customers are
          told you’ll email the payment details.
        </p>
        <div className="pro-pay-fields">
          <label>
            JazzCash number
            <input
              value={f.jazzcash}
              onChange={set('jazzcash')}
              placeholder="03xx xxxxxxx"
              inputMode="tel"
            />
          </label>
          <label>
            Easypaisa number
            <input
              value={f.easypaisa}
              onChange={set('easypaisa')}
              placeholder="03xx xxxxxxx"
              inputMode="tel"
            />
          </label>
          <label className="wide">
            Account holder’s name
            <input value={f.payName} onChange={set('payName')} placeholder="As shown in the app" />
          </label>
        </div>
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        {msg && (
          <p className="ok" role="status">
            {msg}
          </p>
        )}
        <button className="btn" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>

      <aside className="box pro-side">
        <h3>Right now</h3>
        <p className="pro-side-price">
          {rs(plans.price)} <small>a month</small>
        </p>
        <dl>
          <dt>Free plan</dt>
          <dd>
            {plans.free.ai} AI pictures a month, {plans.free.designs} saved designs
          </dd>
          <dt>Pro</dt>
          <dd>
            {plans.pro.ai} AI pictures a month, {plans.pro.designs} saved designs
          </dd>
          <dt>Customers with Pro</dt>
          <dd>{pros ?? '…'}</dd>
        </dl>
        <p className="mu small">
          A payment request arrives in Messages with the transaction ID. Check it, then switch Pro
          on in Customers and staff.
        </p>
        <button type="button" className="textbtn" onClick={onCustomers}>
          Go to Customers and staff
        </button>
      </aside>
    </div>
  );
}
