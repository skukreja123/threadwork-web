// Vercel: the page behind a shared design link, /s/<id> (see vercel.json). The page itself is in _share-page.js.
import { sharePage } from './_share-page.js';

export default async function handler(req, res) {
  const { html, cache } = await sharePage(
    req.query.id,
    process.env.VITE_SITE_URL,
    process.env.VITE_API_URL
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.status(200).send(html);
}
