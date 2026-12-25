// A stand-in for the backend during the browser tests: a few products, and orders checked the way the real server
// checks them. GET /__last-order returns the last order received, so tests can see what the studio sent.
import http from 'node:http';
import fs from 'node:fs';

const PORT = Number(process.env.MOCK_PORT || 4010);
const products = [
  {
    id: 'p-tee',
    name: 'Classic T-shirt',
    section: 'Men',
    base: 'tee',
    price: 1500,
    color: '#ffffff',
    sleeves: true,
    active: true,
    imageUrl: null,
    backImageUrl: null,
  },
  {
    id: 'p-top',
    name: 'Women Top',
    section: 'Women',
    base: 'wtop',
    price: 1400,
    color: '#ffffff',
    sleeves: true,
    active: true,
    imageUrl: null,
    backImageUrl: null,
  },
  {
    id: 'p-drop',
    name: 'Oversized Tee',
    section: 'Men',
    base: 'drop',
    price: 1900,
    color: '#ffffff',
    sleeves: true,
    active: true,
    imageUrl: null,
    backImageUrl: null,
  },
  {
    id: 'p-polo',
    name: 'Polo',
    section: 'Men',
    base: 'polo',
    price: 2200,
    color: '#ffffff',
    sleeves: true,
    active: true,
    imageUrl: null,
    backImageUrl: null,
  },
  {
    id: 'p-crop',
    name: 'Ribbed Crop Tank',
    section: 'Women',
    base: 'crop',
    price: 1200,
    color: '#1b1b1f',
    sleeves: false,
    active: true,
    imageUrl: null,
    backImageUrl: null,
  },
  {
    id: 'p-hood',
    name: 'Pullover Hoodie',
    section: 'Men',
    base: 'hoodie',
    price: 3200,
    color: '#ffffff',
    sleeves: false,
    active: true,
    imageUrl: null,
    backImageUrl: null,
  },
];
let last = null;

// saved designs and the gallery: two ready designs to start with, made from the smile picture
let lastPrompt = null;
const SMILE =
  'data:image/png;base64,' +
  fs.readFileSync(new URL('./fixtures/smile.png', import.meta.url)).toString('base64');
const layer = (zone, x, y, size = 90) => ({ src: SMILE, x, y, size, mode: 'print', zone });
const designs = [
  {
    id: 'd-eid',
    name: 'Eid smile',
    category: 'Eid',
    product_id: 'p-tee',
    product_name: 'Classic T-shirt',
    product_base: 'tee',
    color: '#ffffff',
    sleeve: 'short',
    data: JSON.stringify({ front: [layer('Center chest', 200, 185)], back: [] }),
    preview_url: SMILE,
    status: 'published',
    official: true,
    uses: 12,
    owner: 'shop',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'd-team',
    name: 'Team crest',
    category: 'Team',
    product_id: 'p-polo',
    product_name: 'Polo',
    product_base: 'polo',
    color: '#1b1b1f',
    sleeve: 'short',
    data: JSON.stringify({
      front: [layer('Left chest', 245, 140, 56)],
      back: [layer('Upper back', 200, 135)],
    }),
    preview_url: SMILE,
    status: 'published',
    official: false,
    uses: 3,
    owner: 'someone',
    updated_at: new Date().toISOString(),
  },
];
const view = (d) => ({ ...d, mine: d.owner === 'me' });
const readBody = (q) =>
  new Promise((ok) => {
    let b = '';
    q.on('data', (c) => (b += c));
    q.on('end', () => ok(b ? JSON.parse(b) : {}));
  });

