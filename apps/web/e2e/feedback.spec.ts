import { expect, test, type Page, type Request } from '@playwright/test';

const SITE = 'https://hl7-viewer.imagingexperts.nl';

// The form only exists on the public address: serve the local build there.
test.use({ serviceWorkers: 'block' });
let status = 204;
let sent: Request[] = [];
test.beforeEach(async ({ page, baseURL }) => {
  status = 204;
  sent = [];
  await page.route(`${SITE}/**`, async (route) => {
    const url = route.request().url();
    if (url.includes('/api/visit/')) return route.fulfill({ status: 204 });
    if (url.includes('/api/feedback')) {
      sent.push(route.request());
      return route.fulfill({ status });
    }
    await route.fulfill({ response: await route.fetch({ url: url.replace(SITE, baseURL!) }) });
  });
  await page.goto(`${SITE}/`);
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
});

async function send(page: Page, message: string) {
  await page.getByTestId('feedback-message').fill(message);
  await page.getByTestId('feedback-send').click();
}

test('feedback is sent on click and stays out of the badge', async ({ page }) => {
  await page.getByTestId('feedback-open').click();
  await page.getByTestId('feedback-contact').fill('ik@example.org');
  await send(page, 'Mooie tool, PID-5 mist uitleg.');
  await expect(page.getByTestId('feedback-sent')).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.postDataJSON()).toEqual({
    message: 'Mooie tool, PID-5 mist uitleg.',
    contact: 'ik@example.org',
  });
  // A request that does count shows that the badge has caught up.
  await page.evaluate(() => fetch('/something-else', { method: 'POST' }).catch(() => {}));
  await expect(page.getByTestId('network-indicator')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('network-list')).not.toContainText('/api/feedback');
});

test('feedback with patient data is stopped in the browser', async ({ page }) => {
  await page
    .getByTestId('hl7-input')
    .fill('MSH|^~\\&|A|B|C|D|20261209||ADT^A04|1|P|2.5.1\rPID|1||42||Testpersoon^Uniek');
  await page.getByTestId('feedback-open').click();
  await send(page, 'BSN 123456782 wordt afgekeurd');
  await expect(page.getByTestId('feedback-problem')).toContainText('123456782');
  // A name from the opened message, without any other sign that it is one.
  await send(page, 'Bij Testpersoon gaat het mis');
  await expect(page.getByTestId('feedback-problem')).toContainText('Testpersoon');
  await expect(page.getByTestId('feedback-problem')).not.toContainText('123456782');
  expect(sent).toEqual([]);
});

test('the text is kept when sending fails', async ({ page }) => {
  status = 500;
  await page.getByTestId('feedback-open').click();
  await send(page, 'Mooie tool');
  await expect(page.getByTestId('feedback-problem')).toBeVisible();
  await expect(page.getByTestId('feedback-message')).toHaveValue('Mooie tool');
});

test('other addresses (intranet, preview) have no form', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  await expect(page.getByTestId('feedback-open')).toHaveCount(0);
});
