import { expect, test } from '@playwright/test';

const MEDVRI = [
  "UNB+UNOA:1+500000001+500000002+261210:1015+REF1'",
  "UNH+1+MEDVRI:1'",
  "GGA+A. Arts+Interne+Voorbeeldziekenhuis+Dorpsstraat:1::Ergensdorp:1234AB'",
  "DET+26:12:10+09:32'",
  "PID+1985:03:04+V+::Testpersoon:::E.+12345+BSN999933334'",
  "TXT:1+Uitslag volgt.'",
  "UNT+6+1'",
  "UNZ+1+REF1'",
].join('\n');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
});

test('EDIFACT example: detected, structured and without findings', async ({ page }) => {
  await page.getByTestId('examples').selectOption('medlab');
  await expect(page.getByTestId('format')).toHaveText('EDIFACT');
  await expect(page.getByTestId('summary-type')).toContainText('MEDLAB');
  await expect(page.getByTestId('diagnostics-ok')).toBeVisible();

  await page.getByTestId('tree').locator('[data-path="BEP[3]"]').click();
  await expect(page.getByTestId('detail-name')).toHaveText('Gegevens laboratoriumbepaling');
  await page.getByTestId('tree').locator('[data-path="BEP[3]-3"]').click();
  await expect(page.getByTestId('detail-raw')).toHaveText('88');
});

test('EDIFACT findings jump to the element; editing keeps the release character', async ({
  page,
}) => {
  await page.getByTestId('hl7-input').fill(MEDVRI.replace('UNT+6+1', 'UNT+9+1'));
  const list = page.getByTestId('diagnostics');
  await expect(list.locator('[data-code="EDI-ENV-001"]')).toHaveCount(1);
  await list.locator('[data-code="EDI-ENV-001"]').click();
  await expect(page.getByTestId('detail-path')).toContainText('UNT-1');

  await page.getByTestId('tree').locator('[data-path="TXT-1"]').click();
  await page.getByTestId('edit-value').fill("Uitslag: 5+3 's avonds");
  await page.getByTestId('edit-apply').click();
  await expect(page.getByTestId('hl7-input')).toContainText("TXT:1+Uitslag?: 5?+3 ?'s avonds'");
});

test('EDIFACT anonymise replaces the patient data', async ({ page }) => {
  await page.getByTestId('hl7-input').fill(MEDVRI);
  await expect(page.getByTestId('pii-banner')).toBeVisible();
  await page.getByTestId('tool-anonymise').click();
  await expect(page.getByTestId('anonymise-notice')).toBeVisible();
  const text = await page.getByTestId('hl7-input').textContent();
  expect(text).not.toContain('Testpersoon');
  expect(text).not.toContain('03:04');
  expect(text).toMatch(/PID\+1985:\d\d:\d\d\+V/);
  await expect(page.getByTestId('anonymise-notice')).toContainText('TXT');
});

test('EDIFACT examples are offered in Dutch only', async ({ page }) => {
  const examples = page.getByTestId('examples');
  await expect(examples.locator('option[value="medlab"]')).toHaveCount(1);
  await page.getByTestId('language').selectOption('en');
  await expect(examples.locator('option[value="medlab"]')).toHaveCount(0);
});
