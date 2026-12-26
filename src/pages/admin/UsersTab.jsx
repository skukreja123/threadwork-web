import { useState } from 'react';
import { api } from '@/api/client';
import useLoad from '@/hooks/useLoad';
import { longDate } from '@/lib/plan';

/*
  Admin: the Customers and staff tab. Give someone the staff or admin role, and switch Naqsh Pro on or off.
  Pro is sold by hand for now: a customer's payment request arrives in Messages (with the JazzCash or Easypaisa
  transaction ID); after checking it, find them here by email and give the months they paid for.
*/
const MONTHS = [1, 3, 6, 12];

export function UsersTab({ me }) {
  const [u, e, run] = useLoad(api.admin.users),
    [q, setQ] = useState(''),
    [proOnly, setProOnly] = useState(false);
  if (e) return <p className="err">{e}</p>;
  if (!u) return <p>Loading…</p>;
  const needle = q.trim().toLowerCase(),
    shown = u.filter(
      (x) =>
        (!proOnly || x.plan === 'pro') &&
        (!needle || x.email.toLowerCase().includes(needle) || x.name.toLowerCase().includes(needle))
    ),
    pros = u.filter((x) => x.plan === 'pro').length;
  return (
    <div className="box tbl">
      <div className="pro-form" style={{ padding: '12px 14px' }}>
        <input
          type="search"
          placeholder="Find by name or email"
          aria-label="Find a customer by name or email"
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={proOnly}
            onChange={(ev) => setProOnly(ev.target.checked)}
          />{' '}
          Pro only ({pros})
        </label>
      </div>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Plan</th>
            <th>This month</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((x) => (
            <tr key={x.id}>
              <td>{x.name}</td>
              <td>{x.email}</td>
              <td>
                <ProCell x={x} onChange={run} />
              </td>
              <td className="mu small">
                {x.ai_used} AI · {x.designs} design{x.designs === 1 ? '' : 's'}
              </td>
              <td>
                <select
                  aria-label={'Role for ' + x.name}
                  value={x.role}
                  disabled={x.id === me.id}
                  onChange={async (ev) => {
                    await api.admin.role(x.id, ev.target.value);
                    run();
                  }}
                >
                  {['customer', 'staff', 'admin'].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
          {!shown.length && (
            <tr>
              <td colSpan={5} className="mu">
                No one matches.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** One customer's plan: Pro until when, and the switch to give months or take Pro away, with a short history. */
function ProCell({ x, onChange }) {
  const [open, setOpen] = useState(false),
    [months, setMonths] = useState(1),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [hist, setHist] = useState(null);
  const pro = x.plan === 'pro';
  if (x.role !== 'customer') return <span className="mu small">Staff: no limits</span>;
  const give = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.admin.grantPro(x.id, months, note.trim() || null);
      setOpen(false);
      setNote('');
      setHist(null);
      onChange();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };
  const takeAway = async () => {
    if (!confirm(`Take Pro away from ${x.email} now?`)) return;
    setBusy(true);
    try {
      await api.admin.revokePro(x.id);
      setHist(null);
      onChange();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };
  return (
    <div className="pro-cell">
      <span>
        {pro ? (
          <>
            <span className="pro-badge">Pro</span> until {longDate(x.pro_until)}
          </>
        ) : (
          'Free'
        )}
      </span>
      {open ? (
        <div className="pro-form">
          <select
            aria-label={'Months of Pro for ' + x.email}
            value={months}
            onChange={(ev) => setMonths(Number(ev.target.value))}
          >
            {MONTHS.map((m) => (
              <option key={m} value={m}>
                {m} month{m > 1 ? 's' : ''}
              </option>
            ))}
          </select>
          <input
            aria-label="Note, such as the transaction ID"
            placeholder="Transaction ID or note"
            maxLength={200}
            value={note}
            onChange={(ev) => setNote(ev.target.value)}
          />
          <button className="btn sm" disabled={busy} onClick={give}>
            {pro ? 'Add months' : 'Give Pro'}
          </button>
          <button className="textbtn" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="pro-form">
          <button className="textbtn" onClick={() => setOpen(true)}>
            {pro ? 'Add months' : 'Give Pro'}
          </button>
          {pro && (
            <button className="textbtn danger" disabled={busy} onClick={takeAway}>
              Take Pro away
            </button>
          )}
          <button
            className="textbtn"
            onClick={async () =>
              setHist(hist ? null : await api.admin.proHistory(x.id).catch(() => []))
            }
          >
            {hist ? 'Hide history' : 'History'}
          </button>
        </div>
      )}
      {err && (
        <p className="err small" role="alert">
          {err}
        </p>
      )}
      {hist && (
        <ul className="pro-hist">
          {hist.length ? (
            hist.map((h, i) => (
              <li key={i}>
                {longDate(h.created_at)}:{' '}
                {h.months
                  ? `${h.months} month${h.months > 1 ? 's' : ''}, until ${longDate(h.pro_until)}`
                  : 'Pro taken away'}
                {h.note && h.months ? ` · ${h.note}` : ''}
              </li>
            ))
          ) : (
            <li>No Pro yet.</li>
          )}
        </ul>
      )}
    </div>
  );
}
