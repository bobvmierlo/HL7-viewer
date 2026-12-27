import { expect, test, type Page, type Request } from '@playwright/test';

/** Screen coordinates of character `index` inside the first editor line containing `lineText`. */
async function charPoint(page: Page, lineText: string, index: number) {
  const line = page.locator('.cm-line', { hasText: lineText }).first();
  return line.evaluate((el, i) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let remaining = i;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const len = n.textContent!.length;
      if (remaining < len) {
        const range = document.createRange();
        range.setStart(n, remaining);
        range.setEnd(n, remaining + 1);
        const r = range.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }
      remaining -= len;
    }
    throw new Error('index outside line');
  }, index);
}

const MESSAGE = [
  'MSH|^~\\&|HIS|ZKH|LAB|ZKH|20261209101500||ADT^A04^ADT_A01|MSG0001|P|2.5.1',
  'EVN|A04|20261209101500',
  'PID|1||999999990^^^NLMINBIZA&2.16.840.1.113883.2.4.6.3&ISO^NNNLD||Testpersoon&de&Testpersoon^Uniek||19800101|F',
  'PV1|1|O',
].join('\r');
const SENSITIVE = ['999999990', 'Testpersoon', 'Uniek'];

test.describe('privacy guarantees', () => {
  test('no network request after the app is ready, also not when pasting', async ({
    page,
    baseURL,
  }) => {
    const all: Request[] = [];
    page.on('request', (r) => all.push(r));

    await page.goto('/');
    await expect(page.getByTestId('status')).toContainText(/2\.9/);
    await page.waitForLoadState('networkidle');

    // Every request during load is a plain GET to our own origin.
    for (const r of all) {
      expect(new URL(r.url()).origin, r.url()).toBe(new URL(baseURL!).origin);
      expect(r.method(), r.url()).toBe('GET');
    }

    const after: Request[] = [];
    page.on('request', (r) => after.push(r));

    await page.getByTestId('hl7-input').fill(MESSAGE);
    await expect(page.getByTestId('summary-type')).toHaveText('ADT^A04');
    await page.locator('[data-path="PID-5"]').click();
    await page.getByRole('button', { name: /Voorbeeld laden|Load example/ }).click();
    await page.waitForTimeout(500);

    expect(after.map((r) => r.url())).toEqual([]);
    for (const r of all) {
      for (const s of SENSITIVE) expect(r.url() + (r.postData() ?? '')).not.toContain(s);
    }
    await expect(page.getByTestId('network-indicator')).toHaveAttribute('data-count', '0');
  });

  test('security headers are served and the CSP is never violated', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && /Content Security Policy|Trusted/i.test(m.text())) {
        violations.push(m.text());
      }
    });
    page.on('pageerror', (e) => violations.push(e.message));
    const response = await page.goto('/');
    const headers = response!.headers();
    expect(headers['content-security-policy']).toContain("connect-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['referrer-policy']).toBe('no-referrer');

    await expect(page.getByTestId('status')).toContainText(/2\.9/);
    await page.getByTestId('hl7-input').fill(MESSAGE);
    await expect(page.getByTestId('summary-version')).toHaveText('2.5.1');
    await page.evaluate(() => navigator.serviceWorker.ready);
    expect(violations).toEqual([]);
  });

  test('a request to another origin is blocked by the CSP', async ({ page }) => {
    await page.goto('/');
    const blocked = await page.evaluate(async () => {
      try {
        await fetch('https://example.org/leak?x=1');
        return false;
      } catch {
        return true;
      }
    });
    expect(blocked).toBe(true);
  });

  test('the page has the same policy itself, and no WebRTC', async ({ page }) => {
    await page.goto('/');
    const csp = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain('upgrade-insecure-requests');
    expect(await page.evaluate(() => typeof window.RTCPeerConnection)).toBe('undefined');
  });

  test('input field has spellcheck and autocomplete disabled', async ({ page }) => {
    await page.goto('/');
    const input = page.getByTestId('hl7-input');
    await expect(input).toHaveAttribute('spellcheck', 'false');
    await expect(input).toHaveAttribute('autocomplete', 'off');
  });
});