// sample orders for the admin pages: about 100 days of trade, made the same way every run
// a small red square, so the production sheet has a real picture to measure
const DOT =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC';
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const names = [
  'Ayesha Khan',
  'Bilal Ahmed',
  'Sana Malik',
  'Hamza Iqbal',
  'Zara Siddiqui',
  'Omar Farooq',
  'Hira Shah',
  'Danish Ali',
];
const STATUSES = ['new', 'in_production', 'shipped', 'delivered', 'cancelled'];
const adminOrders = Array.from({ length: 150 }, (_, i) => {
  const p = products[Math.floor(rnd() * products.length)],
    age = Math.floor(rnd() * rnd() * 100), // more orders lately
    qty = 1 + Math.floor(rnd() * rnd() * 12),
    emb = rnd() < 0.3,
    status =
      age < 3
        ? rnd() < 0.6
          ? 'new'
          : 'in_production'
        : age < 8
          ? STATUSES[1 + Math.floor(rnd() * 2)]
          : rnd() < 0.08
            ? 'cancelled'
            : 'delivered';
  return {
    id: 'o' + i,
    code: 'SK-' + String(1000 + i).padStart(6, '0'),
    product_name: p.name,
    product_base: p.base,
    product_image: null,
    color: rnd() < 0.6 ? '#ffffff' : '#1b1b1f',
    sleeve: 'short',
    size: 'M:' + qty,
    qty,
    total: (p.price + (emb ? 400 : 0)) * qty,
    status,
    created_at: new Date(Date.now() - age * 86400000 - Math.floor(rnd() * 80000000)).toISOString(),
    customer: {
      name: names[i % names.length],
      phone: '0300' + String(1000000 + i * 7919).slice(0, 7),
      address: 'House ' + (i + 3) + ', Block 4, Karachi',
    },
    designs: [
      {
        id: 'd' + i,
        side: 'front',
        zone: 'Center chest',
        method: emb ? 'embroidery' : 'print',
        x: 0.5,
        y: 0.4,
        size: 0.3,
        image_url: DOT,
      },
    ],
  };
});

function checkOrder(b) {
  if (!b || !Array.isArray(b.designs) || !b.designs.length) return 'designs missing';
  for (const s of ['front', 'back'])
    if (b.designs.filter((d) => d.side === s).length > 6) return 'too many pictures on the ' + s;
  for (const d of b.designs)
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(d.imageUrl)) return 'bad picture';
  if (b.sleeve && !/^(none|short|full)$/.test(b.sleeve)) return 'bad sleeve';
  if (String(b.size).includes(':')) {
    const sum = b.size.split(',').reduce((n, p) => n + Number(p.split(':')[1]), 0);
    if (sum !== b.qty) return 'sizes do not add up';
  }
  return null;
}

