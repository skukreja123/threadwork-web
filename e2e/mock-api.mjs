// A stand-in for the backend during the browser tests: a few products, and orders checked the way the real server
// checks them. GET /__last-order returns the last order received, so tests can see what the studio sent.
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';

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
let lastTranslate = null;
// popular picks: a few of the real ones, served from fixtures/picks like the API serves /picks
const pick = (id, name, topic, kind, file, dark, position) => ({
  id,
  name,
  topic,
  kind,
  image_url: '/picks/' + file + '.svg',
  dark_image_url: dark ? '/picks/' + file + '-dark.svg' : null,
  position,
  active: true,
});
const picks = [
  pick('k1', 'Line smile', 'Smileys', 'embroidery', 'both-line-smile', true, 10),
  pick('k2', 'Wink', 'Smileys', 'embroidery', 'both-wink', true, 20),
  pick('k3', 'Heart eyes', 'Smileys', 'embroidery', 'both-heart-eyes', false, 30),
  pick('k4', 'Sunglasses', 'Smileys', 'embroidery', 'both-cool', false, 40),
  pick('k5', 'Butterfly', 'Cute', 'embroidery', 'her-butterfly', true, 50),
  pick('k6', 'Daisies', 'Flowers', 'embroidery', 'her-daisies', false, 60),
  pick('k7', 'Cherry blossom', 'Flowers', 'print', 'her-blossom', false, 70),
  pick('k8', 'Cricket', 'Sporty', 'embroidery', 'him-cricket', true, 80),
  pick('k9', 'Planet', 'Outdoors', 'print', 'him-planet', false, 90),
];
const uploads = {};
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
// Naqsh Pro: the test user's plan. POST /__plan {ai, plan} sets it up for a test; GET /__last-message shows the
// last message sent (the upgrade form sends one)
const plan = { plan: 'free', pro_until: null, aiUsed: 0, designLimit: null, clean: 0 };
// AI pictures drawn today across the shop, for the admin's usage bar. POST /__ai-usage {today} sets it for a test.
const aiDay = { today: 0 };
// the Founding 100: sign-ups in order (POST /__waitlist {taken} pre-fills a number of them for a test)
const waitlist = [];
const normContact = (c) => {
  c = String(c || '').trim();
  if (c.includes('@'))
    return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(c.toLowerCase()) ? c.toLowerCase() : null;
  const d = c.replace(/[\s\-().+]/g, '');
  if (!/^\d{10,15}$/.test(d)) return null;
  return d.length === 11 && d.startsWith('03') ? '+92' + d.slice(1) : '+' + d;
};
const aiUsageView = () => {
  const now = new Date(),
    day = (k) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - k));
  return {
    today: aiDay.today,
    limit: 129,
    neurons_used: aiDay.today * 77,
    neurons_limit: 10000,
    neurons_per_picture: 77,
    resets_at: day(-1).toISOString(),
    days: [6, 5, 4, 3, 2, 1, 0].map((k) => ({
      day: day(k).toISOString().slice(0, 10),
      pictures: k === 0 ? aiDay.today : [12, 30, 8, 45, 20, 64][k - 1],
    })),
  };
};
const LIMITS = { free: { ai: 10, designs: 10 }, pro: { ai: 100, designs: 100 } };
const planView = () => ({
  plan: plan.plan,
  pro_until: plan.pro_until,
  ai: { used: plan.aiUsed, limit: LIMITS[plan.plan].ai },
  designs: {
    used: designs.filter((d) => d.owner === 'me').length,
    limit: plan.designLimit ?? LIMITS[plan.plan].designs,
  },
  clean: { used: plan.clean, limit: plan.plan === 'pro' ? null : 4 },
});
let lastMessage = null;
const messages = [];
const planSettings = { pro_price: 599, jazzcash: '', easypaisa: '', pay_name: '' };
const plansInfo = () => ({
  ...planSettings,
  free_ai: 10,
  pro_ai: 100,
  free_designs: 10,
  free_clean_images: 4,
  pro_designs: 100,
});
const customer = {
  id: 'c1',
  name: 'Ayesha Customer',
  email: 'ayesha@example.com',
  role: 'customer',
  ai_used: 3,
  designs: 2,
  created_at: new Date(Date.now() - 86400000).toISOString(), // signed up yesterday
};
const grants = [];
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
    // pictures: the picks from fixtures, and admin uploads (kept in memory)
    if (q.url.startsWith('/picks/')) {
      const f = new URL(
        './fixtures/picks/' + q.url.slice(7).replace(/[^a-z0-9.-]/g, ''),
        import.meta.url
      );
      if (!fs.existsSync(f)) return ((r.statusCode = 404), r.end('{}'));
      r.setHeader('Content-Type', 'image/svg+xml');
      return r.end(fs.readFileSync(f));
    }
    if (q.url.startsWith('/uploads/') && uploads[q.url]) {
      r.setHeader('Content-Type', 'image/png');
      return r.end(uploads[q.url]);
    }
    if (q.url === '/api/admin/uploads' && q.method === 'POST') {
      const chunks = [];
      for await (const c of q) chunks.push(c);
      const raw = Buffer.concat(chunks),
        start = raw.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47])), // the PNG inside the form
        url = '/uploads/' + crypto.randomUUID() + '.png';
      uploads[url] = start >= 0 ? raw.subarray(start) : raw;
      return r.end(JSON.stringify({ url }));
    }
    const ordered = () => [...picks].sort((a, b) => a.position - b.position);
    if (q.url === '/api/picks') return r.end(JSON.stringify(ordered().filter((p) => p.active)));
    if (q.url === '/api/admin/picks' && q.method === 'GET') return r.end(JSON.stringify(ordered()));
    if (q.url === '/api/admin/picks' && q.method === 'POST') {
      const b = await readBody(q),
        p = { ...b, id: 'k' + (picks.length + 1) + Date.now(), position: 1000 + picks.length };
      picks.push(p);
      return r.end(JSON.stringify(p));
    }
    const pm = /^\/api\/admin\/picks\/([\w-]+)(\/move)?$/.exec(q.url);
    if (pm) {
      const p = picks.find((x) => x.id === pm[1]);
      if (!p)
        return (
          (r.statusCode = 404),
          r.end(JSON.stringify({ error: 'That pick no longer exists' }))
        );
      if (pm[2]) {
        const by = Number((await readBody(q)).by),
          same = ordered().filter((x) => x.topic === p.topic),
          other = same[same.indexOf(p) + by];
        if (other) [p.position, other.position] = [other.position, p.position];
        return r.end(JSON.stringify(ordered()));
      }
      if (q.method === 'PUT') return r.end(JSON.stringify(Object.assign(p, await readBody(q))));
      if (q.method === 'DELETE') {
        picks.splice(picks.indexOf(p), 1);
        return ((r.statusCode = 204), r.end());
      }
    }
    if (q.url === '/api/me/plan') return r.end(JSON.stringify(planView()));
    if (q.url === '/api/plans') return r.end(JSON.stringify(plansInfo()));
    if (q.url === '/api/me/clean-image' && q.method === 'POST') {
      if (plan.plan === 'pro') return r.end(JSON.stringify({ clean: true, left: null }));
      if (plan.clean >= 4) return r.end(JSON.stringify({ clean: false, left: 0 }));
      plan.clean++;
      return r.end(JSON.stringify({ clean: true, left: 4 - plan.clean }));
    }
    if (q.url === '/api/admin/plans' && q.method === 'PUT') {
      const b = await readBody(q);
      Object.assign(planSettings, {
        pro_price: b.proPrice,
        jazzcash: b.jazzcash,
        easypaisa: b.easypaisa,
        pay_name: b.payName,
      });
      return r.end(JSON.stringify(plansInfo()));
    }
    if (q.url === '/__ai-usage' && q.method === 'POST') {
      aiDay.today = (await readBody(q)).today;
      return r.end('{}');
    }
    if (q.url === '/api/admin/ai-usage') return r.end(JSON.stringify(aiUsageView()));
    if (q.url === '/__waitlist' && q.method === 'POST') {
      const { taken } = await readBody(q);
      waitlist.length = 0;
      for (let i = 0; i < taken; i++)
        waitlist.push({
          id: i + 1,
          name: 'Person ' + (i + 1),
          contact: `p${i + 1}@example.com`,
          wants: ['name', 'society', 'own'][i % 3],
          society: null,
          created_at: new Date().toISOString(),
        });
      return r.end('{}');
    }
    if (q.url === '/api/waitlist/count')
      return r.end(JSON.stringify({ taken: waitlist.length, total: 100 }));
    if (q.url === '/api/waitlist' && q.method === 'POST') {
      const b = await readBody(q),
        contact = normContact(b.contact);
      if (!contact) {
        r.statusCode = 400;
        return r.end(JSON.stringify({ error: 'Enter an email address or a WhatsApp number.' }));
      }
      let e = waitlist.find((x) => x.contact === contact),
        already = !!e;
      if (!e) {
        e = {
          id: waitlist.length + 1,
          name: b.name,
          contact,
          wants: b.wants,
          society: b.wants === 'society' ? b.society || null : null,
          created_at: new Date().toISOString(),
        };
        waitlist.push(e);
      }
      const place = waitlist.indexOf(e) + 1;
      return r.end(
        JSON.stringify({
          place,
          founding: place <= 100,
          already,
          taken: waitlist.length,
          total: 100,
        })
      );
    }
    if (q.url === '/api/admin/waitlist')
      return r.end(
        JSON.stringify(
          waitlist.map((x, i) => ({
            ...x,
            place: i + 1,
            founding: i < 100,
            kind: x.contact.includes('@') ? 'email' : 'whatsapp',
          }))
        )
      );
    if (q.url === '/__plan' && q.method === 'POST') {
      const b = await readBody(q);
      if (b.ai != null) plan.aiUsed = b.ai;
      if (b.clean != null) plan.clean = b.clean;
      if ('designs' in b) plan.designLimit = b.designs; // a test's own limit (designs are kept between tests)
      if (b.plan) {
        plan.plan = b.plan;
        plan.pro_until = b.plan === 'pro' ? '2027-01-26T10:00:00Z' : null;
      }
      return r.end('{}');
    }
    if (q.url === '/api/messages' && q.method === 'POST') {
      lastMessage = await readBody(q);
      messages.unshift({
        id: 'msg' + messages.length,
        ...lastMessage,
        created_at: new Date().toISOString(),
      });
      return r.end('{}');
    }
    if (q.url === '/__last-message') return r.end(JSON.stringify(lastMessage));
    // Draw with AI: answers after a moment, like the real generator, with the smile picture; counts this month's
    if (q.url === '/api/ai/generate' && q.method === 'POST') {
      const b = await readBody(q),
        limit = LIMITS[plan.plan].ai;
      if (plan.aiUsed >= limit) {
        r.statusCode = 402;
        return r.end(
          JSON.stringify({
            error: `You've used your ${limit} free AI pictures this month. Get Naqsh Pro for more.`,
          })
        );
      }
      lastPrompt = b.prompt;
      await new Promise((ok) => setTimeout(ok, 1800));
      plan.aiUsed++;
      return r.end(JSON.stringify({ imageUrl: SMILE, remaining: limit - plan.aiUsed }));
    }
    if (q.url === '/__last-prompt') return r.end(JSON.stringify(lastPrompt));
    // the translator: a name spelled by sound, words by meaning, with what each reads as
    if (q.url === '/api/translate' && q.method === 'POST') {
      const b = await readBody(q);
      lastTranslate = b;
      const ur = {
        name: [
          { text: 'علی', back: 'Ali' },
          { text: 'عَلی', back: 'Ali (with a mark)' },
        ],
        phrase: [{ text: 'سکون', back: 'Peace, calm' }],
      };
      const options =
        b.to === 'ur'
          ? ur[b.mode]
          : b.to === 'zh'
            ? [{ text: '阿里', back: 'A-li' }]
            : [{ text: b.text, back: b.text }];
      return r.end(JSON.stringify({ options, left: 49 }));
    }
    if (q.url === '/__last-translate') return r.end(JSON.stringify(lastTranslate));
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
          {
            id: 'u1',
            name: 'Test Admin',
            email: 'admin@example.com',
            role: 'admin',
            plan: 'free',
            ai_used: 0,
            designs: 0,
          },
          {
            ...customer,
            plan: customer.pro_until ? 'pro' : 'free',
            pro_until: customer.pro_until || null,
          },
        ])
      );
    if (q.url === '/api/admin/users/c1/pro') {
      if (q.method === 'POST') {
        const b = await readBody(q);
        customer.pro_until = new Date(Date.UTC(2027, b.months, 26)).toISOString();
        grants.unshift({
          months: b.months,
          pro_until: customer.pro_until,
          note: b.note,
          created_at: new Date().toISOString(),
        });
        return r.end(JSON.stringify(customer));
      }
      if (q.method === 'DELETE') {
        customer.pro_until = null;
        grants.unshift({
          months: 0,
          pro_until: null,
          note: 'Pro taken away',
          created_at: new Date().toISOString(),
        });
        return r.end(JSON.stringify(customer));
      }
      return r.end(JSON.stringify(grants));
    }
    if (q.url === '/api/admin/messages') return r.end(JSON.stringify(messages));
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
          m = /^\/api\/(?:admin\/)?designs\/([\w-]+)(?:\/(publish|unpublish|share-link))?$/.exec(
            path
          ),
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
          if (planView().designs.used >= planView().designs.limit)
            return send(
              {
                error:
                  'Free accounts can keep 10 designs. Delete one, or get Naqsh Pro to keep up to 100.',
              },
              402
            );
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
        if (m[2] === 'share-link') {
          d.shared = true;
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
