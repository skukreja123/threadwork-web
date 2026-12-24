# Threadwork web (React + Vite + three.js)

1. `npm install`
2. `cp .env.example .env` (set VITE_API_URL to your backend)
3. `npm run dev` -> http://localhost:5173
   # threadwork-web
4. `npm run build` makes the site in `dist/` for your server or host.

`node_modules/` and `dist/` are made on each computer and by the host, so they are not kept in git.
On Vercel or Netlify: build command `npm run build`, output folder `dist`, and set `VITE_API_URL`.

## Tests
`npm run test:e2e` builds the site and runs the browser tests in `e2e/` against a stand-in backend
(`e2e/mock-api.mjs`), so no database is needed. The first time, run `npx playwright install chromium`.
They also run on GitHub for every pull request (`.github/workflows/tests.yml`).

