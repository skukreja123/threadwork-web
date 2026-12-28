import { useEffect, useMemo, useRef, useState } from 'react';
import AiUsagePanel from './AiUsagePanel';
import { STATUS_INFO, STATUS_ORDER, change, niceMax, overview, rs, rsShort } from './adminStats';

const RANGES = [
  [7, '7 days'],
  [30, '30 days'],
  [90, '90 days'],
];
const fmtDay = (t, opts = { day: 'numeric', month: 'short' }) =>
  new Date(t).toLocaleDateString('en-GB', opts);

/** Up or down against the period before, with an arrow so it never relies on colour alone. */
function Delta({ now, before, days, invert }) {
  const c = change(now, before);
  if (c === null) return <span className="delta">No earlier orders to compare</span>;
  const good = invert ? c < 0 : c > 0,
    cls = c === 0 ? '' : good ? ' up' : ' down';
  return (
    <span className={'delta' + cls}>
      <span aria-hidden="true">{c > 0 ? '▲' : c < 0 ? '▼' : '■'}</span> {Math.abs(c)}%{' '}
      {c >= 0 ? 'more' : 'less'} than the {days} days before
    </span>
  );
}

/** Money earned per day (per week for 90 days), with a tape-measure axis. */
function RevenueChart({ s, days }) {
  const [hover, setHover] = useState(null),
    [table, setTable] = useState(false),
    box = useRef(null),
    [W, setW] = useState(1000);
  // drawn at the width it is shown at, so the text stays the same size on a phone and a wide screen
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [table]);
  const narrow = W < 560;
  const H = narrow ? 220 : 290,
    padL = narrow ? 50 : 64,
    padR = 8,
    padT = 14,
    tape = 24,
    plotH = H - padT - tape,
    n = s.buckets.length,
    max = niceMax(Math.max(...s.buckets.map((b) => b.revenue))),
    slot = (W - padL - padR) / n,
    bw = Math.max(2, Math.min(34, slot - (slot < 14 ? 2 : 6))),
    y = (v) => padT + plotH - (v / max) * plotH,
    label = (b) =>
      s.step > 1
        ? `${fmtDay(b.t)} to ${fmtDay(b.to - 86400000)}`
        : fmtDay(b.t, { weekday: 'short', day: 'numeric', month: 'short' }),
    every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - padL) / 72))));
  const h = hover !== null ? s.buckets[hover] : null;
  return (
    <section className="apanel wide" aria-labelledby="rev-h">
      <div className="ahead">
        <div>
          <h3 id="rev-h">Money earned</h3>
          <p className="cap">
            {s.step > 1 ? 'Per week' : 'Per day'}, last {days} days. Cancelled orders are left out.
          </p>
        </div>
        <button type="button" className="textbtn" onClick={() => setTable((t) => !t)}>
          {table ? 'Show the chart' : 'Show as a table'}
        </button>
      </div>
      {table ? (
        <div className="tbl">
          <table>
            <thead>
              <tr>
                <th>{s.step > 1 ? 'Week' : 'Day'}</th>
                <th className="amt">Orders</th>
                <th className="amt">Money earned</th>
              </tr>
            </thead>
            <tbody>
              {s.buckets.map((b) => (
                <tr key={b.t}>
                  <td>{label(b)}</td>
                  <td className="amt">{b.orders}</td>
                  <td className="amt">{rs(b.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chartbox" ref={box} onPointerLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Money earned, last ${days} days`}>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
              <g key={f}>
                <line className="grid" x1={padL} x2={W - padR} y1={y(max * f)} y2={y(max * f)} />
                <text className="axis" x={padL - 10} y={y(max * f) + 4} textAnchor="end">
                  {rsShort(max * f)}
                </text>
              </g>
            ))}
            {s.buckets.map((b, i) => {
              const x = padL + i * slot + (slot - bw) / 2,
                top = y(b.revenue),
                hgt = padT + plotH - top,
                r = Math.min(4, bw / 2, hgt);
              return (
                <g key={b.t}>
                  {b.revenue > 0 && (
                    <path
                      className={'bar' + (hover === i ? ' on' : '')}
                      d={`M${x} ${padT + plotH}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + bw - r}Q${x + bw} ${top} ${x + bw} ${top + r}V${padT + plotH}Z`}
                    />
                  )}
                  {/* the hover target is the whole column, wider and taller than the bar */}
                  <rect
                    x={padL + i * slot}
                    y={padT}
                    width={slot}
                    height={plotH + tape}
                    fill="transparent"
                    onPointerEnter={() => setHover(i)}
                  />
                </g>
              );
            })}
            {/* the tape measure: the x axis, with a tick per bar and a date every few */}
            <rect
              className="mtape"
              x={padL}
              y={padT + plotH + 2}
              width={W - padL - padR}
              height={22}
              rx={3}
            />
            {s.buckets.map((b, i) => {
              const cx = padL + i * slot + slot / 2,
                major = i % every === 0;
              return (
                <g key={'t' + b.t}>
                  <line
                    className="tick"
                    x1={cx}
                    x2={cx}
                    y1={padT + plotH + 2}
                    y2={padT + plotH + (major ? 8 : 5)}
                  />
                  {major && (
                    <text className="tapelab" x={cx} y={padT + plotH + 17} textAnchor="middle">
                      {fmtDay(b.t)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {h && (
            <div
              className="tip"
              style={{
                left: `${((padL + hover * slot + slot / 2) / W) * 100}%`,
                top: `${(Math.max(y(h.revenue), padT + 30) / H) * 100}%`,
              }}
              role="status"
            >
              <b>{rs(h.revenue)}</b>
              <span>
                {label(h)}, {h.orders} order{h.orders === 1 ? '' : 's'}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Every order by where it stands now: one bar split by status, each part labelled. */
function Pipeline({ s, onOpen }) {
  const total = s.status.reduce((t, x) => t + x.n, 0) || 1,
    shown = s.status.filter((x) => x.n);
  return (
    <section className="apanel" aria-labelledby="pipe-h">
      <div className="ahead">
        <div>
          <h3 id="pipe-h">On the workshop floor</h3>
          <p className="cap">All orders, by where they stand now.</p>
        </div>
      </div>
      <div
        className="pipe"
        role="img"
        aria-label={shown.map((x) => `${STATUS_INFO[x.k].label} ${x.n}`).join(', ')}
      >
        {shown.map((x) => (
          <span
            key={x.k}
            style={{ flexGrow: x.n, background: STATUS_INFO[x.k].color }}
            title={`${STATUS_INFO[x.k].label}: ${x.n}`}
          />
        ))}
      </div>
      <ul className="pipelist">
        {STATUS_ORDER.map((k) => {
          const n = s.status.find((x) => x.k === k).n;
          return (
            <li key={k}>
              <button type="button" onClick={() => onOpen(k)}>
                <i style={{ background: STATUS_INFO[k].color }} aria-hidden="true" />
                <span>{STATUS_INFO[k].label}</span>
                <b>{n}</b>
                <small>{Math.round((n / total) * 100)}%</small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Best sellers by money, with a bar each; the value sits in text ink at the end. */
function BestSellers({ s, days }) {
  const max = Math.max(1, ...s.top.map((p) => p.revenue));
  return (
    <section className="apanel" aria-labelledby="best-h">
      <div className="ahead">
        <div>
          <h3 id="best-h">Best sellers</h3>
          <p className="cap">By money earned, last {days} days.</p>
        </div>
      </div>
      {!s.top.length ? (
        <p className="mu">No paid orders in this period yet.</p>
      ) : (
        <ul className="hbars">
          {s.top.map((p) => (
            <li key={p.name} className={p.other ? 'other' : ''}>
              <span className="hname">{p.name}</span>
              <span className="htrack" title={`${p.name}: ${rs(p.revenue)}, ${p.pieces} pieces`}>
                <span style={{ width: `${(p.revenue / max) * 100}%` }} />
              </span>
              <span className="hval">
                {rsShort(p.revenue)}
                <small>{p.pieces} pcs</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Methods s={s} />
    </section>
  );
}

/** Print against embroidery, counted per picture. */
function Methods({ s }) {
  const { print, embroidery } = s.methods,
    t = print + embroidery;
  if (!t) return null;
  const pp = Math.round((print / t) * 100);
  return (
    <div className="methods">
      <p className="mlabel">How the pictures are made</p>
      <div className="split" role="img" aria-label={`Print ${print}, embroidery ${embroidery}`}>
        <span className="pr" style={{ flexGrow: print }} />
        <span className="em" style={{ flexGrow: embroidery }} />
      </div>
      <div className="splitkey">
        <span>
          <i className="pr" aria-hidden="true" /> Print {print} ({pp}%)
        </span>
        <span>
          <i className="em" aria-hidden="true" /> Embroidery {embroidery} ({100 - pp}%)
        </span>
      </div>
    </div>
  );
}

export function StatusPill({ status }) {
  const i = STATUS_INFO[status] || { label: status, color: '#a3a8b6' };
  return (
    <span className="pill">
      <i style={{ background: i.color }} aria-hidden="true" />
      {i.label}
    </span>
  );
}

export default function AdminOverview({ orders, onOpenOrders }) {
  const [days, setDays] = useState(30),
    s = useMemo(() => overview(orders, days), [orders, days]);
  const latest = [...orders]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 6);
  return (
    <div className="aview">
      <header className="atop">
        <div>
          <h2>Overview</h2>
          <p className="mu">
            {fmtDay(s.start, { day: 'numeric', month: 'long' })} to{' '}
            {fmtDay(s.end - 86400000, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="seg" role="group" aria-label="Period">
          {RANGES.map(([d, l]) => (
            <button
              key={d}
              className={days === d ? 'on' : ''}
              aria-pressed={days === d}
              onClick={() => setDays(d)}
            >
              {l}
            </button>
          ))}
        </div>
      </header>

      <dl className="figures">
        <div>
          <dt>Money earned</dt>
          <dd>{rs(s.revenue)}</dd>
          <Delta now={s.revenue} before={s.prevRevenue} days={days} />
        </div>
        <div>
          <dt>Orders</dt>
          <dd>{s.orders}</dd>
          <span className="delta">{s.pieces} pieces to make</span>
        </div>
        <div>
          <dt>Average order</dt>
          <dd>{rs(s.avg)}</dd>
          <Delta now={s.avg} before={s.prevAvg} days={days} />
        </div>
        <div className="act">
          <dt>Waiting to start</dt>
          <dd>{s.waiting}</dd>
          <button type="button" className="textbtn" onClick={() => onOpenOrders('new')}>
            {s.making} in production. Open new orders
          </button>
        </div>
      </dl>

      <AiUsagePanel />

      <RevenueChart s={s} days={days} />

      <div className="agrid">
        <Pipeline s={s} onOpen={onOpenOrders} />
        <BestSellers s={s} days={days} />
      </div>

      <section className="apanel" aria-labelledby="late-h">
        <div className="ahead">
          <h3 id="late-h">Latest orders</h3>
          <button type="button" className="textbtn" onClick={() => onOpenOrders('all')}>
            See all orders
          </button>
        </div>
        <div className="tbl">
          <table className="atable">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Product</th>
                <th>Placed</th>
                <th className="amt">Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {latest.map((o) => (
                <tr key={o.id}>
                  <td>
                    <button
                      type="button"
                      className="code"
                      onClick={() => onOpenOrders('all', o.code)}
                    >
                      {o.code}
                    </button>
                  </td>
                  <td>{o.customer.name}</td>
                  <td>
                    {o.product_name} <span className="mu">× {o.qty}</span>
                  </td>
                  <td>
                    {fmtDay(o.created_at, {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="amt">{rs(o.total)}</td>
                  <td>
                    <StatusPill status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
