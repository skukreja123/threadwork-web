import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Flat from './Flat';
import ProductionSheet from './ProductionSheet';
import PhotoStage, { PhotoFitter, colourPhoto, withColourPhoto } from './PhotoStage';
import { api, imgSrc } from './api';
import { SLEEVE_NAMES } from './shapes';
import { CATEGORIES } from './savedDesigns';
import { useAuth } from './auth';
import AdminOverview, { StatusPill } from './AdminOverview';
import { STATUS_INFO, STATUS_ORDER, rs } from './adminStats';
function useLoad(fn) {
  const [d, setD] = useState(null),
    [e, setE] = useState('');
  const run = () =>
    fn()
      .then(setD)
      .catch((x) => setE(x.message));
  useEffect(() => {
    run();
  }, []);
  return [d, e, run];
}
const STATUS = ['new', 'in_production', 'shipped', 'delivered', 'cancelled'];
const SHAPES = {
  tee: 'T-shirt',
  polo: 'Polo',
  drop: 'Drop shoulder',
  hoodie: 'Hoodie',
  wtop: 'Women’s top',
};
const guessBase = (n) => {
  n = n.toLowerCase();
  return /hood|sweat/.test(n)
    ? 'hoodie'
    : /polo/.test(n)
      ? 'polo'
      : /drop/.test(n)
        ? 'drop'
        : /crop|tank/.test(n)
          ? 'crop'
          : /\btop\b/.test(n)
            ? 'wtop'
            : /t-?shirt|tee/.test(n)
              ? 'tee'
              : '';
};