http
  .createServer(async (q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*');
    r.setHeader('Access-Control-Allow-Headers', '*');
    r.setHeader('Access-Control-Allow-Methods', '*');
    if (q.method === 'OPTIONS') return r.end();
    r.setHeader('Content-Type', 'application/json');
    if (q.url === '/api/products') return r.end(JSON.stringify(products));
    // Draw with AI: answers after a moment, like the real generator, with the smile picture
    if (q.url === '/api/ai/generate' && q.method === 'POST') {
      const b = await readBody(q);
      lastPrompt = b.prompt;
      await new Promise((ok) => setTimeout(ok, 1800));
      return r.end(JSON.stringify({ imageUrl: SMILE, remaining: 4 }));
    }
    if (q.url === '/__last-prompt') return r.end(JSON.stringify(lastPrompt));
    if (q.url === '/api/auth/google' && q.method === 'POST') {
      let body = '';
      q.on('data', (c) => (body += c));
      q.on('end', () => {
        if (JSON.parse(body).credential !== 'google-test-credential') {
          r.statusCode = 401;
          return r.end(
            JSON.stringify({ error: 'Google sign-in didn’t go through. Please try again.' })
          );
        }
        r.end(
          JSON.stringify({
            token: 'test-token',
            user: {
              id: 'g1',
              name: 'Google Customer',
              email: 'g@example.com',
              role: 'customer',
              plan: 'free',
            },
          })
        );
      });
      return;
    }
    if (q.url === '/api/admin/orders') return r.end(JSON.stringify(adminOrders));
    if (q.url === '/api/admin/products') return r.end(JSON.stringify(products));
    if (q.url === '/api/admin/users')
      return r.end(
        JSON.stringify([
          { id: 'u1', name: 'Test Admin', email: 'admin@example.com', role: 'admin', plan: 'free' },
        ])
      );
    if (q.url === '/api/admin/messages') return r.end('[]');
    const st = /^\/api\/admin\/orders\/(\w+)\/status$/.exec(q.url);
    if (st && q.method === 'PATCH') {
      let body = '';
      q.on('data', (c) => (body += c));
      q.on('end', () => {
        const o = adminOrders.find((x) => x.id === st[1]);
        if (o) o.status = JSON.parse(body).status;
        r.end('{}');
      });
      return;
    }
    if (
      q.url.startsWith('/api/designs') ||
      q.url.startsWith('/api/admin/designs') ||
      q.url === '/api/orders/mine'
    ) {
      (async () => {
        const u = new URL(q.url, 'http://x'),
          path = u.pathname,
          m = /^\/api\/(?:admin\/)?designs\/([\w-]+)(?:\/(publish|unpublish))?$/.exec(path),
          send = (v, code = 200) => {
            r.statusCode = code;
            r.end(JSON.stringify(v));
          };
        if (path === '/api/orders/mine')
          return send(
            adminOrders.slice(0, 2).map((o) => ({
              ...o,
              product_id: products.find((p) => p.name === o.product_name)?.id,
            }))
          );
        if (path === '/api/designs/gallery') {
          const c = u.searchParams.get('category'),
            pid = u.searchParams.get('productId');
          return send(
            designs
              .filter(
                (d) =>
                  d.status === 'published' &&
                  (!c || d.category === c) &&
                  (!pid || d.product_id === pid)
              )
              .sort((a, b) => b.uses - a.uses)
              .map(view)
          );
        }
        if (path === '/api/designs/mine')
          return send(designs.filter((d) => d.owner === 'me').map(view));
        if (path === '/api/admin/designs')
          return send(designs.filter((d) => d.status === u.searchParams.get('status')).map(view));
        if (path === '/api/designs' && q.method === 'POST') {
          const b = await readBody(q),
            p = products.find((x) => x.id === b.productId);
          const d = {
            id: 'd-' + (designs.length + 1),
            name: b.name,
            category: null,
            product_id: p.id,
            product_name: p.name,
            product_base: p.base,
            color: b.color,
            sleeve: b.sleeve,
            data: b.data,
            preview_url: b.preview,
            status: 'private',
            official: false,
            uses: 0,
            owner: 'me',
            updated_at: new Date().toISOString(),
          };
          designs.push(d);
          return send(view(d));
        }
        const d = m && designs.find((x) => x.id === m[1]);
        if (!d) return send({ error: 'That design no longer exists' }, 404);
        if (m[2] === 'publish') {
          d.category = (await readBody(q)).category;
          d.status = 'pending';
          return send(view(d));
        }
        if (m[2] === 'unpublish') {
          d.status = 'private';
          return send(view(d));
        }
        if (q.method === 'PUT') {
          const b = await readBody(q);
          Object.assign(d, {
            name: b.name,
            data: b.data,
            color: b.color,
            sleeve: b.sleeve,
            preview_url: b.preview || d.preview_url,
          });
          return send(view(d));
        }
        if (q.method === 'PATCH') {
          Object.assign(
            d,
            Object.fromEntries(Object.entries(await readBody(q)).filter(([, v]) => v != null))
          );
          return send(view(d));
        }
        if (q.method === 'DELETE') {
          designs.splice(designs.indexOf(d), 1);
          return send({});
        }
        return send(view(d));
      })();
      return;
    }
    if (q.url === '/__last-order') return r.end(JSON.stringify(last));
    if (q.url === '/api/orders' && q.method === 'POST') {
      let body = '';
      q.on('data', (c) => (body += c));
      q.on('end', () => {
        const b = JSON.parse(body || '{}'),
          err = checkOrder(b);
        if (err) {
          r.statusCode = 400;
          return r.end(JSON.stringify({ error: err }));
        }
        last = b;
        r.end(JSON.stringify({ code: 'NQ-000001', total: 4200 }));
      });
      return;
    }
    r.statusCode = 404;
    r.end('{"error":"not in the test server"}');
  })
  .listen(PORT, () => console.log('mock API on ' + PORT));
