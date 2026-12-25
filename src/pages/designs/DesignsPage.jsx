import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, imgSrc } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { CATEGORIES, DESIGN_STATUS } from '@/lib/design/savedDesigns';

/*
  Designs: two tabs.
  - Ready designs: the gallery, the shop's own designs and approved customer designs, most ordered first. Choosing
    one opens it in the studio on its product, ready to change the name or picture.
  - My designs: the customer's saved designs, and their past orders to edit a copy of or order again.
*/
/** Where an order stands, in the customer's words (the admin's statuses: new, in production, shipped, delivered). */
const ORDER_STAGE = {
  new: 'Received',
  in_production: 'Being made',
  shipped: 'On its way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
const fmtDate = (t) =>
  new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function Card({ d, children, badge }) {
  return (
    <article className="dcard">
      <div className="dprev">
        {d.preview_url ? (
          <img
            src={imgSrc(d.preview_url)}
            alt={`${d.name} on the ${d.product_name || 'product'}`}
            loading="lazy"
          />
        ) : (
          <span className="mu">No picture yet</span>
        )}
        {badge}
      </div>
      <div className="dbody">
        <h3>{d.name}</h3>
        <p className="mu">
          {d.product_name || 'A product no longer in the shop'}
          {d.category ? `, ${d.category}` : ''}
        </p>
        {children}
      </div>
    </article>
  );
}

function Gallery() {
  const [list, setList] = useState(null),
    [err, setErr] = useState(''),
    [cat, setCat] = useState(''),
    [prod, setProd] = useState(''),
    [products, setProducts] = useState([]);
  useEffect(() => {
    api
      .products()
      .then(setProducts)
      .catch(() => {});
  }, []);
  useEffect(() => {
    let live = true;
    setList(null);
    api.designs
      .gallery(cat, prod)
      .then((l) => live && setList(l))
      .catch((e) => live && setErr(e.message));
    return () => (live = false);
  }, [cat, prod]);
  return (
    <>
      <div className="dfilters">
        <div className="filters" role="group" aria-label="Category">
          {['', ...CATEGORIES].map((c) => (
            <button
              key={c || 'all'}
              type="button"
              className={cat === c ? 'on' : ''}
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
            >
              {c || 'All'}
            </button>
          ))}
        </div>
        <label className="dprod">
          <span className="sr">Product</span>
          <select value={prod} onChange={(e) => setProd(e.target.value)}>
            <option value="">Every product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {err && <p className="err">{err}</p>}
      {!list && !err && <p className="mu">Loading designs…</p>}
      {list && !list.length && (
        <div className="dempty">
          <h3>No ready designs here yet</h3>
          <p className="mu">
            Try another category, or start your own in the studio and share it from the Save design
            button.
          </p>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="dgrid">
          {list.map((d) => (
            <Card
              key={d.id}
              d={d}
              badge={d.official && <span className="dbadge">Naqsh design</span>}
            >
              <p className="duses">
                {d.uses > 0 ? `Ordered ${d.uses} time${d.uses > 1 ? 's' : ''}` : 'New'}
              </p>
              <Link className="btn sm" to={`/design/${d.product_id}?design=${d.id}`}>
                Use this design
              </Link>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function Mine() {
  const { user, openLogin } = useAuth(),
    nav = useNavigate(),
    [list, setList] = useState(null),
    [orders, setOrders] = useState(null),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState('');
  const load = () => {
    api.designs
      .mine()
      .then(setList)
      .catch((e) => setErr(e.message));
    api
      .myOrders()
      .then(setOrders)
      .catch(() => setOrders([]));
  };
  useEffect(() => {
    if (user) load();
  }, [user]);
  if (!user)
    return (
      <div className="dempty">
        <h3>Log in to see your designs</h3>
        <p className="mu">Designs you save and orders you place show here, on any device.</p>
        <button className="btn" onClick={openLogin}>
          Log in
        </button>
      </div>
    );
  const act = async (id, fn) => {
    setBusy(id);
    setErr('');
    try {
      await fn();
      load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy('');
  };
  return (
    <>
      <section aria-labelledby="saved-h">
        <h2 id="saved-h">Saved designs</h2>
        {err && <p className="err">{err}</p>}
        {!list && <p className="mu">Loading…</p>}
        {list && !list.length && (
          <div className="dempty">
            <p className="mu">
              Nothing saved yet. In the studio, use Save design and it shows here.
            </p>
            <Link className="btn sm" to="/">
              Choose a product
            </Link>
          </div>
        )}
        {list && list.length > 0 && (
          <div className="dgrid">
            {list.map((d) => (
              <Card
                key={d.id}
                d={d}
                badge={<span className={'dstatus ' + d.status}>{DESIGN_STATUS[d.status]}</span>}
              >
                <p className="duses">Saved {fmtDate(d.updated_at)}</p>
                <div className="dacts">
                  {d.product_name && (
                    <Link className="btn sm" to={`/design/${d.product_id}?design=${d.id}`}>
                      Open
                    </Link>
                  )}
                  {(d.status === 'published' || d.status === 'pending') && (
                    <button
                      className="textbtn"
                      disabled={busy === d.id}
                      onClick={() => act(d.id, () => api.designs.unpublish(d.id))}
                    >
                      {d.status === 'published' ? 'Take out of the gallery' : 'Cancel the request'}
                    </button>
                  )}
                  <button
                    className="textbtn danger"
                    disabled={busy === d.id}
                    onClick={() =>
                      window.confirm(`Delete “${d.name}”? This can’t be undone.`) &&
                      act(d.id, () => api.designs.remove(d.id))
                    }
                  >
                    Delete
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="past-h" className="dpast">
        <h2 id="past-h">Past orders</h2>
        {!orders && <p className="mu">Loading…</p>}
        {orders && !orders.length && (
          <p className="mu">Your orders show here once you place one.</p>
        )}
        {orders && orders.length > 0 && (
          <ul className="olist">
            {orders.map((o) => (
              <li key={o.id}>
                <div className="othumbs" aria-hidden="true">
                  {o.designs.slice(0, 3).map((d) => (
                    <img key={d.id} src={imgSrc(d.image_url)} alt="" loading="lazy" />
                  ))}
                </div>
                <div className="oinfo">
                  <b>
                    {o.product_name}{' '}
                    <span className={'ostage ' + o.status}>
                      {ORDER_STAGE[o.status] || o.status}
                    </span>
                  </b>
                  <span className="mu">
                    {o.code}, {fmtDate(o.created_at)}, {o.qty} piece{o.qty > 1 ? 's' : ''}
                  </span>
                </div>
                {o.product_id && (
                  <div className="dacts">
                    <button
                      className="btn sm"
                      onClick={() => nav(`/design/${o.product_id}?order=${o.id}&step=delivery`)}
                    >
                      Order again
                    </button>
                    <button
                      className="textbtn"
                      onClick={() => nav(`/design/${o.product_id}?order=${o.id}`)}
                    >
                      Edit a copy
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function Designs() {
  const [params, setParams] = useSearchParams(),
    tab = params.get('tab') === 'mine' ? 'mine' : 'ready';
  const tabs = [
    ['ready', 'Ready designs'],
    ['mine', 'My designs'],
  ];
  return (
    <div className="wrap designs">
      <header className="dhead">
        <h1>Designs</h1>
        <p className="mu">
          {tab === 'ready'
            ? 'Start from a ready design and make it yours: change the name, the picture or the colour.'
            : 'Your saved designs and past orders.'}
        </p>
        <div className="dtabs" role="tablist" aria-label="Designs">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              role="tab"
              id={'tab-' + k}
              aria-selected={tab === k}
              aria-controls="dpanel"
              className={tab === k ? 'on' : ''}
              onClick={() => setParams(k === 'mine' ? { tab: 'mine' } : {})}
            >
              {l}
            </button>
          ))}
        </div>
      </header>
      <div id="dpanel" role="tabpanel" aria-labelledby={'tab-' + tab}>
        {tab === 'ready' ? <Gallery /> : <Mine />}
      </div>
    </div>
  );
}
