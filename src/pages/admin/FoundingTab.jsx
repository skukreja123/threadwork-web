import { useState } from 'react';
import { api } from '@/api/client';
import useLoad from '@/hooks/useLoad';
import { WANTS } from '@/pages/founding/FoundingPage';

/*
  Admin: the Founding 100. Everyone who signed up before launch, in order; the first 100 are founding members.
  Shows what people want to make most, links to write to each person, and copies all emails or WhatsApp numbers
  at once for the launch message.
*/
const LABEL = Object.fromEntries(WANTS);

export function FoundingTab() {
  const [list, e] = useLoad(api.admin.waitlist),
    [copied, setCopied] = useState('');
  if (e) return <p className="err">{e}</p>;
  if (!list) return <p>Loading…</p>;
  const founding = list.filter((x) => x.founding).length,
    by = WANTS.map(([k, label]) => [label, list.filter((x) => x.wants === k).length]),
    most = Math.max(1, ...by.map(([, n]) => n));
  async function copy(kind) {
    const all = list.filter((x) => x.kind === kind).map((x) => x.contact);
    try {
      await navigator.clipboard.writeText(all.join(kind === 'email' ? ', ' : '\n'));
      setCopied(`${all.length} ${kind === 'email' ? 'emails' : 'WhatsApp numbers'} copied`);
    } catch {
      setCopied('Copying isn’t allowed here. Select them in the list instead.');
    }
  }
  return (
    <div className="stack fd">
      <div className="box fd-sum">
        <p className="fd-big">
          <b>{list.length}</b> signed up · <b>{founding}</b> of 100 founding spots taken
        </p>
        <p className="cap">
          At launch, founding members get their first month of Pro: once they have an account,
          switch Pro on for them in Customers and staff.
        </p>
        <h3>What they want to make</h3>
        <ul className="fd-wants">
          {by.map(([label, n]) => (
            <li key={label}>
              <span>{label}</span>
              <span className="fd-bar" aria-hidden="true">
                <i style={{ width: (n / most) * 100 + '%' }} />
              </span>
              <b>{n}</b>
            </li>
          ))}
        </ul>
        <div className="fd-copy">
          <button className="btn ghost sm" onClick={() => copy('email')}>
            Copy all emails
          </button>
          <button className="btn ghost sm" onClick={() => copy('whatsapp')}>
            Copy all WhatsApp numbers
          </button>
          {copied && <span role="status">{copied}</span>}
        </div>
      </div>
      {!list.length ? (
        <div className="box">
          No one has signed up yet. Share the Founding 100 page (/founding) to start.
        </div>
      ) : (
        <div className="box fd-table">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>Contact</th>
                <th>Wants to make</th>
                <th>Signed up</th>
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id} className={x.founding ? '' : 'fd-after'}>
                  <td>{x.place}</td>
                  <td>{x.name}</td>
                  <td>
                    <a
                      href={
                        x.kind === 'email'
                          ? 'mailto:' + x.contact
                          : 'https://wa.me/' + x.contact.replace(/\D/g, '')
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      {x.contact}
                    </a>
                    <span className="cap"> · {x.kind === 'email' ? 'Email' : 'WhatsApp'}</span>
                  </td>
                  <td>
                    {LABEL[x.wants] || x.wants}
                    {x.society && <span className="cap"> · {x.society}</span>}
                  </td>
                  <td className="cap">{new Date(x.created_at).toLocaleDateString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
