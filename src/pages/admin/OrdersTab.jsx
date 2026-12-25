import { useMemo, useState } from 'react';
import Flat from '@/components/garment/Flat';
import ProductionSheet from './ProductionSheet';
import PhotoStage from '@/components/garment/PhotoStage';
import { api, imgSrc } from '@/api/client';
import { SLEEVE_NAMES } from '@/lib/garment/shapes';
import { StatusPill } from './AdminOverview';
import { STATUS_INFO, STATUS_ORDER, rs } from './adminStats';

/*
  Admin: the Orders tab. Filter by status, search, change an order's status, open its production sheet.
*/
const STATUS = ['new', 'in_production', 'shipped', 'delivered', 'cancelled'];
export function OrdersTab({ o, run, filter, setFilter }) {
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
