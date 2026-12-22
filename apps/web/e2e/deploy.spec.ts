import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test('the app starts again after a visit in the middle of a deploy', async ({ page }) => {
  // The new page is already there, its script not yet: ask the server for a file it does not have.
  const script = /\/assets\/index-[^/]+\.js$/;
  await page.route(script, async (route) => {
    const url = new URL('/assets/index-missing.js', route.request().url()).href;
    await route.fulfill({ response: await route.fetch({ url }) });
  });
  const [response] = await Promise.all([page.waitForResponse(script), page.goto('/')]);
  expect(response.status()).toBe(404);
  expect(response.headers()['cache-control']).toBe('no-store');
  await expect(page.getByTestId('hl7-input')).toHaveCount(0);

  await page.unroute(script);
  await page.reload();
  await expect(page.getByTestId('hl7-input')).toBeVisible();
});
