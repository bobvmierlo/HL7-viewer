import { expect, test, type Request } from '@playwright/test';

const SITE = 'https://interopviewer.nl';

// The counter only runs on the public address: serve the local build there.
test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(`${SITE}/**`, async (route) => {
    const url = route.request().url();
    if (url.includes('/api/visit/')) return route.fulfill({ status: 204 });
    await route.fulfill({ response: await route.fetch({ url: url.replace(SITE, baseURL!) }) });
  });
});

test('a visit is counted once, without any data, and stays out of the badge', async ({ page }) => {
  const posts: Request[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') posts.push(r);
  });
  const badge = page.getByTestId('network-indicator');

  await page.goto(`${SITE}/`);
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await expect
    .poll(() => posts.map((r) => r.url()))
    .toEqual([`${SITE}/api/visit/month/new.computer.nl`]);
  expect(posts[0]!.postData()).toBeNull();
  expect((await posts[0]!.allHeaders())['cookie']).toBeUndefined();
  await expect(page.getByTestId('visit-notice')).toBeVisible();

  // Also when it happens after loading (a slow start), the badge does not count it.
  await page.evaluate(() => fetch('/api/visit/day', { method: 'POST' }));
  await page.evaluate(() => fetch('/something-else', { method: 'POST' }).catch(() => {}));
  await expect(badge).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('network-list')).not.toContainText('/api/visit');

  posts.length = 0;
  await page.reload();
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await page.waitForLoadState('networkidle');
  expect(posts).toEqual([]);
});

test('used functions are told on a next day, not while working with a message', async ({
  page,
}) => {
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') posts.push(new URL(r.url()).pathname);
  });
  await page.goto(`${SITE}/`);
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await expect.poll(() => posts.length).toBe(1);

  await page.getByTestId('hl7-input').fill('MSH|^~\\&|HIS|ZKH|LAB|ZKH|20261209||ADT^A04|1|P|2.5.1');
  await page.getByTestId('tool-ack').click();
  await page.getByTestId('mode-compare').click();
  await page.waitForTimeout(500);
  expect(posts).toHaveLength(1);
  await expect(page.getByTestId('network-indicator')).toHaveAttribute('data-count', '0');
  const stored = await page.evaluate(() => localStorage.getItem('hl7viewer.usage'));
  expect(JSON.parse(stored!).pending).toEqual(['hl7', 'ack', 'compare']);

  // Another day in the same month.
  const nextDay = () =>
    page.evaluate(() => {
      const month = new Date().toISOString().slice(0, 8);
      localStorage.setItem('hl7viewer.lastVisit', `${month}00`);
    });
  await nextDay();
  await page.reload();
  await expect.poll(() => posts.at(-1)).toBe('/api/visit/day/hl7.ack.compare');
  // Told once a month.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('hl7viewer.usage')))
    .toContain('"pending":[]');
  await nextDay();
  await page.reload();
  await expect.poll(() => posts.at(-1)).toBe('/api/visit/day');
});

test('other addresses (intranet, preview) are not counted', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await expect(page.getByTestId('visit-notice')).toHaveCount(0);
});

test('the old address sends visitors on to the same page', async ({ page, baseURL }) => {
  const OLD = 'https://hl7-viewer.imagingexperts.nl';
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') posts.push(r.url());
  });
  await page.route(`${OLD}/**`, async (route) => {
    const url = route.request().url().replace(OLD, baseURL!);
    await route.fulfill({ response: await route.fetch({ url }) });
  });
  await page.goto(`${OLD}/en/reference/segment/PID?v=2.4`);
  await expect(page).toHaveURL(`${SITE}/en/reference/segment/PID?v=2.4`);
  await expect(page.getByRole('heading', { level: 1, name: 'Interop Viewer' })).toBeVisible();
  // Counted once, at the current address.
  await expect.poll(() => posts).toEqual([`${SITE}/api/visit/month/new.computer.en`]);
  await page.waitForLoadState('networkidle');
});