test.describe('ui', () => {
  test('switches language between Dutch and English', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('language').selectOption('en');
    await expect(page.getByText('Message', { exact: true })).toBeVisible();
    await page.getByTestId('language').selectOption('nl');
    await expect(page.getByText('Bericht', { exact: true })).toBeVisible();
  });

  test('summarises the example message', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('language').selectOption('en');
    await page.getByRole('button', { name: 'Load example' }).click();
    await expect(page.getByTestId('format')).toHaveText('HL7 v2');
    await expect(page.getByTestId('summary-type')).toHaveText('ADT^A04');
    await expect(page.getByTestId('summary-event')).toContainText('Register a patient');
    await expect(page.getByTestId('summary-structure')).toContainText('ADT_A01');
  });

  test('drills down to subcomponents with definitions and table values', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('language').selectOption('en');
    await page.getByTestId('hl7-input').fill(MESSAGE);

    // Segment names
    await expect(page.locator('[data-path="PID"]')).toContainText('Patient Identification');

    // Field → component → subcomponent (PID-5.1.2 Own Surname Prefix)
    await page.locator('[data-path="PID-5"]').click();
    await page.locator('[data-path="PID-5.1"]').click();
    await page.locator('[data-path="PID-5.1.2"]').click();
    await expect(page.getByTestId('detail-path')).toHaveText('PID-5.1.2');
    await expect(page.getByTestId('detail-name')).toHaveText('Own Surname Prefix');
    await expect(page.getByTestId('detail-raw')).toHaveText('de');

    // Table value with meaning and the table listing
    await page.locator('[data-path="PID-8"]').click();
    await expect(page.getByTestId('detail-meaning')).toHaveText('Female');
    await expect(page.getByTestId('table-values')).toContainText('Ambiguous');

    // Subcomponent of a component (PID-3.4.1 → HD Namespace ID)
    await page.locator('[data-path="PID-3"]').click();
    await page.locator('[data-path="PID-3.4"]').click();
    await page.locator('[data-path="PID-3.4.1"]').click();
    await expect(page.getByTestId('detail-raw')).toHaveText('NLMINBIZA');
    await expect(page.getByTestId('detail-name')).toHaveText('Namespace ID');
  });

  test('shows version fallback for unknown versions', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('hl7-input').fill(MESSAGE.replace('|2.5.1', '|2.5.2'));
    await expect(page.getByTestId('version-fallback')).toBeVisible();
  });

  test('handles multiple messages', async ({ page }) => {
    await page.goto('/');
    await page
      .getByTestId('hl7-input')
      .fill(MESSAGE + '\r' + MESSAGE.replace('MSG0001', 'MSG0002'));
    await expect(page.getByTestId('message-tabs').getByRole('button')).toHaveCount(2);
  });
});

test.describe('offline', () => {
  test('works offline after the first visit (service worker)', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.getByTestId('status')).toContainText(/2\.9/);
    // Wait until precaching has finished, then reload so the service worker controls the page.
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('status')).toContainText(/2\.9/);
    await page.getByRole('button', { name: /Voorbeeld laden|Load example/ }).click();
    await expect(page.getByTestId('summary-type')).toHaveText('ADT^A04');
  });
});

test('the service worker leaves the owner page and the login of Cloudflare to the server', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const fromWorker = async (path: string) => (await page.goto(path))!.fromServiceWorker();
  expect(await fromWorker('/naslag/onbekend')).toBe(true);
  expect(await fromWorker('/bezoekers')).toBe(false);
  expect(await fromWorker('/cdn-cgi/access/authorized?nonce=x')).toBe(false);
});

test.describe('editor, grid and search', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('language').selectOption('en');
    await page.getByTestId('hl7-input').fill(MESSAGE);
    await expect(page.getByTestId('summary-type')).toHaveText('ADT^A04');
  });

  test('colours delimiters in the editor', async ({ page }) => {
    await expect(page.locator('.cm-hl7-seg').first()).toHaveText('MSH');
    await expect(page.locator('.cm-hl7-cs').first()).toHaveText('^');
    await expect(page.locator('.cm-hl7-ss').first()).toHaveText('&');
  });

  test('clicking in the editor selects the node in the tree', async ({ page }) => {
    const pid = MESSAGE.split('\r').find((l) => l.startsWith('PID'))!;
    const p = await charPoint(page, 'PID|', pid.indexOf('&de&') + 1);
    await page.mouse.click(p.x, p.y);
    await expect(page.getByTestId('detail-path')).toHaveText('PID-5.1.2');
    await expect(page.locator('[data-path="PID-5.1.2"]')).toBeVisible();
  });

  test('selecting in the tree highlights the value in the editor', async ({ page }) => {
    await page.locator('[data-path="PID-8"]').click();
    await expect(page.locator('.cm-hl7-selected')).toHaveText('F');
  });

  test('shows a hover tooltip with the field name', async ({ page }) => {
    const pid = MESSAGE.split('\r').find((l) => l.startsWith('PID'))!;
    // Wide enough to have the end of this long line in view.
    await page.setViewportSize({ width: 1700, height: 900 });
    const p = await charPoint(page, 'PID|', pid.lastIndexOf('|F') + 1);
    const editor = (await page.getByTestId('hl7-editor').boundingBox())!;
    expect(p.x).toBeLessThan(editor.x + editor.width);
    await page.mouse.move(p.x, p.y);
    await expect(page.locator('.cm-hl7-tooltip')).toContainText('PID-8');
    await expect(page.locator('.cm-hl7-tooltip')).toContainText('Female');
  });

  test('grid view lists fields', async ({ page }) => {
    await page.getByRole('tab', { name: 'Table' }).click();
    await expect(page.getByTestId('grid').locator('[data-path="PID-8"]')).toContainText('Female');
  });

  test('search by path and by value', async ({ page }) => {
    await page.getByTestId('search').fill('pid-5.1');
    await expect(
      page.getByTestId('search-results').locator('[data-path="PID-5.1.2"]'),
    ).toBeVisible();
    await page.getByTestId('search').fill('Female');
    await page.getByTestId('search-results').locator('[data-path="PID-8"]').click();
    await expect(page.getByTestId('detail-meaning')).toHaveText('Female');
  });
});
