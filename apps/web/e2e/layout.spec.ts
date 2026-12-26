import { expect, test, type Page } from '@playwright/test';

const load = async (page: Page, id: string) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText('v2.9');
  await page.getByTestId('examples').selectOption(id);
};
const box = async (page: Page, testId: string) => (await page.getByTestId(testId).boundingBox())!;

test('findings and details stand next to the message and stay in view', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await page.goto('/');
  await expect(page.getByTestId('side-empty')).toBeVisible();
  for (const id of ['errors', 'medlab', 'fhirPatient']) {
    await page.getByTestId('examples').selectOption(id);
    await expect(page.getByTestId('side-empty')).toHaveCount(0);
    await expect(page.getByTestId('diagnostics-panel')).toBeVisible();
    const editor = await box(page, 'hl7-editor');
    const findings = await box(page, 'diagnostics-panel');
    expect(findings.x, id).toBeGreaterThan(editor.x + editor.width);
    expect(findings.width, id).toBeLessThan(editor.width);
  }
  await page.getByTestId('examples').selectOption('errors');
  await page.getByTestId('tree').scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  await expect(page.getByTestId('diagnostics-panel')).toBeInViewport();
});

test('a small screen has one column, findings before the tree', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await load(page, 'errors');
  const editor = await box(page, 'hl7-editor');
  const findings = await box(page, 'diagnostics-panel');
  const tree = await box(page, 'tree');
  expect(findings.y).toBeGreaterThan(editor.y + editor.height);
  expect(tree.y).toBeGreaterThan(findings.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(800);
  // Growing the window keeps the page working.
  await page.setViewportSize({ width: 1500, height: 900 });
  await expect
    .poll(async () => (await box(page, 'diagnostics-panel')).x)
    .toBeGreaterThan((await box(page, 'hl7-editor')).x + 500);
});

test('checks against a chosen HL7 version', async ({ page }) => {
  await load(page, 'ormO01');
  const select = page.getByTestId('version-select');
  await expect(select).toHaveValue('');
  await expect(page.getByTestId('diagnostics-ok')).toContainText('v2.4');
  await select.selectOption('2.8');
  await expect(page.getByTestId('version-chosen')).toContainText('2.4');
  await expect(page.getByTestId('diagnostics').locator('button').first()).toBeVisible();
  // The message itself is unchanged, and an other example starts with its own version.
  await expect(page.getByTestId('summary-version')).toHaveText('2.4');
  await page.getByTestId('examples').selectOption('oruR01');
  await expect(select).toHaveValue('');
});
