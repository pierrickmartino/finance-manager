import { expect, test, type Page } from '@playwright/test';
import { createPayee } from '../src/server/services/payees';
import { withServices } from './support/services';
import { seedUbsAccount } from './support/transactions';

/**
 * Buttons and links (docs/design-system.md): two button heights, 32px on the page and 28px in a
 * card, row or toolbar, fields as tall as the buttons beside them, and Delete never an edged button.
 */

const HEIGHTS = [32, 28];

/** Every visible bordered or filled control of the page's own buttons and fields, by its height. */
async function controlHeights(page: Page): Promise<{ name: string; height: number }[]> {
  return page.getByRole('main').evaluate((main) =>
    [...main.querySelectorAll<HTMLElement>('a, button, summary, input, [role="combobox"]')]
      .filter((element) => {
        const style = getComputedStyle(element);
        const isEdged = style.borderTopWidth !== '0px' && style.borderBottomWidth !== '0px';
        const isBox = element.matches(
          '[type="checkbox"], [type="radio"], [role="checkbox"], [type="hidden"], [type="file"]',
        );
        // A control is a line of text in a small-cornered box: not a card, a tile or a pill.
        return (
          isEdged &&
          style.borderTopLeftRadius === '6px' &&
          !isBox &&
          element.offsetHeight > 0 &&
          element.offsetHeight < 48
        );
      })
      .map((element) => ({
        name:
          element.innerText ||
          element.getAttribute('aria-label') ||
          element.getAttribute('name') ||
          '?',
        height: Math.round(element.getBoundingClientRect().height),
      })),
  );
}

test('buttons and fields come in two heights on every page', async ({ page }) => {
  test.slow();
  const { id } = await seedUbsAccount('Controls');
  // A Payee nothing was spent at stands under the map, in a chip of its own.
  // Named to come first: a strip shows its first 24.
  const idlePayee = `0 Controls ${Date.now()}`;
  await withServices((ctx) => createPayee(ctx, idlePayee));
  for (const path of [
    '/analytics',
    '/accounts',
    `/accounts/${id}`,
    `/accounts/${id}?tab=manage`,
    '/accounts/pension',
    '/banks',
    '/mortgages',
    '/tax',
    '/transactions',
    '/unclassified',
    '/categories',
    '/payees',
    '/tags',
    '/rules',
    '/rules/apply',
    '/recurring-payments',
    '/history',
  ]) {
    await page.goto(path);
    if (path === '/payees') {
      // Drawn once the map has measured itself in the browser.
      await expect(page.getByRole('main').getByRole('link', { name: idlePayee })).toBeVisible();
    }
    const odd = (await controlHeights(page)).filter(({ height }) => !HEIGHTS.includes(height));
    expect.soft(odd, path).toEqual([]);
  }
});

test('Delete in a table row is a trash can named for its row, and asks first', async ({ page }) => {
  const { id } = await seedUbsAccount('Row delete');
  await page.goto(`/accounts/${id}?tab=manage`);
  await page.getByRole('table', { name: 'Imports' }).getByRole('link').first().click();

  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(14);
  const remove = rows.first().getByRole('button', { name: /^Delete / });
  await expect(remove).toHaveText('');
  await expect(remove).toHaveCSS('border-top-width', '0px');

  page.once('dialog', (dialog) => dialog.dismiss());
  await remove.click();
  await expect(rows).toHaveCount(14);
});

test('what opens a menu in words shows a chevron after them', async ({ page }) => {
  await page.goto('/transactions');
  const filters = page.locator('summary', { hasText: 'More filters' });
  await expect(filters.locator('svg')).toHaveCount(1);
});
