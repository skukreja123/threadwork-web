import { expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  The customer's journey through the shop, end to end: open a product, design it, come back after a refresh,
  choose sizes and place the order. The stand-in backend checks the order like the real one.
*/
const here = path.dirname(fileURLToPath(import.meta.url)),
  picture = path.join(here, 'fixtures', 'smile.png');
const signedIn = () => {
  localStorage.setItem('tw-token', 'test-token');
  localStorage.setItem(
    'tw-user',
    JSON.stringify({ id: 'u1', name: 'Test Customer', role: 'customer' })
  );
};
const panel = (page) => page.locator('aside.panel');

test('the 3D garment shows on a device that can run it', async ({ page }) => {
  // test machines draw 3D in software, which the studio skips for speed: force it on to check the 3D view itself
  await page.addInitScript(() => localStorage.setItem('tw-3d', 'force'));
  await page.goto('/design/p-tee');
  await expect(page.locator('.s3d canvas')).toBeVisible();
  await expect(page.getByText('3D isn’t available on this device')).toHaveCount(0);
});

test('the shop lists products and opens the studio', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.locator('button.pcard', { hasText: 'Classic T-shirt' }).click();
  await expect(page).toHaveURL(/\/design\/p-tee$/);
  await expect(page.getByRole('heading', { name: 'Classic T-shirt' })).toBeVisible();
});

test('design, refresh, choose sizes and place an order', async ({ page, request }) => {
  await page.addInitScript(signedIn);
  await page.goto('/design/p-tee');
  await expect(panel(page)).toBeVisible();

  // a picture, then text
  await page.locator('input[type=file]').first().setInputFiles(picture);
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.getByRole('button', { name: /^Text/ }).click();
  await page.locator('#tx').fill('TEAM 7');
  await page.locator('.textpanel .btn').click();
  await expect(page.locator('.layer')).toHaveCount(2);

  // undo takes the text away, redo brings it back
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.locator('.layer')).toHaveCount(2);

  // sleeveless: offered on t-shirts, and the order says so
  await page
    .getByRole('group', { name: 'Sleeves' })
    .getByRole('button', { name: 'Sleeveless' })
    .click();
  await expect(page.getByRole('button', { name: 'Sleeveless' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  // print or embroidery, per picture
  await page.locator('button.fin.emb').click();

  // a refresh keeps the work
  await page.waitForTimeout(900); // autosave settles half a second after the last change
  await page.reload();
  await expect(page.getByText('We brought back your design from last time.')).toBeVisible();
  await expect(page.locator('.layer')).toHaveCount(2);

  // sizes: two small, one medium
  await page.getByRole('button', { name: 'Continue to delivery' }).click();
  await expect(page).toHaveURL(/step=delivery/);
  await expect(page.getByRole('heading', { name: 'Delivery', level: 1 })).toBeVisible();
  // the delivery page checks the details before sending
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText('Enter a phone number, so the courier can reach you.')).toBeVisible();
  // the browser's Back returns to the design, and Continue comes back
  await page.goBack();
  await expect(page.locator('.layer')).toHaveCount(2);
  await page.getByRole('button', { name: 'Continue to delivery' }).click();
  await page.getByLabel('Full name').fill('Test Customer');
  await page.getByLabel('Mobile number').fill('12345');
  await page.getByLabel('Delivery address').click();
  await expect(page.getByText('Enter a mobile number like 0300 1234567.')).toBeVisible();
  await page.getByLabel('Mobile number').fill('03001234567');
  await page.getByLabel('Delivery address').fill('1 Test Street, Karachi');
  await page.getByRole('button', { name: 'One more S' }).click();
  await page.getByRole('button', { name: 'One more S' }).click();
  await expect(page.locator('.pieces')).toContainText('3 pieces');

  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('heading', { name: 'Your order is in' })).toBeVisible();

  const order = await (await request.get('http://localhost:4010/__last-order')).json();
  expect(order.size).toBe('S:2, M:1');
  expect(order.qty).toBe(3);
  expect(order.sleeve).toBe('none');
  expect(order.designs).toHaveLength(2);
  expect(order.designs.map((d) => d.method).sort()).toEqual(['embroidery', 'print']);
});

test("women's tops offer sleeveless, short and full sleeves; polos do not go sleeveless", async ({
  page,
}) => {
  await page.goto('/design/p-top');
  const g = page.getByRole('group', { name: 'Sleeves' });
  await expect(g.getByRole('button')).toHaveText([
    'Sleeveless',
    'Short sleeves',
    'Full sleeves +Rs. 300',
  ]);
  await page.goto('/design/p-polo');
  await expect(page.getByRole('group', { name: 'Sleeves' }).getByRole('button')).toHaveText([
    'Short sleeves',
    'Full sleeves +Rs. 300',
  ]);
});

test('a small picture made large gets a blurry-print warning', async ({ page }) => {
  await page.goto('/design/p-tee');
  // a 600 px picture at the largest size is well under print quality
  await page.locator('input[type=file]').first().setInputFiles(picture);
  await page.locator('#sz').fill('200');
  await expect(page.locator('.quality.blurry')).toBeVisible();
  await page.locator('.quality .textbtn').click();
  await expect(page.locator('.quality.good')).toBeVisible();
});

test('without 3D, the studio still works with a flat preview', async ({ page }) => {
  // act like a device that can't run WebGL
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl/.test(kind) ? null : get.call(this, kind, ...rest);
    };
  });
  await page.goto('/design/p-tee');
  await expect(page.getByText('3D isn’t available on this device')).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles(picture);
  await expect(page.locator('.layer')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Continue to delivery' })).toBeEnabled();
});

test('the admin overview shows the figures, the chart and the orders behind them', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('tw-token', 'test-token');
    localStorage.setItem(
      'tw-user',
      JSON.stringify({ id: 'u1', name: 'Test Admin', role: 'admin' })
    );
  });
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Money earned, last 30 days/ })).toBeVisible();
  // the chart can be read as a table too
  await page.getByRole('button', { name: 'Show as a table' }).click();
  await expect(page.locator('.apanel.wide tbody tr')).toHaveCount(30);
  await page.getByRole('button', { name: '90 days' }).click();
  await expect(page.getByRole('button', { name: 'Show the chart' })).toBeVisible();
  // the pipeline opens the matching orders
  await page.locator('.pipelist button', { hasText: 'Delivered' }).click();
  await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Delivered/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const n = await page.locator('article.order').count();
  expect(n).toBeGreaterThan(0);
  await page.getByPlaceholder('Search by order, name, phone or product').fill('SK-001000');
  await page.getByRole('button', { name: /^All/ }).click();
  await expect(page.locator('article.order')).toHaveCount(1);
});

