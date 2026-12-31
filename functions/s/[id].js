// Cloudflare Pages: the page behind a shared design link, /s/<id>. The page itself is in api/_share-page.js.
// VITE_SITE_URL and VITE_API_URL come from the Pages project's environment variables.
import { sharePage } from '../../api/_share-page.js';

export async function onRequestGet({ params, env }) {
  const { html, cache } = await sharePage(params.id, env.VITE_SITE_URL, env.VITE_API_URL);
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache },
  });
}
