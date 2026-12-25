# Naqsh web

The website for Naqsh, a custom apparel studio: customers choose a garment, add their own design, see it in 3D
and on a real product photo, and order it printed or embroidered. Built with React, Vite and three.js; it talks to
the Naqsh API (the `threadwork-backend` repository).

## Run it

1. `npm install`
2. `cp .env.example .env` and set `VITE_API_URL` to where the backend runs
3. `npm run dev`, then open http://localhost:5173

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the site locally, reloading as you edit |
| `npm run build` | Makes the finished site in `dist/` for your host |
| `npm run lint` | Checks the code for mistakes (ESLint) |
| `npm run format` | Formats the code the same way everywhere (Prettier) |
| `npm run test:e2e` | Builds the site and runs the browser tests (first time: `npx playwright install chromium`) |

Settings (`.env`): `VITE_API_URL` (the backend) and `VITE_GOOGLE_CLIENT_ID` (Sign in with Google; leave empty to
hide it). On Vercel or Netlify: build command `npm run build`, output folder `dist`, and the same settings.

## How the code is organised

```
src/
  main.jsx            starts the app: fonts, styles, the router, who is logged in
  App.jsx             the header, the page for each address (route), the footer

  pages/              one file or folder per page; a page's own parts live next to it
    home/             /            the home page, its product cards, the Top designs row
    studio/           /design/:id  the designer: add, place and finish pictures; delivery; saving designs
    designs/          /designs     ready designs (the gallery) and My designs
    admin/            /admin       the staff workbench: overview and one file per tab, production sheet
    AboutPage.jsx     /about
    AuthPage.jsx      /login, /signup
    HowItWorksPage.jsx /how-it-works

  components/         pieces used on more than one page
    layout/           Header, Footer, Logo
    garment/          Flat (the drawing), Shirt3D (three.js), Safe3D (3D only where the device can run it),
                      PhotoStage (designs on the real product photo, and the admin's photo fitter)

  api/client.js       every call to the backend, in one place (api.products(), api.order(), api.designs.…)
  auth/               who is logged in (AuthContext: useAuth()), the login form, Sign in with Google

  lib/                the shop's logic, with no screens
    garment/          shapes.js: outlines, sizes, sleeves, print spots; drawing.js: seams, collars, details
    design/           embroidery check, print files, mockup images, text art, photo cut-out, saved designs

  hooks/              reusable React hooks: undo and redo, loading data, a picture's size
  utils/              small helpers: drafts kept in the browser, smooth scrolling
  assets/             the Naqsh mark (نقش as a drawn outline)
  styles/             index.css loads one file per area, in order (base, buttons, header, studio, admin, …)

e2e/                  browser tests (Playwright) and a stand-in backend (mock-api.mjs)
public/               files served as they are: favicon, the cut-out model, How it works screenshots
```

### Conventions

- **Imports:** `@/` means `src/`, so `import { api } from '@/api/client'` reads the same from any folder. Files in
  the same folder use `./`.
- **Where new code goes:** a new page gets a file or folder in `pages/` and a line in `App.jsx`; something two pages
  share goes in `components/`; logic with no screen goes in `lib/`; styles go in the matching file in `styles/`
  (or a new file added to `styles/index.css`).
- **Names:** components and pages in `PascalCase.jsx` (pages end in `Page`), everything else in `camelCase.js`,
  hooks start with `use`. No two files in a folder may differ only in upper and lower case (Windows treats them
  as one file); a test checks this.
- **Comments** say why something is done, in plain words, at the top of each file and above anything not obvious.

## Tests

`npm run test:e2e` builds the site and runs the browser tests in `e2e/` against a stand-in backend
(`e2e/mock-api.mjs`), so no database is needed. On GitHub, every pull request runs the lint check and the
browser tests (`.github/workflows/tests.yml`).
