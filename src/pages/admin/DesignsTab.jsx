import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, imgSrc } from '@/api/client';
import { refreshAdmin, shopChanged, useAdmin } from '@/api/adminData';
import { CATEGORIES } from '@/lib/design/savedDesigns';

/*
  Admin: the Designs tab. Approve customers' designs for the gallery, recategorise, remove designs from the
  website (they can be approved again later), or delete them for good.
*/
/**
 * Designs in the gallery: customers' designs waiting for approval, and everything published.
 * To add one of your own, design it in the studio, Save design, then Publish to the gallery.
 */
const REVIEW_TABS = [
  ['pending', 'Waiting for approval'],
  ['published', 'In the gallery'],
  ['rejected', 'Removed or not approved'],
];
export function DesignsTab() {
  const [status, setStatus] = useState('pending'),
    [list, loadErr, reload] = useAdmin('designs:' + status),
    [actErr, setErr] = useState(''),
    err = actErr || (!list && loadErr) || '',
    [busy, setBusy] = useState(''),
    [sure, setSure] = useState(''); // the design whose Delete is waiting for a second click
  const load = () => {
    shopChanged(); // the gallery shows the change
    if (status !== 'pending') refreshAdmin('designs:pending').catch(() => {});
    return reload();
  };
  const act = async (id, patch) => {
    setBusy(id);
    setErr('');
    setSure('');
    try {
      await (patch ? api.admin.review(id, patch) : api.admin.deleteDesign(id));
      load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy('');
  };
  return (
    <>
      <div className="filters" role="group" aria-label="Show designs">
        {REVIEW_TABS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={status === k ? 'on' : ''}
            aria-pressed={status === k}
            onClick={() => setStatus(k)}
          >
            {l}
          </button>
        ))}
      </div>
      <p className="mu">
        To add a ready design of your own, design it in the studio, choose Save design, then Publish
        to the gallery.
      </p>
      {err && <p className="err">{err}</p>}
      {!list && !err && <p className="mu">Loading designs…</p>}
      {list && !list.length && (
        <div className="apanel empty">
          <p className="mu">
            {status === 'pending'
              ? 'Nothing waiting. New requests from customers show here.'
              : status === 'rejected'
                ? 'Nothing here. Designs you remove from the website show here, and you can approve them again.'
                : 'None here.'}
          </p>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="dgrid">
          {list.map((d) => (
            <article key={d.id} className="dcard">
              <div className="dprev">
                {d.preview_url && <img src={imgSrc(d.preview_url)} alt={d.name} loading="lazy" />}
                {d.official && <span className="dbadge">Naqsh design</span>}
              </div>
              <div className="dbody">
                <h3>{d.name}</h3>
                <p className="mu">
                  {d.product_name}, {d.uses} order{d.uses === 1 ? '' : 's'}
                </p>
                <label className="dcat">
                  <span className="sr">Category of {d.name}</span>
                  <select
                    value={d.category || 'Other'}
                    disabled={busy === d.id}
                    onChange={(e) => act(d.id, { category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <div className="dacts">
                  {d.status !== 'published' && (
                    <button
                      className="btn sm"
                      disabled={busy === d.id}
                      onClick={() => act(d.id, { status: 'published' })}
                    >
                      Approve
                    </button>
                  )}
                  {d.status === 'pending' && (
                    <button
                      className="textbtn danger"
                      disabled={busy === d.id}
                      onClick={() => act(d.id, { status: 'rejected' })}
                    >
                      Don’t approve
                    </button>
                  )}
                  {d.status === 'published' && (
                    <button
                      className="textbtn danger"
                      disabled={busy === d.id}
                      onClick={() => act(d.id, { status: 'rejected' })}
                    >
                      Remove from website
                    </button>
                  )}
                  {d.status === 'rejected' &&
                    (sure === d.id ? (
                      <span className="dsure" role="group" aria-label={'Delete ' + d.name + '?'}>
                        Delete for good?
                        <button
                          className="textbtn danger"
                          disabled={busy === d.id}
                          onClick={() => act(d.id, null)}
                        >
                          Yes, delete
                        </button>
                        <button className="textbtn" onClick={() => setSure('')}>
                          Keep it
                        </button>
                      </span>
                    ) : (
                      <button className="textbtn danger" onClick={() => setSure(d.id)}>
                        Delete
                      </button>
                    ))}
                  <Link className="textbtn" to={`/design/${d.product_id}?design=${d.id}`}>
                    Open in the studio
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
