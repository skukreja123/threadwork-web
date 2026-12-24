// A stand-in for the backend during the browser tests: a few products, and orders checked the way the real server
// checks them. GET /__last-order returns the last order received, so tests can see what the studio sent.
import http from 'node:http';

const PORT = Number(process.env.MOCK_PORT || 4010);
const products = [
  { id: 'p-tee', name: 'Classic T-shirt', section: 'Men', base: 'tee', price: 1500, color: '#ffffff', sleeves: true, active: true, imageUrl: null, backImageUrl: null },
  { id: 'p-top', name: 'Women Top', section: 'Women', base: 'wtop', price: 1400, color: '#ffffff', sleeves: true, active: true, imageUrl: null, backImageUrl: null },
  { id: 'p-drop', name: 'Oversized Tee', section: 'Men', base: 'drop', price: 1900, color: '#ffffff', sleeves: true, active: true, imageUrl: null, backImageUrl: null },
  { id: 'p-polo', name: 'Polo', section: 'Men', base: 'polo', price: 2200, color: '#ffffff', sleeves: true, active: true, imageUrl: null, backImageUrl: null },
  { id: 'p-hood', name: 'Pullover Hoodie', section: 'Men', base: 'hoodie', price: 3200, color: '#ffffff', sleeves: false, active: true, imageUrl: null, backImageUrl: null },
];
let last = null;

function checkOrder(b) {
  if (!b || !Array.isArray(b.designs) || !b.designs.length) return 'designs missing';
  for (const s of ['front', 'back'])
    if (b.designs.filter((d) => d.side === s).length > 6) return 'too many pictures on the ' + s;
  for (const d of b.designs) if (!/^data:image\/(png|jpeg|webp);base64,/.test(d.imageUrl)) return 'bad picture';
  if (b.sleeve && !/^(none|short|full)$/.test(b.sleeve)) return 'bad sleeve';
  if (String(b.size).includes(':')) {
    const sum = b.size.split(',').reduce((n, p) => n + Number(p.split(':')[1]), 0);
    if (sum !== b.qty) return 'sizes do not add up';
  }
  return null;
}

http
  .createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*');
    r.setHeader('Access-Control-Allow-Headers', '*');
    r.setHeader('Access-Control-Allow-Methods', '*');
    if (q.method === 'OPTIONS') return r.end();
    r.setHeader('Content-Type', 'application/json');
    if (q.url === '/api/products') return r.end(JSON.stringify(products));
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
        r.end(JSON.stringify({ code: 'TW-000001', total: 4200 }));
      });
      return;
    }
    r.statusCode = 404;
    r.end('{"error":"not in the test server"}');
  })
  .listen(PORT, () => console.log('mock API on ' + PORT));
