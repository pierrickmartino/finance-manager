import { expect, test, type Page } from '@playwright/test';
import { seedUbsAccount } from './support/transactions';

/**
 * Tables of records (docs/design-system.md, Tables): one look, in a card with small quiet column
 * heads, and no sideways scroll on a phone, inside the table or out of it.
 */

/** Pages with a table of records, with one Account holding an Import. */
async function tablePages(page: Page): Promise<string[]> {
  const { id } = await seedUbsAccount('Tables');
  await page.goto(`/accounts/${id}?tab=manage`);
  const importHref = await page
    .getByRole('table', { name: 'Imports' })
    .getByRole('link')
    .first()
    .getAttribute('href');
  await page.goto('/analytics?period=all-time');
  const drillHref = await page
    .getByRole('main')
    .locator('a[href^="/drill"]')
    .first()
    .getAttribute('href');
  return [
    `/accounts/${id}?tab=manage`,
    importHref!,
    drillHref!,
    '/transactions',
    '/unclassified',
    '/history',
  ];
}

test('every table of records has the same column heads', async ({ page }) => {
  for (const path of await tablePages(page)) {
    await page.goto(path);
    const table = page.getByRole('main').getByRole('table').first();
    await expect(table, path).toBeVisible();
    const heads = await table
      .getByRole('columnheader')
      .evaluateAll((cells) =>
        cells
          .filter((cell) => cell.textContent?.trim())
          .map((cell) => [getComputedStyle(cell).fontSize, getComputedStyle(cell).fontWeight]),
      );
    expect(heads.length, path).toBeGreaterThan(0);
    for (const head of heads) expect(head, path).toEqual(['12px', '500']);
  }
});

test('no table of records scrolls sideways on a phone', async ({ page }) => {
  const paths = await tablePages(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of paths) {
    await page.goto(path);
    const table = page.getByRole('main').getByRole('table').first();
    await expect(table, path).toBeVisible();
    const overflow = await table.evaluate(
      (element) => element.scrollWidth - element.parentElement!.clientWidth,
    );
    expect.soft(overflow, `${path}: its table`).toBeLessThanOrEqual(0);
  }
});

test('a Drill-down row names its Transaction as its own page does, and opens it anywhere', async ({
  page,
}) => {
  await seedUbsAccount('Named alike');
  await page.goto('/analytics?period=all-time');
  await page.getByRole('main').locator('a[href^="/drill"]').first().click();
  const row = page
    .getByRole('table', { name: 'Drill-down Transactions' })
    .locator('tbody tr')
    .first();
  const [name] = (await row.getByRole('link').innerText()).split('\n');

  // Pressed on its amount, not on its link's words: the link covers the row, hence `force`.
  await row.getByRole('cell').last().click({ force: true });
  await expect(page.getByRole('heading', { name: name!.trim(), level: 1 })).toBeVisible();
});
