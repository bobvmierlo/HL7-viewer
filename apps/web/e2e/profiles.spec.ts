import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
});

test('the NL profile knows ZCO and shows the patient the Dutch way', async ({ page }) => {
  await page.getByTestId('examples').selectOption('adtA04Consent');
  await expect(page.getByTestId('diagnostics-ok')).toBeVisible();
  await expect(page.getByTestId('summary-name')).toHaveText('Jeanet van Testpatiënt-van het Hek');
  await expect(page.getByTestId('summary-bsn')).toContainText('999999990');
  await expect(page.getByTestId('summary-address')).toHaveText('Dorpsweg 16, 9737 AA Groningen');
  await expect(page.getByTestId('tree')).toContainText('Consent');

  // Without the profile ZCO is an unknown Z-segment and the patient summary disappears.
  await page.getByTestId('profiles').locator('summary').click();
  await page.getByTestId('profile-nl-base').uncheck();
  await expect(page.getByTestId('summary-patient')).toHaveCount(0);
  await expect(page.getByTestId('tree')).not.toContainText('Consent Type');
});

test('a profile rule reports an invalid BSN with its source', async ({ page }) => {
  await page
    .getByTestId('hl7-input')
    .fill(
      [
        'MSH|^~\\&|ZIS|ZKH|||20261103105951||ADT^A04^ADT_A01|1|P|2.4',
        'EVN|A04|20261103105949',
        'PID|1||7137542^^^^PI~999999991^^^NLMINBIZA^NNNLD||Test^P||19600101|F',
        'PV1||O',
      ].join('\r'),
    );
  const finding = page.getByTestId('diagnostics').locator('[data-code="NL-BSN-001"]');
  await expect(finding).toHaveCount(1);
  await expect(finding.getByTestId('diagnostic-source')).toHaveText('nl-base');
});

test('imports an own profile, stores it locally and removes it again', async ({ page }) => {
  await page.getByTestId('profiles').locator('summary').click();
  const own = {
    id: 'mijn-ziekenhuis',
    name: 'Mijn ziekenhuis',
    rules: [
      {
        id: 'SITE-001',
        severity: 'warning',
        field: 'PV1-3',
        check: 'present',
        message: { nl: 'PV1-3 is verplicht bij ons', en: 'PV1-3 is required here' },
      },
    ],
  };
  await page.getByTestId('profile-import').setInputFiles({
    name: 'mijn.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(own)),
  });
  await expect(page.getByTestId('profile-mijn-ziekenhuis')).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('hl7viewer.profiles.own'))).toContain(
    'SITE-001',
  );

  await page.getByTestId('examples').selectOption('adtA04Consent');
  await expect(
    page.getByTestId('diagnostics').locator('[data-code="SITE-001"][data-path="PV1-3"]'),
  ).toHaveCount(1);

  await page.getByTestId('profile-remove-mijn-ziekenhuis').click();
  await expect(page.getByTestId('profile-mijn-ziekenhuis')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('hl7viewer.profiles.own'))).toBeNull();
});

test('a file that is not a profile is refused', async ({ page }) => {
  await page.getByTestId('profiles').locator('summary').click();
  await page.getByTestId('profile-import').setInputFiles({
    name: 'x.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"name": "zonder id"}'),
  });
  await expect(page.getByTestId('profiles').getByRole('alert')).toBeVisible();
});

test('shows a page to recover on after a crash, and starts again without own profiles', async ({
  page,
}) => {
  await page.getByRole('button', { name: /Voorbeeld laden|Load example/ }).click();
  await expect(page.getByTestId('summary-type')).toHaveText('ADT^A04');
  await page.evaluate(() => {
    localStorage.setItem('hl7viewer.profiles.active', '["mijn-ziekenhuis"]');
    // Make the next render fail, whatever the cause would be.
    Array.prototype.some = () => {
      throw new Error('broken');
    };
  });
  await page.locator('[data-path="PID"]').first().click();
  await expect(page.getByTestId('crash')).toBeVisible();
  await page.getByTestId('crash-reset').click();
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  expect(await page.evaluate(() => localStorage.getItem('hl7viewer.profiles.active'))).toBeNull();
});
