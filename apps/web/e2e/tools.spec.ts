import { expect, test } from '@playwright/test';

const ADT = [
  'MSH|^~\\&|HIS|ZKH|LAB|ZKH|20261209101500||ADT^A04^ADT_A01|MSG0001|P|2.5.1',
  'EVN|A04|20261209101500',
  'PID|1||999999990^^^NLMINBIZA^NNNLD||Testpersoon^Uniek||19800101|F',
  'PV1|1|O',
].join('\r');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
});

test('findings panel lists problems and jumps to the field', async ({ page }) => {
  // PID-7 is not a valid date and PID-8 has an unknown sex code; EVN is missing.
  const broken = ADT.replace('19800101|F', '1980-01-01|Q').replace(/\rEVN[^\r]*/, '');
  await page.getByTestId('hl7-input').fill(broken);

  const list = page.getByTestId('diagnostics');
  await expect(list.locator('[data-code="HL7-STRUCT-001"]')).toHaveCount(1);
  await expect(list.locator('[data-code="HL7-TYPE-004"][data-path^="PID-7"]')).toHaveCount(1);
  await expect(page.getByTestId('count-error')).not.toHaveAttribute('data-count', '0');

  await list.locator('[data-code="HL7-TYPE-004"]').click();
  await expect(page.getByTestId('detail-path')).toHaveText(/^PID-7/);
  await expect(page.getByTestId('detail-diagnostics')).toBeVisible();
});

test('a valid example message shows no errors', async ({ page }) => {
  await page.getByTestId('examples').selectOption('oruR01');
  await expect(page.getByTestId('diagnostics-ok')).toBeVisible();
});

test('PII banner appears and anonymise replaces personal data', async ({ page }) => {
  await page.getByTestId('hl7-input').fill(ADT);
  await expect(page.getByTestId('pii-banner')).toBeVisible();

  await page.getByTestId('tool-anonymise').click();
  await expect(page.getByTestId('anonymise-notice')).toBeVisible();
  const text = await page.getByTestId('hl7-input').textContent();
  for (const value of ['999999990', 'Testpersoon', 'Uniek']) expect(text).not.toContain(value);
  // The birth year is kept.
  expect(text).toMatch(/\|1980\d{4}\|/);
});

test('ACK, JSON and XML output', async ({ page }) => {
  await page.getByTestId('hl7-input').fill(ADT);

  await page.getByTestId('tool-ack').click();
  const out = page.getByTestId('output-text');
  await expect(out).toContainText('MSH|^~\\&|LAB|ZKH|HIS|ZKH|');
  await expect(out).toContainText('MSA|AA|MSG0001');
  await page.getByTestId('ack-code').selectOption('AR');
  await expect(out).toContainText('MSA|AR|MSG0001');

  await page.getByTestId('tool-json').click();
  const json = JSON.parse((await out.textContent())!);
  expect(json.messageType).toBe('ADT^A04');

  await page.getByTestId('tool-xml').click();
  await expect(out).toContainText('<ADT_A01 xmlns="urn:hl7-org:v2xml">');
});

test('editing a field escapes the value and updates the message', async ({ page }) => {
  await page.getByTestId('hl7-input').fill(ADT);
  await page.locator('[data-path="PID-8"]').first().click();
  await page.getByTestId('edit-value').fill('M|X');
  await page.getByTestId('edit-apply').click();
  await expect(page.getByTestId('hl7-input')).toContainText('19800101|M\\F\\X');
});

test('compare shows the differences between two messages', async ({ page }) => {
  await page.getByTestId('mode-compare').click();
  await page.getByTestId('compare-a').fill(ADT);
  await page
    .getByTestId('compare-b')
    .fill(ADT.replace('MSG0001', 'MSG0002').replace('|F', '|M').replace('PV1|1|O', 'PV1|1|I'));
  // MSH-10 is ignored by default, so only PID-8 and PV1-2 differ.
  const rows = page.getByTestId('compare-rows').locator('tr[data-kind]');
  await expect(rows).toHaveCount(2);
});

test('theme switch toggles dark mode', async ({ page }) => {
  await page.getByTestId('theme').selectOption('dark');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByTestId('theme').selectOption('light');
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('automatic theme follows the system setting', async ({ page }) => {
  const html = page.locator('html');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).not.toHaveClass(/dark/);

  // An explicit choice wins over the system.
  await page.getByTestId('theme').selectOption('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await expect(html).toHaveClass(/light/);
  await expect(page.locator('#root > div')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('selecting low in the tree keeps the page where it is', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  // A long message, so the editor scrolls internally and the tree is far below it.
  const obx = Array.from(
    { length: 40 },
    (_, i) => `OBX|${i + 1}|ST|T${i + 1}^Test ${i + 1}||waarde ${i + 1}`,
  );
  await page
    .getByTestId('hl7-input')
    .fill(
      [
        'MSH|^~\\&|LAB|ZH|HIS|ZH|20261209||ORU^R01^ORU_R01|1|P|2.5.1',
        'PID|1||1^^^ZH^PI~999999990^^^NLMINBIZA^NNNLD||Jansen',
        'OBR|1',
        ...obx,
      ].join('\r'),
    );
  const node = page.locator('[data-path="OBX[38]"]');
  await node.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(200);
  await node.click();
  await expect(page.locator('.cm-hl7-selected')).toHaveCount(1);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  // The editor itself did scroll to the selected segment.
  expect(await page.locator('.cm-scroller').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});

test('an unchanged example follows the language, an edited one stays', async ({ page }) => {
  const input = page.getByTestId('hl7-input');
  await page.getByTestId('examples').selectOption('oruR01');
  await expect(input).toContainText('^Hemoglobine^');
  await page.getByTestId('language').selectOption('en');
  await expect(input).toContainText('^Haemoglobin^');
  await page.getByTestId('examples').selectOption('mdmT02');
  await expect(input).toContainText('Operative report');

  await page.getByTestId('language').selectOption('nl');
  await expect(input).toContainText('Operatieverslag');
  const text = (await input.textContent()) ?? '';
  await input.fill(text.replace('Geen complicaties.', 'Geen bijzonderheden.'));
  await page.getByTestId('language').selectOption('en');
  await expect(input).toContainText('Geen bijzonderheden.');
});
