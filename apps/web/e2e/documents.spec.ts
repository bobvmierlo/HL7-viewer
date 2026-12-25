import { expect, test, type Page, type Request } from '@playwright/test';
import { exampleDicom } from '../../../packages/dicom/src/write';
import { EXAMPLE_FHIR_BUNDLE, EXAMPLE_FHIR_PATIENT } from '../../../packages/fhir/src/examples';
import { EXAMPLE_CDA } from '../../../packages/hl7v3/src/examples';

const BSN = '111222333';

async function open(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await page.waitForLoadState('networkidle');
  const after: Request[] = [];
  page.on('request', (r) => after.push(r));
  return {
    /** Nothing was sent since the app was ready, and nothing went wrong. */
    async done() {
      await page.waitForTimeout(500);
      // The browser itself reads the site icon again when the address changes.
      const urls = after.map((r) => r.url()).filter((u) => !u.endsWith('/icon.svg'));
      expect(urls).toEqual([]);
      expect(problems).toEqual([]);
      await expect(page.getByTestId('network-indicator')).toHaveAttribute('data-count', '0');
    },
  };
}

const dicomFile = (name = 'scan.dcm') => ({
  name,
  mimeType: 'application/dicom',
  buffer: Buffer.from(exampleDicom()),
});

test('FHIR: view, follow a reference and edit, without any request', async ({ page }) => {
  const app = await open(page);
  await page.getByTestId('hl7-input').fill(EXAMPLE_FHIR_BUNDLE);
  await expect(page.getByTestId('format')).toHaveText('FHIR R4 (JSON)');
  await expect(page.getByTestId('summary-type')).toHaveText('Bundle');
  await page.getByTestId('entries').getByRole('button').first().click();
  await expect(page.getByTestId('detail-path')).toHaveText(/^Bundle\.entry\[\d+\]\.resource/);
  await page.getByTestId('search').fill('reference');
  await page.getByTestId('search-results').getByRole('button').first().click();
  await page.getByTestId('goto-reference').click();
  await expect(page.getByTestId('detail-path')).toHaveText(/\.resource$/);
  await page.getByTestId('search').fill('status');
  await page.getByTestId('search-results').getByRole('button').first().click();
  await page.getByTestId('edit-value').fill('onzin');
  await page.getByTestId('edit-apply').click();
  await expect(page.getByTestId('detail-diagnostics')).toContainText('onzin');
  await app.done();
});

test('FHIR: checks the Dutch profile a message names, and says what was checked', async ({
  page,
}) => {
  const app = await open(page);
  const input = page.getByTestId('hl7-input');
  const clear = () => page.getByRole('button', { name: 'Wissen' }).click();
  await input.fill(EXAMPLE_FHIR_PATIENT);
  await expect(page.getByTestId('diagnostics-ok')).toBeVisible();
  await expect(page.getByTestId('checks-profiles')).toContainText('nl-core-Patient');
  await clear();
  await input.fill(EXAMPLE_FHIR_PATIENT.replace('iso21090-EN-qualifier', 'anders'));
  await expect(page.getByTestId('diagnostic-source').first()).toHaveText('nl-core-NameInformation');
  await clear();
  await input.fill(EXAMPLE_FHIR_PATIENT.replace('nl-core-Patient', 'eigen-Patient'));
  await expect(page.getByTestId('checks-profiles')).toContainText('eigen-Patient');
  await expect(page.getByTestId('count-info')).toHaveAttribute('data-count', '1');
  await app.done();
});

test('CDA: readable text, and anonymising', async ({ page }) => {
  const app = await open(page);
  await page.getByTestId('hl7-input').fill(EXAMPLE_CDA.replace('999999990', BSN));
  await expect(page.getByTestId('summary-type')).toHaveText('Specialistenbrief cardiologie');
  await expect(page.getByTestId('item-bsn')).toHaveText(BSN);
  await expect(page.getByTestId('readable')).toContainText('kortademig');
  await expect(page.getByTestId('readable').locator('table')).toContainText('142 mmHg');
  await page.getByTestId('pii-banner').getByRole('button').first().click();
  await expect(page.getByTestId('item-bsn')).not.toHaveText(BSN);
  await expect(page.getByTestId('item-author')).toContainText('Cardioloog');
  await app.done();
});

test('DICOM: open a file, search a tag and close it, without any request', async ({ page }) => {
  const app = await open(page);
  await page.getByTestId('open-file').setInputFiles(dicomFile());
  await expect(page.getByTestId('file-bar')).toContainText('scan.dcm');
  await expect(page.getByTestId('format')).toHaveText('DICOM');
  await expect(page.getByTestId('item-patient')).toHaveText('Jan de Vries');
  await expect(page.getByTestId('pii-banner')).toBeVisible();
  await expect(page.getByTestId('pii-banner').getByRole('button')).toHaveCount(1);
  await page.getByTestId('search').fill('0010,0010');
  await page.getByTestId('search-results').getByRole('button').first().click();
  await expect(page.getByTestId('detail-name')).toContainText("Patient's Name");
  await page.getByTestId('file-bar').getByRole('button').click();
  await expect(page.getByTestId('hl7-input')).toBeVisible();
  await expect(page.getByTestId('detail')).toHaveCount(0);
  await app.done();
});

