import { expect, test, type Request } from '@playwright/test';

const SITE = 'https://hl7-viewer.imagingexperts.nl';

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
  await expect.poll(() => posts.map((r) => r.url())).toEqual([`${SITE}/api/visit/month`]);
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

test('other addresses (intranet, preview) are not counted', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await expect(page.getByTestId('visit-notice')).toHaveCount(0);
});