test('the production sheet gives embroidery artwork as well as print files', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tw-token', 'test-token');
    localStorage.setItem(
      'tw-user',
      JSON.stringify({ id: 'u1', name: 'Test Admin', role: 'admin' })
    );
  });
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Orders' }).click();
  const emb = page.locator('article.order', { hasText: 'embroidery' }).first();
  await emb.getByRole('button', { name: 'Production sheet' }).click();
  const button = page.getByRole('button', { name: 'Download front embroidery artwork' });
  await expect(button).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(file.suggestedFilename()).toMatch(/front-embroidery-artwork-150dpi\.png$/);
  // and each picture on its own
  await expect(
    page.locator('.sheet').getByRole('button', { name: 'Download', exact: true }).first()
  ).toBeVisible();
});

test('a picture taken from a photo: the subject is cut out in the browser, and the brush touches it up', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page
    .locator('label.source', { hasText: 'From a photo' })
    .locator('input')
    .setInputFiles(path.join(here, 'fixtures', 'scene.jpg'));
  await page.getByRole('button', { name: /Main subject/ }).click();
  await expect(page.getByRole('button', { name: /Main subject/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.locator('.pick-result canvas')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.pick-msg')).toHaveCount(0, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Erase' }).click();
  const bb = await page.locator('.pick-result canvas').boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.mouse.down();
  await page.mouse.move(bb.x + bb.width / 2 + 20, bb.y + bb.height / 2 + 10, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Undo touch-ups' })).toBeVisible();
  await page.getByRole('button', { name: 'Use this design' }).click();
  await expect(page.locator('.layer')).toHaveCount(1);
});

test('polos offer small pictures on the collar tips; t-shirts have no collar spot', async ({
  page,
}) => {
  await page.goto('/design/p-polo');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(path.join(here, 'fixtures', 'smile.png'));
  await page.getByRole('button', { name: 'Left collar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Left collar', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.getByText(/about 5 cm on the longest side/)).toBeVisible();
  await page.goto('/design/p-tee');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(path.join(here, 'fixtures', 'smile.png'));
  await expect(page.getByRole('button', { name: 'Center chest', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Left collar', exact: true })).toHaveCount(0);
});

test('the ribbed crop tank is sleeveless only, with its spots on the short body', async ({
  page,
}) => {
  await page.goto('/design/p-crop');
  await expect(page.getByRole('group', { name: 'Sleeves' })).toHaveCount(0);
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(path.join(here, 'fixtures', 'smile.png'));
  await expect(page.getByRole('button', { name: 'Center chest', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Left sleeve', exact: true })).toHaveCount(0);
});

test("sign in with Google: Google's button, the server checks the credential, the customer is logged in", async ({
  page,
}) => {
  // stands in for Google's script: a button that hands back a credential, as Google's does
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.google = { accounts: { id: {
        initialize(o) { window.__gcb = o.callback; window.__gid = o.client_id; },
        renderButton(el) { const b = document.createElement('button'); b.type = 'button';
          b.textContent = 'Continue with Google (test)'; b.onclick = () => window.__gcb({ credential: 'google-test-credential' });
          el.appendChild(b); },
      } } };`,
    })
  );
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continue with Google (test)' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => window.__gid)).toBe('test-client.apps.googleusercontent.com');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tw-user')).name)).toBe(
    'Google Customer'
  );
});

const logIn = (page, role = 'customer') =>
  page.addInitScript((role) => {
    // only on the first page: a test may switch the account later
    if (localStorage.getItem('tw-user')) return;
    localStorage.setItem('tw-token', 'test-token');
    localStorage.setItem('tw-user', JSON.stringify({ id: 'u1', name: 'Test Customer', role }));
  }, role);

test('ready designs: filter the gallery, open one in the studio, and the order says which design it came from', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/designs');
  await expect(page.locator('.dcard')).toHaveCount(2);
  await expect(page.locator('.dcard').first()).toContainText('Ordered 12 times');
  await page.getByRole('button', { name: 'Team', exact: true }).click();
  await expect(page.locator('.dcard')).toHaveCount(1);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page
    .locator('.dcard', { hasText: 'Eid smile' })
    .getByRole('link', { name: 'Use this design' })
    .click();
  await expect(page).toHaveURL(/\/design\/p-tee$/);
  await expect(page.locator('.layer')).toHaveCount(1);
  await page.getByRole('button', { name: 'Continue to delivery' }).click();
  await page.getByLabel('Mobile number').fill('03001234567');
  await page.getByLabel('Delivery address').fill('1 Test Street, Karachi');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText('Your order is in')).toBeVisible();
  const order = await (await page.request.get('http://localhost:4010/__last-order')).json();
  expect(order.designId).toBe('d-eid');
});

test('save a design to My designs and send it for approval; the admin approves it', async ({
  page,
}) => {
  const name = 'My smile ' + Date.now(); // the test server keeps designs between runs
  await logIn(page);
  await page.goto('/design/p-tee');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(path.join(here, 'fixtures', 'smile.png'));
  await page.getByRole('button', { name: 'Save design' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Save design' }).click();
  await expect(page.getByRole('heading', { name: 'Saved' })).toBeVisible();
  await page.getByLabel('Category').selectOption('Cute');
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.getByText('Waiting for approval')).toBeVisible();
  await page.getByRole('button', { name: 'Back to designing' }).click();
  // saving again updates the same design
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();

  await page.goto('/designs?tab=mine');
  await expect(page.locator('.dcard', { hasText: name })).toContainText('Waiting for approval');
  await expect(page.getByRole('heading', { name: 'Past orders' })).toBeVisible();
  await expect(page.locator('.olist li')).toHaveCount(2);

  // an admin approves it, and it shows in the gallery
  await page.evaluate(() =>
    localStorage.setItem('tw-user', JSON.stringify({ id: 'u1', name: 'Test Admin', role: 'admin' }))
  );
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Designs' }).click();
  await page
    .locator('.dcard', { hasText: name })
    .getByRole('button', { name: 'Approve', exact: true })
    .click();
  await expect(page.locator('.dcard', { hasText: name })).toHaveCount(0);
  await page.goto('/designs');
  await expect(page.locator('.dcard', { hasText: name })).toBeVisible();
});

test('a past order opens as an editable copy', async ({ page }) => {
  await logIn(page);
  await page.goto('/designs?tab=mine');
  await page.locator('.olist li').first().getByRole('button', { name: 'Edit a copy' }).click();
  await expect(page).toHaveURL(/\/design\/[\w-]+$/);
  await expect(page.locator('.layer')).toHaveCount(1);
});

test('no two source files differ only in upper and lower case (Windows treats them as one file)', async () => {
  const fs = await import('node:fs');
  const walk = (dir) => {
    const seen = {};
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(dir, f.name));
      const k = f.name.replace(/\.[^.]+$/, '').toLowerCase();
      expect(seen[k], `${dir}: ${f.name} and ${seen[k]} clash on Windows`).toBeUndefined();
      seen[k] = f.name;
    }
  };
  walk(path.join(here, '..', 'src'));
});

test('embroidery check: flat art passes, thin lines get a warning that a bigger size fixes', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(path.join(here, 'fixtures', 'smile.png'));
  await page
    .locator('.finish')
    .getByRole('button', { name: /^Embroidery/ })
    .click();
  await expect(page.getByText('Good for embroidery at this size.')).toBeVisible();

  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(path.join(here, 'fixtures', 'thin-lines.png'));
  await page
    .locator('.finish')
    .getByRole('button', { name: /^Embroidery/ })
    .click();
  await expect(page.getByText(/thinner than 1 mm/)).toBeVisible();
  await page.getByRole('button', { name: /^Make it \d+ cm$/ }).click();
  await expect(page.getByText('Good for embroidery at this size.')).toBeVisible();
  // print needs no such check
  await page
    .locator('.finish')
    .getByRole('button', { name: /^Print/ })
    .click();
  await expect(page.getByText(/thinner than 1 mm/)).toHaveCount(0);
});

test('how it works: seven steps, each with its pictures, and a way to start', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'See every step, with pictures' }).click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  await expect(page.locator('.how-step')).toHaveCount(7);
  for (const img of await page.locator('.how-shot img').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
  }
  await page.getByRole('link', { name: 'Browse ready designs' }).click();
  await expect(page).toHaveURL(/\/designs$/);
});

test('the home page shows top designs, most ordered first, and one opens in the studio', async ({
  page,
}) => {
  await page.goto('/');
  const row = page.locator('#top-designs .tcard');
  await expect(row.first()).toContainText('ordered 12 times');
  await expect(row.first().locator('.trank')).toHaveText('1');
  await row.first().getByText('Use this design').click();
  await expect(page).toHaveURL(/\/design\/p-tee$/);
  await expect(page.locator('.layer')).toHaveCount(1);
});

test('top designs on a phone: the tape-measure bar scrolls the row', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const tape = page.locator('.tops-tape');
  await tape.scrollIntoViewIfNeeded();
  const box = await tape.boundingBox();
  await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
  await expect.poll(() => page.locator('.tops-row').evaluate((r) => r.scrollLeft > 0)).toBe(true);
});

test('on a phone the menu folds behind a Menu button and opens with every link', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  await expect(page.getByRole('link', { name: 'Designs', exact: true })).toBeHidden();
  await menu.click();
  await expect(page.getByRole('button', { name: 'Close' })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  for (const name of ['How it works', 'Designs', 'About', 'Log in'])
    await expect(page.locator('#site-menu').getByRole('link', { name, exact: true })).toBeVisible();
  await page.locator('#site-menu').getByRole('link', { name: 'Designs', exact: true }).click();
  await expect(page).toHaveURL(/\/designs$/);
  await expect(page.locator('#site-menu')).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#site-menu')).toBeHidden();
});

test('the admin removes a top design from the homepage, then deletes it for good in Admin → Designs', async ({
  page,
}) => {
  await logIn(page, 'admin');
  await page.goto('/');
  const row = page.locator('#top-designs-row');
  const first = row.locator('.tcard').first(),
    name = await first.locator('h3').innerText();
  await first.getByRole('button', { name: 'Remove from website' }).click();
  await first.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('is off the website');
  await expect(row.getByRole('heading', { name, exact: true })).toHaveCount(0);
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Designs' }).click();
  await page.getByRole('button', { name: 'Removed or not approved' }).click();
  const card = page.locator('.dcard', { has: page.getByRole('heading', { name, exact: true }) });
  await card.getByRole('button', { name: 'Delete', exact: true }).click();
  await card.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(card).toHaveCount(0);
});

test('draw with AI: describe it, pick a style, the hoop stitches while it draws, then the picture is added', async ({
  page,
  request,
}) => {
  await logIn(page);
  await page.goto('/design/p-tee');
  await page.getByRole('button', { name: /Draw with AI/ }).click();
  const box = page.getByLabel('Describe the picture');
  await page.getByRole('button', { name: 'A cup of chai with steam rising' }).click();
  await expect(box).toHaveValue('A cup of chai with steam rising');
  await page.getByText('Truck art', { exact: true }).click();
  await box.press('Enter');
  await expect(page.locator('.ai-drawing')).toBeVisible();
  await expect(page.locator('.ai-step-now')).toHaveText('Reading your idea…');
  await expect(page.getByText('Added to the front')).toBeVisible({ timeout: 15000 });
  const sent = await (await request.get('http://localhost:4010/__last-prompt')).json();
  expect(sent).toBe(
    'A cup of chai with steam rising, in Pakistani truck-art style with bright colours and floral borders'
  );
  await page.getByRole('button', { name: 'Change the description' }).click();
  await expect(box).toHaveValue('A cup of chai with steam rising');
});

test('popular picks: topics, print or embroidery; a pick goes on as embroidery and follows the fabric colour', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  const picks = page.locator('.picks');
  await expect(picks.getByRole('tab', { name: 'Smileys' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(picks.getByRole('tab')).toHaveText([
    'Smileys',
    'Cute',
    'Flowers',
    'Sporty',
    'Outdoors',
  ]);
  await expect(picks.locator('.pick')).toHaveCount(4);
  await picks.getByRole('tab', { name: 'Flowers' }).click();
  await picks.getByRole('button', { name: 'Print', exact: true }).click();
  await expect(picks.locator('.pick')).toHaveCount(1);
  await picks.getByRole('tab', { name: 'Sporty' }).click();
  await picks.getByRole('button', { name: 'All', exact: true }).click();
  await picks.getByRole('button', { name: /Add Cricket/ }).click();
  await expect(page.locator('.fin.emb')).toHaveAttribute('aria-pressed', 'true');
  // black fabric: the tiles switch to the white-outline pictures
  await page.getByRole('button', { name: 'Black' }).first().click();
  await expect(picks.locator('.pick img').first()).toHaveAttribute('src', /him-cricket-dark\.svg$/);
});

test('admin popular picks: add one with its background removed, reorder, hide, and delete', async ({
  page,
}) => {
  await logIn(page, 'admin');
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Popular picks' }).click();
  await expect(page.getByRole('heading', { name: /^Smileys/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add a pick' }).click();
  await page.getByLabel('Name').fill('Big smile');
  await page.getByLabel('Topic').selectOption('Cute');
  await page.getByText('Print', { exact: true }).click();
  await page
    .locator('.pk-field')
    .first()
    .locator('input[type=file]')
    .setInputFiles('e2e/fixtures/smile.png');
  await expect(page.getByAltText('Picture on black fabric')).toBeVisible();
  await page.getByRole('button', { name: 'Add pick' }).click();
  const cute = page.locator('.pk-topic', { has: page.getByRole('heading', { name: /^Cute/ }) });
  await expect(cute.getByText('Big smile')).toBeVisible();
  await cute.getByRole('button', { name: 'Move Big smile up' }).click();
  await expect(cute.locator('.pk-info b').first()).toHaveText('Big smile');
  const row = cute.locator('li', { hasText: 'Big smile' });
  await row.getByRole('button', { name: 'Hide' }).click();
  await expect(row).toHaveClass(/off/);
  await row.getByRole('button', { name: 'Delete', exact: true }).click();
  await row.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(cute.getByText('Big smile')).toHaveCount(0);
});

test('a sleeping server: grey cards hold the space, a notice after 5 s, nothing moves, and the next visit is instant', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let wake;
  const awake = new Promise((ok) => (wake = ok));
  await page.route('**/api/products', async (r) => {
    await awake;
    await r.continue();
  });
  await page.goto('/');
  await expect(page.locator('.pskel')).toHaveCount(8);
  const grey = await page
    .locator('.pskel')
    .first()
    .evaluate((e) => e.getBoundingClientRect().height);
  await expect(page.getByRole('status')).toHaveText(/Getting the shop ready/, { timeout: 8000 });
  wake();
  await expect(page.locator('button.pcard').first()).toBeVisible();
  await expect(page.locator('.pskel')).toHaveCount(0);
  // a grey card is the size of a product card, so the page doesn't jump when the products come in
  const card = await page
    .locator('button.pcard')
    .first()
    .evaluate((e) => e.getBoundingClientRect().height);
  expect(Math.abs(card - grey)).toBeLessThan(8);
  // the next visit shows the shop at once, even while the server is slow again
  await page.unroute('**/api/products');
  await page.route('**/api/products', () => new Promise(() => {}));
  await page.reload();
  await expect(page.locator('button.pcard').first()).toBeVisible({ timeout: 2000 });
});

test('from a photo, one shape: tap one leaf of a pattern and keep just it; or draw around the flower', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page
    .locator('label.source', { hasText: 'From a photo' })
    .locator('input[type=file]')
    .setInputFiles('e2e/fixtures/leaves.png');
  const pk = page.locator('.picker');
  await pk.getByRole('button', { name: /One shape/ }).click();
  await expect(pk.getByText('Tap the shape you want on the photo.')).toBeVisible();
  const st = await pk.locator('.pick-stage').boundingBox();
  const at = (x, y) => [st.x + (st.width * x) / 600, st.y + (st.height * y) / 600];
  // on the vein first: only the line is picked, and the studio says so
  await page.mouse.click(...at(150, 200));
  await expect(pk.getByText('Only a thin line was picked.', { exact: false })).toBeVisible();
  await page.mouse.click(...at(168, 191)); // the top-left leaf, beside its vein
  await expect(pk.getByText('Only a thin line was picked.', { exact: false })).toHaveCount(0);
  const colours = () =>
    pk.locator('.pick-result canvas').evaluate((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let green = 0,
        pink = 0,
        vein = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        if (d[i + 1] > 150 && d[i] < 100) green++;
        if (d[i] > 200 && d[i + 2] > 120 && d[i + 1] < 120) pink++;
        if (d[i + 1] < 120 && d[i + 1] > 90 && d[i] < 60) vein++;
      }
      return { green, pink, vein, w: c.width, h: c.height };
    });
  await expect.poll(async () => (await colours()).green).toBeGreaterThan(1000);
  const one = await colours();
  expect(one.pink).toBe(0); // only the leaf
  expect(one.vein).toBeGreaterThan(20); // its vein, a different colour inside it, is kept
  expect(one.h).toBeLessThan(one.w * 3); // zoomed in on the leaf, not the whole photo
  await expect(pk.getByLabel('How much')).toBeVisible();
  // draw around the pink flower and keep the whole area inside the line
  await pk.getByRole('button', { name: /Whole area/ }).click();
  await pk.getByRole('button', { name: 'Draw around it' }).click();
  const [cx, cy] = at(440, 440);
  await page.mouse.move(cx + 80, cy);
  await page.mouse.down();
  for (let a = 0; a <= 370; a += 10)
    await page.mouse.move(
      cx + 80 * Math.cos((a * Math.PI) / 180),
      cy + 80 * Math.sin((a * Math.PI) / 180)
    );
  await page.mouse.up();
  await expect.poll(async () => (await colours()).green).toBeLessThan(50); // nothing outside the line
  expect((await colours()).pink).toBeGreaterThan(1000);
  await pk.getByRole('button', { name: 'Use this design' }).click();
  await expect(pk).toHaveCount(0);
});

test('homepage Snap it, Tap it, Wear it: a photo chosen there opens in the studio in One shape, with a first-time tip', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Take a design from any photo/ }).click();
  const snap = page.locator('#snap');
  await expect(
    snap.getByRole('heading', { name: /Snap it\. Tap it\. Wear it\./ })
  ).toBeInViewport();
  await snap.locator('input[type=file]').setInputFiles('e2e/fixtures/leaves.png');
  await expect(page).toHaveURL(/\/design\//);
  const pk = page.locator('.picker');
  await expect(pk.getByRole('button', { name: /One shape/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(pk.getByRole('note')).toContainText('tap the part you want');
  await pk.getByRole('button', { name: 'Got it' }).click();
  await expect(pk.getByRole('note')).toHaveCount(0);
  await pk.getByRole('button', { name: 'Cancel' }).click();
  // the studio's card says it's new, and the tip doesn't come back
  await expect(
    page.locator('label.source', { hasText: 'One shape' }).getByText('New')
  ).toBeVisible();
  await page
    .locator('label.source', { hasText: 'From a photo' })
    .locator('input[type=file]')
    .setInputFiles('e2e/fixtures/leaves.png');
  await expect(page.locator('.picker')).toBeVisible();
  await expect(page.locator('.picker').getByRole('note')).toHaveCount(0);
});

test('link previews: the site has its picture and title for WhatsApp and Instagram; a saved design gets a link to send', async ({
  page,
  request,
}) => {
  // the page itself carries the preview tags, with full addresses
  const html = await (await request.get('/')).text();
  expect(html).toMatch(/<meta property="og:image" content="https:\/\/[^"]+\/og\.jpg"/);
  expect(html).toContain('<meta property="og:title" content="Naqsh – Put your picture on a shirt"');
  expect((await request.get('/og.jpg')).headers()['content-type']).toContain('image/jpeg');

  await logIn(page);
  await page.goto('/design/p-tee');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(path.join(here, 'fixtures', 'smile.png'));
  await page.getByRole('button', { name: 'Save design' }).click();
  await page.getByLabel('Name').fill('Link ' + Date.now());
  await page.getByRole('dialog').getByRole('button', { name: 'Save design' }).click();
  await expect(page.getByRole('heading', { name: 'Send it to friends' })).toBeVisible();
  await page.getByRole('button', { name: 'Share a link' }).click();
  const link = await page.getByLabel('Link to your design').inputValue();
  expect(link).toMatch(/\/s\/[\w-]+$/);
  await expect(page.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute(
    'href',
    new RegExp(
      '^https://wa\\.me/\\?text=.*' +
        encodeURIComponent(link).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    )
  );
  // a link whose preview page couldn't read the design in time opens it here, once the server answers
  const id = link.split('/s/')[1];
  await page.goto('/open/' + id);
  await expect(page).toHaveURL(new RegExp('/design/p-tee\\?design=' + id));
});

test('nothing is wider than a phone: no sideways scrolling at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const path of [
    '/',
    '/design/p-tee',
    '/design/p-polo',
    '/designs',
    '/how-it-works',
    '/about',
  ]) {
    await page.goto(path);
    await page.waitForTimeout(500);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide, path).toBeLessThanOrEqual(360);
  }
});

const MOCK = 'http://localhost:4010';
const asCustomer = (page) =>
  page.addInitScript(() => {
    if (localStorage.getItem('tw-user')) return;
    localStorage.setItem('tw-token', 'test-token');
    localStorage.setItem(
      'tw-user',
      JSON.stringify({
        id: 'u1',
        name: 'Test Customer',
        email: 'test@example.com',
        role: 'customer',
      })
    );
  });

test('Naqsh Pro: the free AI allowance shows, running out opens Pro, and the request reaches the shop', async ({
  page,
  request,
}) => {
  await request.post(MOCK + '/__plan', { data: { ai: 8, plan: 'free' } });
  await asCustomer(page);
  await page.goto('/design/p-tee');
  await page.getByRole('button', { name: /Draw with AI/ }).click();
  await expect(page.getByText('2 of 10 free AI pictures left this month')).toBeVisible();

  // all 10 used: drawing again offers Pro instead of a dead end
  await request.post(MOCK + '/__plan', { data: { ai: 10 } });
  await page.reload();
  await page.getByRole('button', { name: /Draw with AI/ }).click();
  await expect(page.getByText('0 of 10 free AI pictures left this month')).toBeVisible();
  await page.getByLabel('Describe the picture').fill('A tiger');
  await page.getByRole('button', { name: 'Draw it' }).click();
  const dialog = page.getByRole('dialog', { name: /used your 10 free AI pictures/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('table', { name: 'Free and Pro compared' })).toContainText(
    '100 a month'
  );
  await dialog.getByText('3 months').click();
  await dialog.getByLabel('Paid with').selectOption('Easypaisa');
  await dialog.getByRole('button', { name: 'Ask for Pro' }).click();
  await expect(dialog.getByText('Thanks, we’ve got it.')).toBeVisible();
  const m = await (await request.get(MOCK + '/__last-message')).json();
  expect(m.email).toBe('test@example.com');
  expect(m.body).toContain('Months: 3 (Rs. 1,797)');
  expect(m.body).toContain('Paid with: Easypaisa');
  await request.post(MOCK + '/__plan', { data: { ai: 0 } });
});

test('Naqsh Pro: the free plan’s last design slot used, saving opens Pro', async ({
  page,
  request,
}) => {
  await asCustomer(page);
  const used = (await (await request.get(MOCK + '/api/me/plan')).json()).designs.used;
  await request.post(MOCK + '/__plan', { data: { designs: used } });
  await page.goto('/design/p-tee');
  await page.locator('input[type=file]').first().setInputFiles(picture);
  await page.getByRole('button', { name: 'Save design' }).click();
  await expect(page.getByText(`${used} of ${used} designs saved`)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Save design' }).click();
  await expect(
    page.getByRole('dialog', { name: /designs, the most on the free plan/ })
  ).toBeVisible();
  await request.post(MOCK + '/__plan', { data: { designs: null } });
});

test('Naqsh Pro: the admin gives a customer Pro with the payment reference, and it shows with its history', async ({
  page,
}) => {
  await logIn(page, 'admin');
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Customers and staff' }).click();
  await page.getByLabel('Find a customer by name or email').fill('ayesha');
  const row = page.locator('tr', { hasText: 'ayesha@example.com' });
  await expect(row).toContainText('Free');
  await expect(row).toContainText('3 AI · 2 designs');
  await row.getByRole('button', { name: 'Give Pro' }).click();
  await row.getByLabel('Months of Pro for ayesha@example.com').selectOption('3');
  await row.getByLabel('Note, such as the transaction ID').fill('JazzCash 0123456789');
  await row.getByRole('button', { name: 'Give Pro' }).click();
  await expect(row).toContainText('Pro until 26 April 2027');
  await row.getByRole('button', { name: 'History' }).click();
  await expect(row.locator('.pro-hist')).toContainText(
    '3 months, until 26 April 2027 · JazzCash 0123456789'
  );
  // taking Pro away (a refund or a mistake) asks first
  page.once('dialog', (d) => d.accept());
  await row.getByRole('button', { name: 'Take Pro away' }).click();
  await expect(row).toContainText('Free');
  // staff have no limits, so there is nothing to switch for them
  await page.getByLabel('Find a customer by name or email').fill('');
  await expect(page.locator('tr', { hasText: 'admin@example.com' })).toContainText(
    'Staff: no limits'
  );
});

test('Naqsh Pro: a Pro customer sees Pro on the homepage and can save print files', async ({
  page,
  request,
}) => {
  await request.post(MOCK + '/__plan', { data: { plan: 'pro' } });
  await asCustomer(page);
  await page.goto('/#plans');
  await expect(page.getByRole('button', { name: 'You have Pro' })).toBeVisible();
  await page.goto('/design/p-tee');
  await page.locator('input[type=file]').first().setInputFiles(picture);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Print files' }).click();
  expect((await download).suggestedFilename()).toMatch(/front-print\.png$/);
  await request.post(MOCK + '/__plan', { data: { plan: 'free' } });
});

test('the Naqsh Pro page: the price on the swing tag, Free or Pro, and Get Pro opens the payment form', async ({
  page,
}) => {
  await asCustomer(page);
  await page.goto('/pro');
  await expect(page.getByRole('heading', { name: 'Naqsh Pro', level: 1 })).toBeVisible();
  await expect(page.locator('.pro-tag')).toContainText('Rs. 599');
  await expect(page.locator('.ptag-free')).toContainText('10 AI pictures a month');
  await expect(page.locator('.ptag-pro')).toContainText('100 saved designs');
  await page.getByRole('button', { name: 'Get Pro for Rs. 599 a month' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Naqsh Pro' })).toBeVisible();
});

test('the admin changes the Pro price and payment number; the Pro page and the payment form show them', async ({
  page,
}) => {
  await logIn(page, 'admin');
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Naqsh Pro' }).click();
  await page.getByLabel('Pro, per month').fill('799');
  await expect(page.getByText('3 months: Rs. 2,397')).toBeVisible();
  await page.getByLabel('JazzCash number').fill('0300 1234567');
  await page.getByLabel('Account holder’s name').fill('Sahil K');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByText('Saved. The Pro page and the upgrade screen show it now.')
  ).toBeVisible();
  await page.goto('/pro');
  await expect(page.locator('.pro-tag')).toContainText('Rs. 799');
  await expect(page.locator('.pro-steps')).toContainText('JazzCash 0300 1234567 (Sahil K)');
  await page.locator('.ptag-pro').getByRole('button', { name: 'Get Pro' }).click();
  const d = page.getByRole('dialog', { name: 'Naqsh Pro' });
  await expect(d).toContainText('Send Rs. 799 to JazzCash 0300 1234567 (Sahil K).');
  await expect(d.getByLabel('Transaction ID')).toBeVisible();
  // put it back for the other tests
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Naqsh Pro' }).click();
  await page.getByLabel('Pro, per month').fill('599');
  await page.getByLabel('JazzCash number').fill('');
  await page.getByLabel('Account holder’s name').fill('');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.', { exact: false })).toBeVisible();
});

test('a sleeveless product photo starts the studio sleeveless, so the photo and 3D agree', async ({
  page,
}) => {
  // the women's top with its sleeveless photo, as the shop has it
  await page.route('**/api/products', async (route) => {
    const list = await (await route.fetch()).json();
    const top = list.find((p) => p.id === 'p-top');
    top.imageUrl = '/uploads/top.jpg#fit=0.4711,0.3115,0.7396,0.3822&sl=none';
    await route.fulfill({ json: list });
  });
  await page.route('**/uploads/top.jpg', (route) =>
    route.fulfill({ path: path.join(here, 'fixtures', 'scene.jpg') })
  );
  await page.goto('/design/p-top');
  const g = page.getByRole('group', { name: 'Sleeves' });
  await expect(g.getByRole('button', { name: 'Sleeveless' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.locator('.sleeve-note')).toHaveCount(0);
  // choosing other sleeves says the photo shows the sleeveless one
  await g.getByRole('button', { name: 'Short sleeves' }).click();
  await expect(page.locator('.sleeve-note')).toContainText(
    'The photo shows the sleeveless version. The 3D view shows your choice: short sleeves.'
  );
});

test('free images: the first 4 are clean, then they carry the Naqsh mark; signed out always has the mark', async ({
  page,
  request,
}) => {
  await request.post(MOCK + '/__plan', { data: { plan: 'free', clean: 2 } });
  await asCustomer(page);
  await page.goto('/design/p-tee');
  await page.locator('input[type=file]').first().setInputFiles(picture);
  const save = () => page.getByRole('button', { name: 'Save image' }).click();
  let dl = page.waitForEvent('download');
  await save();
  await dl;
  await expect(page.locator('.save-note')).toContainText(
    'Saved without the mark. 1 clean image left on the free plan.'
  );
  dl = page.waitForEvent('download');
  await save();
  await dl;
  await expect(page.locator('.save-note')).toContainText('That was your last clean image');
  dl = page.waitForEvent('download');
  await save();
  await dl;
  await expect(page.locator('.save-note')).toContainText('Saved with the Naqsh mark.');
  await page.locator('.save-note').getByRole('button', { name: 'Get Pro' }).click();
  await expect(page.getByRole('dialog', { name: 'Naqsh Pro' })).toContainText(
    'First 4 clean, then a Naqsh mark'
  );
  await request.post(MOCK + '/__plan', { data: { clean: 0 } });
});

test('signed out, saved images carry the mark and say how to get clean ones', async ({ page }) => {
  await page.goto('/design/p-tee');
  await page.locator('input[type=file]').first().setInputFiles(picture);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save image' }).click();
  await dl;
  await expect(page.locator('.save-note')).toContainText(
    'Sign in to save your first images without the Naqsh mark.'
  );
});

test('right-clicking the preview points to Save image instead of the browser menu', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page.locator('input[type=file]').first().setInputFiles(picture);
  await page.locator('.views').click({ button: 'right' });
  await expect(page.locator('.save-note')).toHaveText(
    'To keep your design, use Save image at the top.'
  );
});

test('admin notifications: the bell counts what is new, a Pro payment opens Messages, and opening marks them read', async ({
  page,
  request,
}) => {
  await request.post(MOCK + '/api/messages', {
    data: {
      name: 'Zara',
      email: 'zara@example.com',
      body: 'Naqsh Pro payment\nMonths: 3 (Rs. 1,797)\nPaid with: JazzCash\nTransaction ID: 98765\nAccount: zara@example.com',
    },
  });
  await logIn(page, 'admin');
  await page.goto('/admin');
  const bell = page.getByRole('button', { name: /^Notifications, \d+ unread$/ });
  await expect(bell).toBeVisible();
  await expect(page).toHaveTitle(/^\(\d+\) Workshop/);
  await expect(page.locator('.arail nav button', { hasText: 'Messages' }).locator('b')).toHaveText(
    /^\d+$/
  );
  await bell.click();
  const panel = page.getByRole('dialog', { name: 'Notifications' });
  await expect(panel).toContainText('New order SK-');
  await expect(panel).toContainText('New sign-up');
  const pro = panel.locator('li', { hasText: 'zara@example.com' });
  await expect(pro).toContainText('Pro payment to check');
  await expect(pro).toContainText('zara@example.com · 3 (Rs. 1,797) · 98765');
  await pro.getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'Messages' })).toBeVisible();
  // opened once, so nothing is unread any more
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
  await expect(page).toHaveTitle('Workshop · Naqsh');
});

test("admin AI usage: a bar shows today's AI pictures against the free daily limit, and the bell warns at 80%", async ({
  page,
  request,
}) => {
  await request.post(MOCK + '/__ai-usage', { data: { today: 104 } });
  try {
    await logIn(page, 'admin');
    await page.goto('/admin');
    const panel = page.getByRole('region', { name: 'AI pictures today' });
    await expect(panel.locator('.aiuse-count')).toHaveText('104 of 129');
    await expect(panel.getByRole('meter', { name: 'AI pictures used today' })).toHaveAttribute(
      'aria-valuenow',
      '104'
    );
    await expect(panel.locator('.aiuse-status')).toHaveText(
      '81% used. Almost used up: about 25 pictures left today.'
    );
    await expect(panel).toContainText('Pakistan time');
    await expect(panel.locator('.aiuse-days li')).toHaveCount(7);
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toContainText(
      "80% of today's free AI pictures used"
    );
  } finally {
    await request.post(MOCK + '/__ai-usage', { data: { today: 0 } });
  }
});

test('the studio offers trending colours: beige, sky blue, navy, olive and maroon', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  const names = ['White', 'Black', 'Beige', 'Sky blue', 'Navy blue', 'Olive green', 'Maroon'];
  for (const n of names)
    await expect(page.getByRole('button', { name: n, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Navy blue', exact: true }).click();
  await expect(page.locator('.swname')).toHaveText('Navy blue');
});

test('text in Urdu calligraphy: the Urdu lettering writes a name right to left and puts it on the shirt', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page.getByRole('button', { name: /^Text/ }).click();
  await page.getByRole('button', { name: 'Urdu calligraphy' }).click();
  await expect(page.getByText('Type in Urdu letters for calligraphy.')).toBeVisible();
  await page.getByLabel('Your text').fill('علی');
  await page.getByRole('button', { name: 'Add text' }).click();
  await expect(
    page.getByRole('group', { name: 'Pictures on the front' }).getByRole('button')
  ).toHaveCount(1);
  await expect(page.getByLabel('Edit the selected text')).toHaveValue('علی');
});

test('translator: type a name in English, get it in Urdu and Chinese, pick one and put it on the shirt', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page.getByRole('button', { name: /^Text/ }).click();
  await page.getByLabel('Your text').fill('Ali');
  await page.getByRole('button', { name: 'Translate into another language' }).click();
  // signed out, the translator asks to sign in first
  await expect(page.getByRole('button', { name: 'Sign in to translate' })).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem('tw-token', 'test-token');
    localStorage.setItem(
      'tw-user',
      JSON.stringify({ id: 'u1', name: 'Test', email: 't@example.com', role: 'CUSTOMER' })
    );
  });
  await page.reload();
  await page.getByRole('button', { name: /^Text/ }).click();
  await page.getByLabel('Your text').fill('Ali');
  await page.getByRole('button', { name: 'Translate into another language' }).click();
  await page.getByLabel('Into').selectOption('ur');
  await page.getByRole('radio', { name: /A name/ }).click();
  await page.getByRole('button', { name: 'Translate into Urdu' }).click();
  const results = page.getByRole('status').filter({ hasText: 'Pick one' });
  await expect(results.getByRole('button')).toHaveCount(2);
  await expect(results).toContainText('Reads as: Ali');
  await expect(results).toContainText('49 translations left today');
  expect(await (await page.request.get('http://localhost:4010/__last-translate')).json()).toEqual({
    text: 'Ali',
    to: 'ur',
    mode: 'name',
  });
  // choosing one writes it in the box, in Urdu calligraphy
  await results.getByRole('button', { name: /علی Reads as: Ali$/ }).click();
  await expect(page.getByLabel('Your text')).toHaveValue('علی');
  await expect(page.getByRole('button', { name: 'Urdu calligraphy' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.getByRole('button', { name: 'Add text' }).click();
  await expect(
    page.getByRole('group', { name: 'Pictures on the front' }).getByRole('button')
  ).toHaveCount(1);
  // another language brings its own lettering, shown among the chips only while chosen
  await page.getByLabel('Into').selectOption('zh');
  await page.getByRole('button', { name: 'Translate into Chinese' }).click();
  await page.getByRole('button', { name: /阿里/ }).click();
  await expect(page.getByLabel('Edit the selected text')).toHaveValue('阿里');
  await expect(page.getByRole('button', { name: 'Chinese lettering' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('payments: the footer opens a page that says payments open soon, with the way back to designing', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Footer navigation' })
    .getByRole('link', { name: 'Payments' })
    .click();
  await expect(page).toHaveURL(/\/payment$/);
  await expect(page.getByRole('heading', { name: 'Payments open soon' })).toBeVisible();
  await page.getByRole('link', { name: 'Start designing' }).first().click();
  await expect(page).toHaveURL(/\/#collection$/);
});

test('the Front and Back switch stays clickable above the preview on a short desktop screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto('/design/p-tee');
  const side = page.getByRole('group', { name: 'Side of the garment' });
  await side.getByRole('button', { name: 'Back' }).click({ timeout: 5000 });
  await expect(side.getByRole('button', { name: 'Back' })).toHaveAttribute('aria-pressed', 'true');
  await side.getByRole('button', { name: 'Front' }).click({ timeout: 5000 });
});

test('admin: the crop tank outline has shoulder dots that widen the shoulders, and a reset', async ({
  page,
}) => {
  await page.route('**/uploads/**', (route) =>
    route.fulfill({
      path: path.join(here, 'fixtures', 'scene.jpg'),
      headers: { 'access-control-allow-origin': '*', 'content-type': 'image/jpeg' },
    })
  );
  await page.addInitScript(() => {
    localStorage.setItem('tw-token', 'test-token');
    localStorage.setItem(
      'tw-user',
      JSON.stringify({ id: 'u1', name: 'Test Admin', role: 'admin' })
    );
  });
  await page.goto('/admin');
  await page.locator('.arail nav button', { hasText: 'Products' }).click();
  await page.selectOption('#pb', 'crop');
  await page.locator('#pi').setInputFiles(path.join(here, 'fixtures', 'scene.jpg'));
  const cv = page.locator('.fitter canvas').first();
  await expect(cv).toBeVisible();
  await expect(page.getByText('Drag the white dot on either shoulder')).toBeVisible();
  // find the left shoulder dot: the white ring on the Shoulders line, left of centre
  const spot = await cv.evaluate((c) => {
    const g = c.getContext('2d'),
      d = g.getImageData(0, 0, c.width, c.height).data;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width / 2; x++) {
        const i = (y * c.width + x) * 4;
        if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) {
          const j = ((y + 7) * c.width + x) * 4; // the navy ring just below a white centre
          if (d[j] < 60 && d[j + 1] < 60 && d[j + 2] > 60) return { x, y: y + 3, w: c.width };
        }
      }
    return null;
  });
  expect(spot).not.toBeNull();
  const box = await cv.boundingBox(),
    k = box.width / spot.w,
    sx = box.x + spot.x * k,
    sy = box.y + spot.y * k;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - 30, sy, { steps: 6 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Reset the shoulders' }).click();
  await expect(page.getByRole('button', { name: 'Reset the shoulders' })).toHaveCount(0);
});

test('the studio always opens with the real product photo as the big view', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tw-3d', 'force'));
  await page.route('**/api/products', async (route) => {
    const list = await (await route.fetch()).json();
    list.find((p) => p.id === 'p-tee').imageUrl = '/uploads/tee.jpg';
    await route.fulfill({ json: list });
  });
  await page.route('**/uploads/tee.jpg', (route) =>
    route.fulfill({ path: path.join(here, 'fixtures', 'scene.jpg') })
  );
  await page.goto('/design/p-tee');
  await expect(page.locator('.views')).toHaveClass(/main-photo/);
  await page.getByRole('button', { name: 'Show 3D larger' }).click();
  await expect(page.locator('.views')).toHaveClass(/main-3d/);
  await page.reload();
  await expect(page.locator('.views')).toHaveClass(/main-photo/);
});

test('while a piece loads, the studio shows the stitching animation, then says the server is waking', async ({
  page,
}) => {
  await page.route('**/api/products**', async (route) => {
    await new Promise((r) => setTimeout(r, 7500));
    await route.continue();
  });
  await page.goto('/design/p-tee');
  const loader = page.getByRole('status').filter({ hasText: 'Laying out the fabric…' });
  await expect(loader).toBeVisible();
  await expect(loader.locator('svg')).toBeVisible();
  await expect(page.getByText('Waking up the workshop.')).toBeVisible({ timeout: 7000 });
  await expect(page.getByRole('group', { name: 'Side of the garment' })).toBeVisible({
    timeout: 10000,
  });
});

test('a link at the bottom of a page opens the next page at its top', async ({ page }) => {
  await page.goto('/');
  const about = page
    .getByRole('navigation', { name: 'Footer navigation' })
    .getByRole('link', { name: 'About' });
  await about.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await about.click();
  await expect(page).toHaveURL(/\/about$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('new text goes under the main picture, like a caption, instead of on top of it', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page.getByRole('tab', { name: 'Smileys' }).click();
  await page.getByRole('button', { name: /Add Line smile/ }).click();
  await expect(page.getByRole('button', { name: 'Select picture 1, Center chest' })).toBeVisible();
  await page.getByRole('button', { name: /^Text/ }).click();
  await page.getByLabel('Your text').fill('Eid Mubarak');
  await page.getByRole('button', { name: 'Add text' }).click();
  await expect(
    page.getByRole('button', { name: 'Select picture 2, Under the picture' })
  ).toBeVisible();
  // on an empty side, text still starts in the middle
  await page
    .getByRole('group', { name: 'Side of the garment' })
    .getByRole('button', { name: 'Back', exact: true })
    .click();
  await page.getByLabel('Your text').fill('KHAN');
  await page.getByRole('button', { name: 'Add text' }).click();
  await expect(page.getByRole('button', { name: 'Select picture 1, Upper back' })).toBeVisible();
});

test('the AI panel says which side the picture went on, even after turning the garment', async ({
  page,
}) => {
  await logIn(page);
  await page.goto('/design/p-tee');
  await page.getByRole('button', { name: /Draw with AI/ }).click();
  await page.getByLabel('Describe the picture').fill('A tiger');
  await page.getByRole('button', { name: 'Draw it' }).click();
  await expect(page.getByText('Added to the front')).toBeVisible({ timeout: 15000 });
  await page
    .getByRole('group', { name: 'Side of the garment' })
    .getByRole('button', { name: 'Back', exact: true })
    .click();
  await expect(page.getByText('Added to the back')).toHaveCount(0);
});

test('One shape has its own button and opens the photo tool ready to tap one motif', async ({
  page,
}) => {
  await page.goto('/design/p-tee');
  await page
    .locator('label.source.wide', { hasText: 'One shape' })
    .locator('input')
    .setInputFiles(path.join(here, 'fixtures', 'scene.jpg'));
  await expect(page.locator('.picker').getByRole('button', { name: /One shape/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

// every request the page makes to the shop's API, by path (without the query)
const apiCalls = (page) => {
  const seen = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/')) seen.push(u.pathname);
  });
  return (p) => seen.filter((x) => x === p).length;
};

test('moving around the shop asks for the products once, and the gallery and picks once', async ({
  page,
}) => {
  const count = apiCalls(page);
  await page.goto('/');
  await page.locator('[href^="/design/"]').first().click();
  await expect(page.getByRole('group', { name: 'Side of the garment' })).toBeVisible();
  await page
    .getByRole('link', { name: /Collection/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Designs', exact: true }).first().click();
  await page.getByRole('link', { name: 'About', exact: true }).first().click();
  await page.getByRole('link', { name: 'Naqsh home' }).first().click();
  await page.locator('[href^="/design/"]').nth(1).click();
  await expect(page.getByRole('group', { name: 'Side of the garment' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(count('/api/products')).toBe(1);
  expect(count('/api/designs/gallery')).toBe(1);
  expect(count('/api/picks')).toBe(1);
  expect(count('/api/plans')).toBe(1);
});

test('the admin portal asks for each list once, even going back to a tab', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tw-token', 'test-token');
    localStorage.setItem(
      'tw-user',
      JSON.stringify({ id: 'u1', name: 'Test Admin', role: 'admin' })
    );
  });
  const count = apiCalls(page);
  await page.goto('/admin');
  for (const t of [
    'Orders',
    'Products',
    'Designs',
    'Customers and staff',
    'Naqsh Pro',
    'Messages',
    'Overview',
    'Products',
  ]) {
    await page.locator('.arail nav button', { hasText: t }).first().click();
    await page.waitForTimeout(200);
  }
  await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
  for (const p of ['orders', 'users', 'messages', 'designs', 'ai-usage', 'products'])
    expect(count('/api/admin/' + p), p).toBe(1);
  expect(count('/api/plans')).toBe(1);
});
