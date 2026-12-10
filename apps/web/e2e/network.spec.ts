import { expect, test } from '@playwright/test';

test('the network badge lists what was fetched, and ignores local downloads', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('status')).toContainText(/2\.9/);
  const badge = page.getByTestId('network-indicator');
  await expect(badge).toHaveAttribute('data-count', '0');

  // A download or export (blob: URL) is not a network request.
  await page.evaluate(async () => {
    const url = URL.createObjectURL(new Blob(['x'], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {});
  });
  // Stand-in for something that fetches a file of this site (an extension, say).
  await page.evaluate(async () => {
    const img = new Image();
    img.src = '/icon.svg?probe';
    await img.decode().catch(() => {});
  });

  await expect(badge).toHaveAttribute('data-count', '1');
  await badge.click();
  const item = page.getByTestId('network-list').locator('li');
  await expect(item).toHaveCount(1);
  await expect(item).toHaveAttribute('data-kind', 'app');
  await expect(item).toContainText('/icon.svg');
  await expect(item).not.toContainText('probe');
});
