/*
  The page behind a shared design link, /s/<id>. WhatsApp, Instagram, Facebook and X don't run the website's code
  when they show a link, so this answers with the design's own name and picture in the page's head, then sends
  people on to the design in the studio. If the design can't be read (not shared, or the API is slow to wake up),
  the link still works and shows the site's own preview.

  Shared by both hosts: Vercel runs it from api/share.js, Cloudflare Pages from functions/s/[id].js. The file name
  starts with _ so Vercel doesn't treat it as a function of its own.
*/
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

async function design(API, id) {
  if (!API || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    const r = await fetch(API + '/api/designs/' + id, { signal: AbortSignal.timeout(4500) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** The page for /s/<id>: { html, cache } where cache is the Cache-Control to send. */
export async function sharePage(id, siteUrl, apiUrl) {
  const SITE = (siteUrl || 'https://threadwork-web.vercel.app').replace(/\/+$/, ''),
    API = (apiUrl || '').replace(/\/+$/, '');
  id = String(id || '');
  const d = await design(API, id),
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
  return {
    // shared links change rarely; keep them a while at the host's edge, but not a failed lookup
    cache: d ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store',
    html: `<!doctype html>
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
</body></html>`,
  };
}
