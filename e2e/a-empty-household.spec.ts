import { expect, test } from '@playwright/test';

/**
 * A household with no Transactions yet. The E2E database is shared by the whole run and spec
 * files run in name order, so this file is named to run first, before any spec books a
 * Transaction: only then is the database empty. Keep anything that books data out of it.
 */

test('with no Transactions yet, Copy critique prompt is disabled: Nothing to critique yet', async ({
  page,
}) => {
  await page.goto('/analytics');

  const open = page.getByRole('button', { name: 'Copy critique prompt' });
  await expect(open).toBeDisabled();
  await expect(open).toHaveAccessibleDescription('Nothing to critique yet');
  await expect(page.getByText('Nothing to critique yet')).toBeVisible();
});
