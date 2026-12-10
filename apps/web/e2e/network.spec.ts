import { expect, test } from '@playwright/test';

test('the network badge counts only requests that leave the browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  const badge = page.getByTestId('network-indicator');
  await expect(badge).toHaveAttribute('data-count', '0');

  await page.evaluate(async () => {
    const load = async (src: string) => {
      const img = new Image();
      img.src = src;
      await img.decode().catch(() => {});
    };
    // A download or export (blob: URL) is not a network request.
    await load(URL.createObjectURL(new Blob(['x'], { type: 'image/svg+xml' })));
    // A file of the tool itself carries no data.
    await load('/icon.svg');
  });
  // Stand-in for what security software injects: a request to a random path of this site.
  await page.evaluate(() => fetch('/I-A2jxG0WYwTojf?x=1', { cache: 'no-store' }).catch(() => {}));

  await expect(badge).toHaveAttribute('data-count', '1');
  await badge.click();
  const item = page.getByTestId('network-list').locator('li');
  await expect(item).toHaveCount(1);
  await expect(item).toHaveAttribute('data-kind', 'site');
  await expect(item).toContainText('/I-A2jxG0WYwTojf');
  await expect(item).toContainText('fetch');
  await expect(item).not.toContainText('x=1');
});