test('files can be dropped on the page, and others are refused', async ({ page }) => {
  const app = await open(page);
  const drop = async (name: string, bytes: number[]) => {
    const data = await page.evaluateHandle(
      ([n, b]) => {
        const d = new DataTransfer();
        d.items.add(new File([new Uint8Array(b as number[])], n as string));
        return d;
      },
      [name, bytes] as const,
    );
    await page.getByTestId('hl7-editor').dispatchEvent('drop', { dataTransfer: data });
  };
  await drop('foto.zip', [80, 75, 3, 4, 0, 0]);
  await expect(page.getByTestId('file-error')).toContainText('foto.zip');
  const text = 'MSH|^~\\&|A|B|C|D|20261209||ADT^A04|1|P|2.5.1\r\nPID|1||42||Test^Zoë';
  await drop('bericht.hl7', [...new TextEncoder().encode(text)]);
  await expect(page.getByTestId('summary-type')).toHaveText('ADT^A04');
  await expect(page.getByTestId('file-error')).toHaveCount(0);
  await drop('scan.dcm', [...exampleDicom()]);
  await expect(page.getByTestId('file-bar')).toContainText('scan.dcm');
  await app.done();
});

test('broken input gives a finding at the right place', async ({ page }) => {
  const app = await open(page);
  await page.getByTestId('hl7-input').fill('{"resourceType": "Patient", "active": tru }');
  await expect(page.getByTestId('diagnostics')).toBeVisible();
  await expect(page.getByTestId('summary-type')).toHaveText('Patient');
  await app.done();
});

test('all document examples load without findings', async ({ page }) => {
  const app = await open(page);
  for (const id of ['fhirPatient', 'fhirBundle', 'fhirXml', 'cda', 'v3', 'dicom']) {
    await page.getByTestId('examples').selectOption(id);
    await expect(page.getByTestId('summary')).toBeVisible();
    await expect(page.getByTestId('diagnostics-ok')).toBeVisible();
    await expect(page.getByTestId('pii-banner')).toHaveCount(0);
  }
  await app.done();
});

test('reference: from an element to its definition, and on through FHIR', async ({ page }) => {
  const app = await open(page);
  await page.getByTestId('mode-reference').click();
  await page.getByTestId('ref-standard-fhir').click();
  await expect(page).toHaveURL(/\/naslag\/fhir$/);
  await page.getByTestId('ref-search').fill('patient');
  await page.getByTestId('ref-item-Patient').click();
  await expect(page).toHaveURL(/\/naslag\/fhir\/resource\/Patient$/);
  await page.getByTestId('ref-row-Patient.contact').getByRole('button').first().click();
  await expect(page.getByTestId('ref-row-Patient.contact.name')).toContainText('HumanName');
  await page
    .getByTestId('ref-row-Patient.gender')
    .getByTestId('ref-link-code-administrative-gender')
    .click();
  await expect(page.getByTestId('ref-table')).toContainText('female');
  await page.getByTestId('ref-back').click();
  await expect(page.getByTestId('ref-title')).toHaveText('Patient');
  await page.goBack();
  await expect(page.getByTestId('ref-title')).toHaveText('administrative-gender');
  await app.done();
});

test('reference: from a DICOM tag to its definition', async ({ page }) => {
  const app = await open(page);
  await page.getByTestId('open-file').setInputFiles(dicomFile());
  await page.getByTestId('search').fill('0010,0010');
  await page.getByTestId('search-results').getByRole('button').first().click();
  await page.getByTestId('open-reference').click();
  await expect(page.getByTestId('doc-reference')).toBeVisible();
  await expect(page).toHaveURL(/\/naslag\/dicom\/tag\/00100010$/);
  await page.getByTestId('ref-search').fill('(0008,0060)');
  await page.getByTestId('ref-item-00080060').click();
  await expect(page.getByTestId('ref-title')).toHaveText('(0008,0060)');
  await page.getByTestId('ref-standard-hl7v2').click();
  await expect(page.getByTestId('reference')).toBeVisible();
  await app.done();
});

test('reference: a tag address opens directly', async ({ page }) => {
  await page.goto('/naslag/dicom/tag/00100010');
  await expect(page.getByTestId('ref-title')).toHaveText('(0010,0010)');
  await expect(page).toHaveTitle(/DICOM \(0010,0010\)/);
  await page.goto('/en/reference/fhir/datatype/HumanName');
  await expect(page.getByTestId('ref-title')).toHaveText('HumanName');
});
