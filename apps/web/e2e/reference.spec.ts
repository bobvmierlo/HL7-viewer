import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
});

test('reference browses a message down to subcomponents and table values', async ({ page }) => {
  await page.getByTestId('mode-reference').click();
  await page.getByTestId('ref-version').selectOption('2.5.1');
  await page.getByTestId('ref-search').fill('ADT_A01');
  await page.getByTestId('ref-item-ADT_A01').click();
  await expect(page.getByTestId('ref-title')).toHaveText('ADT_A01');

  // Segment → field → component → subcomponent.
  await page.getByTestId('ref-seg-PID').getByRole('button', { name: /PID/ }).first().click();
  await page.getByTestId('ref-row-PID-3').getByRole('button').first().click();
  await page.getByTestId('ref-row-PID-3.4').getByRole('button').first().click();
  await expect(page.getByTestId('ref-row-PID-3.4.1')).toContainText('Namespace ID');

  // A coded field opens into its table values.
  await page.getByTestId('ref-row-PID-8').getByRole('button').first().click();
  await expect(page.getByTestId('ref-table')).toContainText('Female');

  // Cross-link to the table page and back.
  await page.getByTestId('ref-row-PID-8').getByTestId('ref-link-table-0001').click();
  await expect(page.getByTestId('ref-title')).toHaveText('0001');
  await expect(page.getByTestId('ref-values')).toContainText('Male');
  await page.getByTestId('ref-back').click();
  await expect(page.getByTestId('ref-title')).toHaveText('ADT_A01');
});

test('reference starts at the structure of the loaded message', async ({ page }) => {
  await page.getByTestId('examples').selectOption('oruR01');
  await page.getByTestId('mode-reference').click();
  await expect(page.getByTestId('ref-title')).toHaveText('ORU_R01');
});

test('reference shows the Dutch Z-segments from the active NL profile', async ({ page }) => {
  await page.getByTestId('mode-reference').click();
  await page.getByTestId('ref-version').selectOption('2.5.1');
  await page.getByTestId('ref-item-ADT_A01').click();
  const zco = page.getByTestId('ref-seg-ZCO').first();
  await expect(zco).toBeVisible();
  await expect(zco.getByTestId('ref-profile-badge')).toBeVisible();

  await page.getByTestId('ref-kind-segment').click();
  await page.getByTestId('ref-search').fill('ZCO');
  await page.getByTestId('ref-item-ZCO').click();
  await expect(page.getByTestId('ref-row-ZCO-1')).toBeVisible();

  // Without profiles, only the standard remains.
  await page.getByTestId('ref-profiles').getByRole('checkbox').uncheck();
  await expect(page.getByTestId('ref-unknown')).toBeVisible();
  await expect(page.getByTestId('ref-item-ZCO')).toHaveCount(0);
});