function Orders({ o, run, filter, setFilter }) {
  const [sheet, setSheet] = useState(null), // the order whose production sheet is open
    { status, q } = filter;
  const counts = useMemo(() => {
    const c = { all: o.length };
    for (const k of STATUS_ORDER) c[k] = o.filter((x) => x.status === k).length;
    return c;
  }, [o]);
  const needle = q.trim().toLowerCase(),
    shown = o
      .filter((x) => status === 'all' || x.status === status)
      .filter(
        (x) =>
          !needle ||
          [x.code, x.customer.name, x.customer.phone, x.product_name]
            .join(' ')
            .toLowerCase()
            .includes(needle)
      )
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (!o.length)
    return (
      <div className="apanel empty">
        <h3>No orders yet</h3>
        <p className="mu">Orders appear here as soon as a customer places one in the studio.</p>
      </div>
    );
  return (
    <div className="orders">
      <header className="atop">
        <div>
          <h2>Orders</h2>
          <p className="mu">
            {shown.length} of {o.length} shown, newest first
          </p>
        </div>
        <label className="search">
          <span className="sr">Search orders</span>
          <input
            type="search"
            placeholder="Search by order, name, phone or product"
            value={q}
            onChange={(ev) => setFilter({ status, q: ev.target.value })}
          />
        </label>
      </header>
      <div className="filters" role="group" aria-label="Show orders">
        {['all', ...STATUS_ORDER].map((k) => (
          <button
            key={k}
            type="button"
            className={status === k ? 'on' : ''}
            aria-pressed={status === k}
            onClick={() => setFilter({ status: k, q })}
          >
            {k !== 'all' && <i style={{ background: STATUS_INFO[k].color }} aria-hidden="true" />}
            {k === 'all' ? 'All' : STATUS_INFO[k].label}
            <b>{counts[k]}</b>
          </button>
        ))}
      </div>
      {sheet && <ProductionSheet order={sheet} onClose={() => setSheet(null)} />}
      {!shown.length && (
        <div className="apanel empty">
          <p className="mu">No orders match. Clear the search or pick another status.</p>
        </div>
      )}
      {shown.map((x) => {
        // a side can carry several pictures, bottom to top
        const fronts = x.designs.filter((d) => d.side === 'front'),
          backs = x.designs.filter((d) => d.side === 'back'),
          front = fronts[0],
          base = x.product_base || 'tee';
        const normalized = (d) =>
          d && Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.size)) <= 1;
        const flatDesign = (d) =>
          d && {
            id: d.id,
            mode: d.method,
            src: imgSrc(d.image_url),
            x: normalized(d) ? d.x * 400 : d.x,
            y: normalized(d) ? d.y * 440 : d.y,
            size: normalized(d) ? d.size * 400 : d.size,
          };
        const photo = front && x.product_image && front.photo_x != null;
        return (
          <article key={x.id} className="order">
            <header className="ohead">
              <h3>{x.code}</h3>
              <StatusPill status={x.status} />
              <span className="mu">
                {new Date(x.created_at).toLocaleString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <b className="ototal">{rs(x.total)}</b>
            </header>
            <div className="prev">
              {photo ? (
                <PhotoStage
                  photo={imgSrc(x.product_image)}
                  name="Product photo"
                  pid={base}
                  sleeve={x.sleeve}
                  color={x.color}
                  design={fronts.map(flatDesign)}
                />
              ) : (
                <Flat
                  pid={base}
                  color={x.color}
                  sleeve={x.sleeve}
                  side="front"
                  design={fronts.map(flatDesign)}
                />
              )}
              <span className="cap">Front{photo ? ' (on the product photo)' : ''}</span>
            </div>
            <div className="prev">
              <Flat
                pid={base}
                color={x.color}
                sleeve={x.sleeve}
                side="back"
                design={backs.map(flatDesign)}
              />
              <span className="cap">Back</span>
            </div>
            <div className="prev">
              {x.designs.map((d) => (
                <div key={d.id}>
                  <img className="dz" src={imgSrc(d.image_url)} alt={d.side + ' design'} />
                  <span className="cap">
                    {d.side} design · {d.zone} · {d.method}
                  </span>
                </div>
              ))}
            </div>
            <div className="odetail">
              <dl>
                <dt>Product</dt>
                <dd>
                  {x.product_name}, {(SLEEVE_NAMES[x.sleeve] || x.sleeve).toLowerCase()}
                </dd>
                <dt>Sizes</dt>
                <dd>
                  {x.size}, {x.qty} piece{x.qty === 1 ? '' : 's'}
                </dd>
                <dt>Customer</dt>
                <dd>
                  {x.customer.name}, <a href={'tel:' + x.customer.phone}>{x.customer.phone}</a>
                </dd>
                <dt>Deliver to</dt>
                <dd>{x.customer.address}</dd>
              </dl>
              <div className="oacts">
                <label>
                  <span className="sr">Status of {x.code}</span>
                  <select
                    value={x.status}
                    onChange={async (ev) => {
                      await api.admin.status(x.id, ev.target.value);
                      run();
                    }}
                  >
                    {STATUS.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_INFO[s].label}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn ghost sm" onClick={() => setSheet(x)}>
                  Production sheet
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
function Products() {
  const blank = {
    name: '',
    price: 1500,
    section: 'Men',
    base: 'tee',
    color: '#1b1b1f',
    sleeves: true,
    active: true,
    imageUrl: '',
    backImageUrl: '',
  };
  const [l, e, run] = useLoad(api.admin.products),
    [f, setF] = useState(blank),
    [eid, setEid] = useState(null),
    [er, setEr] = useState(''),
    [touched, setTouched] = useState(false);
  const set = (k) => (ev) => {
    const v = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value;
    if (k === 'base') setTouched(true);
    setF((x) => ({
      ...x,
      [k]: v,
      ...(k === 'name' && !touched && guessBase(v) ? { base: guessBase(v) } : {}),
    }));
  };
  const save = async () => {
    try {
      const b = {
        ...f,
        price: +f.price,
        sleeves: !['hoodie', 'crop'].includes(f.base) && f.sleeves,
      };
      eid ? await api.admin.saveProduct(eid, b) : await api.admin.addProduct(b);
      setF(blank);
      setEid(null);
      setTouched(false);
      setEr('');
      run();
    } catch (x) {
      setEr(x.message);
    }
  };
  if (e) return <p className="err">{e}</p>;
  if (!l) return <p>Loading…</p>;
  return (
    <div className="stack">
      <div className="box">
        <h4>{eid ? 'Edit product' : 'Add a product'}</h4>
        <div className="row end">
          <div className="fl2">
            <label htmlFor="pn">Name</label>
            <input id="pn" value={f.name} onChange={set('name')} />
          </div>
          <div className="fl">
            <label htmlFor="pp">Price (Rs.)</label>
            <input id="pp" type="number" value={f.price} onChange={set('price')} />
          </div>
          <div className="fl">
            <label htmlFor="ps">Section</label>
            <select id="ps" value={f.section} onChange={set('section')}>
              <option>Men</option>
              <option>Women</option>
            </select>
          </div>
          <div className="fl">
            <label htmlFor="pb">Shape</label>
            <select id="pb" value={f.base} onChange={set('base')}>
              {[
                ['tee', 'T-shirt'],
                ['polo', 'Polo'],
                ['drop', 'Drop shoulder'],
                ['hoodie', 'Hoodie'],
                ['wtop', 'Women’s top'],
                ['crop', 'Crop tank top'],
              ].map((x) => (
                <option key={x[0]} value={x[0]}>
                  {x[1]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pc">Colour</label>
            <input
              id="pc"
              type="color"
              value={f.color}
              onChange={set('color')}
              style={{ width: 60, height: 42, padding: 2 }}
            />
          </div>
          <div className="fl2">
            <label htmlFor="pi">Front product photo (JPG, PNG or WebP)</label>
            <input
              id="pi"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (ev) => {
                const fl = ev.target.files[0];
                if (!fl) return;
                try {
                  const r = await api.admin.upload(fl);
                  setF((x) => ({ ...x, imageUrl: r.url }));
                  setEr('');
                } catch (x) {
                  setEr(x.message);
                }
              }}
            />
            {f.imageUrl && (
              <div>
                <PhotoFitter
                  photo={imgSrc(f.imageUrl)}
                  pid={f.base || 'tee'}
                  onChange={(u) =>
                    setF((x) => ({
                      ...x,
                      imageUrl:
                        x.imageUrl.split('#')[0] + (u.includes('#') ? '#' + u.split('#')[1] : ''),
                    }))
                  }
                />
                <ColourPhotos
                  url={f.imageUrl}
                  side="front"
                  onChange={(fn) => setF((x) => ({ ...x, imageUrl: fn(x.imageUrl) }))}
                  onError={setEr}
                />
                <button className="chip" onClick={() => setF({ ...f, imageUrl: '' })}>
                  Remove front photo
                </button>
              </div>
            )}
          </div>
          <div className="fl2">
            <label htmlFor="pbi">Back product photo (JPG, PNG or WebP)</label>
            <input
              id="pbi"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (ev) => {
                const fl = ev.target.files[0];
                if (!fl) return;
                try {
                  const r = await api.admin.upload(fl);
                  setF((x) => ({ ...x, backImageUrl: r.url }));
                  setEr('');
                } catch (x) {
                  setEr(x.message);
                }
              }}
            />
            {f.backImageUrl && (
              <div>
                <PhotoFitter
                  photo={imgSrc(f.backImageUrl)}
                  pid={f.base || 'tee'}
                  onChange={(u) =>
                    setF((x) => ({
                      ...x,
                      backImageUrl:
                        x.backImageUrl.split('#')[0] +
                        (u.includes('#') ? '#' + u.split('#')[1] : ''),
                    }))
                  }
                />
                <ColourPhotos
                  url={f.backImageUrl}
                  side="back"
                  onChange={(fn) => setF((x) => ({ ...x, backImageUrl: fn(x.backImageUrl) }))}
                  onError={setEr}
                />
                <button className="chip" onClick={() => setF({ ...f, backImageUrl: '' })}>
                  Remove back photo
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="row">
          {['hoodie', 'crop'].includes(f.base) ? (
            <p className="hint small">
              {f.base === 'crop'
                ? 'The crop tank is made sleeveless only.'
                : 'Hoodies always have full sleeves.'}
            </p>
          ) : (
            <label>
              <input type="checkbox" checked={f.sleeves} onChange={set('sleeves')} /> Full-sleeve
              option (t-shirts and women's tops also offer sleeveless)
            </label>
          )}
          <label>
            <input type="checkbox" checked={f.active} onChange={set('active')} /> Visible in shop
          </label>
        </div>
        {er && <p className="err">{er}</p>}
        <div className="row">
          <button className="btn" onClick={save}>
            {eid ? 'Save changes' : 'Add product'}
          </button>
          {eid && (
            <button
              className="btn ghost"
              onClick={() => {
                setF(blank);
                setEid(null);
                setTouched(false);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </div>
      <div className="box tbl">
        <table>
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th>Section</th>
              <th>Shape</th>
              <th>Price</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {l.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.imageUrl ? (
                    <img className="tthumb" src={imgSrc(p.imageUrl)} alt={p.name} />
                  ) : (
                    <Flat pid={p.base} color={p.color} />
                  )}
                </td>
                <td>{p.name}</td>
                <td>{p.section}</td>
                <td>{SHAPES[p.base] || p.base}</td>
                <td>Rs. {p.price.toLocaleString()}</td>
                <td>{p.active ? 'Visible' : 'Hidden'}</td>
                <td>
                  <div className="row">
                    <button
                      className="chip"
                      onClick={() => {
                        setF({
                          name: p.name,
                          price: p.price,
                          section: p.section,
                          base: p.base,
                          color: p.color,
                          sleeves: p.sleeves,
                          active: p.active,
                          imageUrl: p.imageUrl || '',
                          backImageUrl: p.backImageUrl || '',
                        });
                        setEid(p.id);
                        setTouched(true);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="chip"
                      onClick={async () => {
                        await api.admin.delProduct(p.id);
                        run();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
/** Optional photos of the same product in each colour, shown in the studio instead of dyeing the main photo. */
function ColourPhotos({ url, side, onChange, onError }) {
  return (
    <div className="colour-photos">
      {[
        ['white', '#ffffff'],
        ['black', '#1b1b1f'],
      ].map(([key, hex]) => {
        const cur = colourPhoto(url, hex);
        return (
          <div key={key}>
            <label htmlFor={side + key}>
              {side === 'front' ? 'Front' : 'Back'} photo in {key} (optional)
            </label>
            <input
              id={side + key}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (ev) => {
                const fl = ev.target.files[0];
                if (!fl) return;
                try {
                  const r = await api.admin.upload(fl);
                  onChange((u) => withColourPhoto(u, key, r.url));
                } catch (x) {
                  onError(x.message);
                }
              }}
            />
            {cur && (
              <div className="row">
                <img className="tthumb" src={imgSrc(cur)} alt={side + ' photo in ' + key} />
                <button
                  className="chip"
                  onClick={() => onChange((u) => withColourPhoto(u, key, null))}
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Users({ me }) {
  const [u, e, run] = useLoad(api.admin.users);
  if (e) return <p className="err">{e}</p>;
  if (!u) return <p>Loading…</p>;
  return (
    <div className="box tbl">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Plan</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          {u.map((x) => (
            <tr key={x.id}>
              <td>{x.name}</td>
              <td>{x.email}</td>
              <td>{x.plan}</td>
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
        </tbody>
      </table>
    </div>
  );
}
/**
 * Designs in the gallery: customers' designs waiting for approval, and everything published.
 * To add one of your own, design it in the studio, Save design, then Publish to the gallery.
 */
const REVIEW_TABS = [
  ['pending', 'Waiting for approval'],
  ['published', 'In the gallery'],
  ['rejected', 'Not approved'],
];
function DesignsReview() {
  const [status, setStatus] = useState('pending'),
    [list, setList] = useState(null),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState('');
  const load = () => {
    setList(null);
    api.admin
      .designs(status)
      .then(setList)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [status]);
  const act = async (id, patch) => {
    setBusy(id);
    setErr('');
    try {
      await api.admin.review(id, patch);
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
                {d.official && <span className="dbadge">SKThread design</span>}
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
                      Take out of the gallery
                    </button>
                  )}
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

function Messages() {
  const [m, e] = useLoad(api.admin.messages);
  if (e) return <p className="err">{e}</p>;
  if (!m) return <p>Loading…</p>;
  return (
    <div className="stack">
      {!m.length && <div className="box">No messages yet.</div>}
      {m.map((x) => (
        <div key={x.id} className="box">
          <b>{x.name}</b> ({x.email})
          <p className="cap">{new Date(x.created_at).toLocaleString()}</p>
          <p>{x.body}</p>
        </div>
      ))}
    </div>
  );
}
export default function Admin() {
  const { user, openLogin } = useAuth(),
    [tab, setTab] = useState('orders');
  if (!user || !['admin', 'staff'].includes(user.role))
    return (
      <div className="wrap pad">
        <div className="box">
          <h3>Staff area</h3>
          <p>Log in with an admin or staff account to continue.</p>
          <button className="btn" onClick={openLogin}>
            Log in
          </button>{' '}
          <Link to="/" className="btn ghost">
            Back home
          </Link>
        </div>
      </div>
    );
  return <Portal user={user} />;
}

const TABS = [
  ['overview', 'Overview'],
  ['orders', 'Orders'],
  ['products', 'Products', true],
  ['designs', 'Designs', true],
  ['users', 'Customers and staff', true],
  ['messages', 'Messages', true],
];
/** The staff workbench: a rail on the left, the chosen page on the right. Staff see the overview and orders. */
function Portal({ user }) {
  const [tab, setTab] = useState('overview'),
    [o, e, run] = useLoad(api.admin.orders),
    [filter, setFilter] = useState({ status: 'all', q: '' });
  const tabs = TABS.filter((t) => !t[2] || user.role === 'admin'),
    waiting = o ? o.filter((x) => x.status === 'new').length : 0;
  const openOrders = (status, q = '') => {
    setFilter({ status, q });
    setTab('orders');
    window.scrollTo(0, 0);
  };
  return (
    <div className="admin">
      <aside className="arail">
        <p className="abrand">Workshop</p>
        <nav aria-label="Admin">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              type="button"
              className={tab === k ? 'on' : ''}
              aria-current={tab === k ? 'page' : undefined}
              onClick={() => setTab(k)}
            >
              {l}
              {k === 'orders' && waiting > 0 && <b aria-label={waiting + ' new'}>{waiting}</b>}
            </button>
          ))}
        </nav>
        <p className="awho">
          {user.name}
          <span>{user.role === 'admin' ? 'Admin' : 'Staff'}</span>
        </p>
      </aside>
      <main className="amain">
        {(tab === 'overview' || tab === 'orders') &&
          (e ? (
            <p className="err">Orders could not be loaded: {e}</p>
          ) : !o ? (
            <p className="mu">Loading orders…</p>
          ) : tab === 'overview' ? (
            <AdminOverview orders={o} onOpenOrders={openOrders} />
          ) : (
            <Orders o={o} run={run} filter={filter} setFilter={setFilter} />
          ))}
        {tab === 'products' && (
          <>
            <header className="atop">
              <h2>Products</h2>
            </header>
            <Products />
          </>
        )}
        {tab === 'designs' && (
          <>
            <header className="atop">
              <h2>Designs</h2>
            </header>
            <DesignsReview />
          </>
        )}
        {tab === 'users' && (
          <>
            <header className="atop">
              <h2>Customers and staff</h2>
            </header>
            <Users me={user} />
          </>
        )}
        {tab === 'messages' && (
          <>
            <header className="atop">
              <h2>Messages</h2>
            </header>
            <Messages />
          </>
        )}
      </main>
    </div>
  );
}
