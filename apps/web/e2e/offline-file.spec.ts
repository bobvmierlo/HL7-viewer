import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { exampleDicom } from '../../../packages/dicom/src/write';
import { EXAMPLE_FHIR_PATIENT } from '../../../packages/fhir/src/examples';

const FILE = new URL('../dist-offline/interop-viewer-offline.html', import.meta.url);

test('the offline file starts from disk and reads every format', async ({ page }) => {
  test.skip(!existsSync(fileURLToPath(FILE)) && !process.env['CI'], 'run build:offline first');
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(FILE.href);
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await page.getByRole('button', { name: /Voorbeeld laden|Load example/ }).click();
  await expect(page.getByTestId('summary-type')).toHaveText('ADT^A04');
  // First clear it: overwriting coloured text makes Chromium itself try an inline style.
  await page.getByRole('button', { name: /^(Wissen|Clear)$/ }).click();
  await page.getByTestId('hl7-input').fill(EXAMPLE_FHIR_PATIENT);
  await expect(page.getByTestId('summary-type')).toHaveText('Patient');
  await page.getByTestId('open-file').setInputFiles({
    name: 'scan.dcm',
    mimeType: 'application/dicom',
    buffer: Buffer.from(exampleDicom()),
  });
  await expect(page.getByTestId('item-patient')).toHaveText('Jan de Vries');
  expect(problems).toEqual([]);
});
