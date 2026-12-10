import { expect, test } from '@playwright/test';

test('the footer names the sources and shows every licence on request', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await expect(page.locator('footer')).toContainText('Stichting HL7 Nederland');
  await expect(page.locator('footer')).toContainText('niet verbonden aan');

  await page.getByTestId('credits-open').click();
  const dialog = page.getByTestId('credits');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Nictiz');
  await expect(
    dialog.locator('a[href="https://creativecommons.org/licenses/by/4.0/"]'),
  ).toHaveCount(1);
  await dialog.getByText('Volledige licentieteksten').click();
  const notices = page.getByTestId('credits-notices');
  await expect(notices).toContainText('Copyright (c) 2017, Panates');
  await expect(notices).toContainText('### react ');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('licenses.txt is served as text, and Dutch profile pages are not indexed', async ({
  request,
}) => {
  const licenses = await request.get('/licenses.txt');
  expect(licenses.headers()['content-type']).toContain('text/plain');
  expect(await licenses.text()).toContain('## Software in this build');

  const zco = await (await request.get('/naslag/segment/ZCO')).text();
  expect(zco).toContain('<meta name="robots" content="noindex" />');
  expect(zco).toContain('href="/licenses.txt"');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).not.toContain('/segment/ZCO');
});
