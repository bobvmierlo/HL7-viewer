import { expect, test } from '@playwright/test';

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a reference page is readable and links onward', async ({ page }) => {
    await page.goto('/naslag/segment/PID');
    await expect(page).toHaveTitle(/PID-segment: Patient Identification/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Patient Identification');
    await expect(page.locator('tr#PID-3')).toContainText('Patient Identifier List');
    await page.locator('tr#PID-8').getByRole('link', { name: '0001' }).click();
    await expect(page).toHaveURL(/\/naslag\/tabel\/0001$/);
    await expect(page.locator('main')).toContainText('Female');
  });

  test('the pages follow a dark system setting', async ({ page }) => {
    const root = page.locator('#root > div');
    await page.goto('/naslag/segment/PID');
    await expect(root).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(root).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  });

  test('the home pages carry the about text in their language', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
    await expect(page.getByRole('heading', { name: 'Over Interop Viewer' })).toBeVisible();
    await page.goto('/en/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { name: 'About Interop Viewer' })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://interopviewer.nl/en/',
    );
  });
});

test('robots.txt and sitemap.xml are served', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap: https://interopviewer.nl/sitemap.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain('/en/reference/segment/PID</loc>');
});

test('the app opens at a reference address and keeps the address bar in step', async ({ page }) => {
  await page.goto('/naslag/segment/PID');
  await expect(page.getByTestId('ref-title')).toHaveText('PID');
  await expect(page).toHaveTitle(/PID-segment/);

  // Links are real links, followed inside the app.
  const cx = page.getByTestId('ref-row-PID-3').getByTestId('ref-link-datatype-CX');
  await expect(cx).toHaveAttribute('href', '/naslag/datatype/CX');
  await cx.click();
  await expect(page).toHaveURL(/\/naslag\/datatype\/CX$/);
  await expect(page.getByTestId('ref-title')).toHaveText('CX');

  // Another version shows up in the address; back and forward work.
  await page.getByTestId('ref-version').selectOption('2.4');
  await expect(page).toHaveURL(/\/naslag\/datatype\/CX\?v=2\.4$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/naslag\/datatype\/CX$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/naslag\/segment\/PID$/);
  await expect(page.getByTestId('ref-title')).toHaveText('PID');

  // Switching language keeps the page.
  await page.getByTestId('language').selectOption('en');
  await expect(page).toHaveURL(/\/en\/reference\/segment\/PID$/);
  await expect(page).toHaveTitle(/HL7 PID segment/);

  // Leaving the reference goes back to the viewer address.
  await page.getByTestId('mode-inspect').click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.getByTestId('about')).toContainText('About Interop Viewer');
});

test('a definition only in newer versions opens in that version', async ({ page }) => {
  await page.goto('/en/reference/segment/PRT');
  await expect(page.getByTestId('ref-title')).toHaveText('PRT');
  await expect(page.getByTestId('ref-version')).not.toHaveValue('2.5.1');
  await expect(page).toHaveURL(/\/en\/reference\/segment\/PRT$/);
});

test('the reference tab gets an address, the about link opens the reference', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await page.getByTestId('mode-reference').click();
  await expect(page).toHaveURL(/\/naslag\/bericht$/);
  await page.goBack();
  await expect(page.getByTestId('about')).toBeVisible();
  await page.getByTestId('about').getByRole('link').click();
  await expect(page.getByTestId('reference')).toBeVisible();
});
