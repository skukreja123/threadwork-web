/*
  Numbers for the admin overview, worked out from the order list the portal already loads.
  Cancelled orders count as orders placed but never as money earned.
*/
export const STATUS_INFO = {
  new: { label: 'New', color: '#c79a10' },
  in_production: { label: 'In production', color: '#4e5bc4' },
  shipped: { label: 'Shipped', color: '#c45a8e' },
  delivered: { label: 'Delivered', color: '#2f8f58' },
  cancelled: { label: 'Cancelled', color: '#a3a8b6' },
};
export const STATUS_ORDER = ['new', 'in_production', 'shipped', 'delivered', 'cancelled'];

const DAY = 86400000;
/** Midnight, local time, of the day a moment falls on. */
const dayStart = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const earned = (o) => (o.status === 'cancelled' ? 0 : o.total);

/** Everything the overview shows, for the last `days` days (today included), compared with the days before. */
export function overview(orders, days, now = Date.now()) {
  const end = dayStart(now) + DAY,
    start = end - days * DAY,
    prevStart = start - days * DAY,
    at = (o) => new Date(o.created_at).getTime();
  const cur = orders.filter((o) => at(o) >= start && at(o) < end),
    prev = orders.filter((o) => at(o) >= prevStart && at(o) < start);
  const sum = (list) => list.reduce((t, o) => t + earned(o), 0),
    paid = (list) => list.filter((o) => o.status !== 'cancelled');
  const revenue = sum(cur),
    prevRevenue = sum(prev),
    avg = paid(cur).length ? revenue / paid(cur).length : 0,
    prevAvg = paid(prev).length ? prevRevenue / paid(prev).length : 0;

  // money per day; long ranges are grouped by week so the bars stay readable
  const step = days > 45 ? 7 : 1,
    buckets = [];
  for (let t = start; t < end; t += step * DAY)
    buckets.push({ t, to: Math.min(end, t + step * DAY), revenue: 0, orders: 0 });
  for (const o of cur) {
    const b = buckets[Math.floor((at(o) - start) / (step * DAY))];
    if (!b) continue;
    b.orders++;
    b.revenue += earned(o);
  }

  // what is on the workshop floor right now, whenever it was ordered
  const status = STATUS_ORDER.map((k) => ({ k, n: orders.filter((o) => o.status === k).length }));

  // best sellers by money, top five; the rest folded into one row
  const byProduct = {};
  for (const o of paid(cur)) {
    const p = (byProduct[o.product_name] ||= { name: o.product_name, revenue: 0, pieces: 0 });
    p.revenue += o.total;
    p.pieces += o.qty;
  }
  const ranked = Object.values(byProduct).sort((a, b) => b.revenue - a.revenue),
    top = ranked.slice(0, 5),
    rest = ranked.slice(5);
  if (rest.length)
    top.push({
      name: `${rest.length} other product${rest.length > 1 ? 's' : ''}`,
      revenue: rest.reduce((t, p) => t + p.revenue, 0),
      pieces: rest.reduce((t, p) => t + p.pieces, 0),
      other: true,
    });

  // how the pictures are made
  let print = 0,
    embroidery = 0;
  for (const o of paid(cur))
    for (const d of o.designs || []) d.method === 'embroidery' ? embroidery++ : print++;

  return {
    start,
    end,
    step,
    revenue,
    prevRevenue,
    orders: cur.length,
    prevOrders: prev.length,
    pieces: paid(cur).reduce((t, o) => t + o.qty, 0),
    avg,
    prevAvg,
    waiting: orders.filter((o) => o.status === 'new').length,
    making: orders.filter((o) => o.status === 'in_production').length,
    buckets,
    status,
    top,
    methods: { print, embroidery },
  };
}

/** Change against the period before, as a whole percentage; null when there is nothing to compare with. */
export const change = (now, before) =>
  before ? Math.round(((now - before) / before) * 100) : null;
export const rs = (n) => 'Rs. ' + Math.round(n).toLocaleString('en-PK');
/** Short money for chart axes: Rs. 12k, Rs. 1.2M. */
export const rsShort = (n) =>
  n >= 1e6
    ? 'Rs. ' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M'
    : n >= 1e3
      ? 'Rs. ' + Math.round(n / 1e3) + 'k'
      : 'Rs. ' + Math.round(n);
/** A rounded top for the axis: 1, 2 or 5 times a power of ten, split into `ticks` steps. */
export function niceMax(v, ticks = 4) {
  if (v <= 0) return ticks;
  const raw = v / ticks,
    p = 10 ** Math.floor(Math.log10(raw)),
    m = raw / p,
    nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return nice * p * ticks;
}
