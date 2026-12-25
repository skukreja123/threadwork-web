/*
  The page behind a shared design link, /s/<id> (see vercel.json). WhatsApp, Instagram, Facebook and X don't run
  the website's code when they show a link, so this answers with the design's own name and picture in the page's
  head, then sends people on to the design in the studio. If the design can't be read (not shared, or the API
  is slow to wake up), the link still works and shows the site's own preview.
*/
const SITE = (process.env.VITE_SITE_URL || 'https://threadwork-web.vercel.app').replace(/\/+$/, '');
const API = (process.env.VITE_API_URL || '').replace(/\/+$/, '');

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

async function design(id) {
  if (!API || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    const r = await fetch(API + '/api/designs/' + id, { signal: AbortSignal.timeout(4500) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const id = String(req.query.id || ''),
    d = await design(id),
    // the picture must be a full address on our own API; anything else falls back to the site's picture
    pic =
      d?.preview_url && /^\/uploads\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(d.preview_url)
        ? API + d.preview_url
        : SITE + '/og.jpg',
    // without the design (the API slow to wake up), a page that waits for it; without a valid id, the shop
    to = d
      ? `/design/${encodeURIComponent(d.product_id)}?design=${encodeURIComponent(d.id)}`
      : /^[0-9a-f-]{36}$/i.test(id)
        ? '/open/' + id
        : '/',
    title = d ? `Look what I made on Naqsh: ${d.name}` : 'Naqsh – Put your picture on a shirt',
    text = d
      ? `${d.name}, designed on the ${d.product_name}. Open it to see it, or make one like it.`
      : 'Design your own tee, polo or hoodie. Printed or embroidered, made for you.';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // shared links change rarely; keep them a while at Vercel's edge, but not a failed lookup
  res.setHeader(
    'Cache-Control',
    d ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store'
  );
  res.status(200).send(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(text)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Naqsh">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(text)}">
<meta property="og:url" content="${esc(SITE + '/s/' + id)}">
<meta property="og:image" content="${esc(pic)}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${esc(to)}">
<link rel="canonical" href="${esc(SITE + to)}">
</head><body>
<p>Opening the design… <a href="${esc(to)}">Open it here</a>.</p>
<script>location.replace(${JSON.stringify(to)})</script>
</body></html>`);
}
