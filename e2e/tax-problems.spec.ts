import { expect, test, type Page } from '@playwright/test';
import { seedStatement } from '../test/support/tax';
import { defaultTaxYear } from '../src/lib/tax/year';
import { createAccount } from '../src/server/services/accounts';
import { recordBalanceSnapshot } from '../src/server/services/balance-snapshots';
import { createBank } from '../src/server/services/banks';
import { swissToday } from '../src/server/services/fx/dates';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** What is incomplete in a Tax year, first on its Tax file (ticket #545). */

const YEAR = defaultTaxYear(swissToday());

/** An imported Account with a Gap in April, a wrong Statement balance and an Unclassified Transaction. */
async function seedIncomplete(name: string): Promise<void> {
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Bank of ${name}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name,
      kind: 'current',
      currency: 'CHF',
      iban: null,
      importFormat: 'camt053',
      openingBalanceMinor: 0,
    });
    await seedStatement(ctx.db, account.id, { from: `${YEAR}-01-01`, to: `${YEAR}-03-31` });
    await seedStatement(ctx.db, account.id, { from: `${YEAR}-05-01`, to: `${YEAR}-12-31` });
    await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: `${YEAR}-06-15`,
      amountMinor: 80_00,
      description: name,
    });
    await recordBalanceSnapshot(ctx, {
      accountId: account.id,
      date: `${YEAR}-06-30`,
      balanceMinor: 90_00,
    });
  });
}

const problems = (page: Page) => page.getByRole('region', { name: 'What is incomplete' });

test('opens with what is incomplete, each linked to where it is fixed', async ({ page }) => {
  const name = `Incomplete ${Date.now()}`;
  await seedIncomplete(name);
  await page.goto('/tax');

  const list = problems(page).getByRole('listitem');
  const gap = list.filter({ hasText: `${name} has a Gap` });
  await expect(gap).toHaveCount(1);
  await expect(page.getByRole('region').first()).toHaveAccessibleName('What is incomplete');
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await gap.getByRole('link', { name: 'Import a file' }).click();
  await expect(page.getByRole('heading', { name: 'Import a file' })).toBeVisible();
  await page.goBack();

  const mismatch = list.filter({ hasText: `${name} does not match its Statement balance` });
  await expect(mismatch).toContainText(/10\.00 lower/);
  await mismatch.getByRole('link', { name: 'See the Ledger' }).click();
  await expect(page.locator(`#snapshot-${YEAR}-06-30`)).toBeInViewport();
  await page.goBack();

  await list
    .filter({ hasText: 'Unclassified' })
    .getByRole('link', { name: /^Classify/ })
    .click();
  await expect(page).toHaveURL(/unclassified=true/);
  // Other specs leave Unclassified Transactions of the year too: this one may not be on the first page
  const search = page.getByRole('form', { name: 'Search Transactions' });
  await search.getByLabel('Search').fill(name);
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/text=Incomplete.*&unclassified=true/);
  await expect(page.getByRole('row').filter({ hasText: name })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('wraps the list without scrolling sideways', async ({ page }) => {
    await seedIncomplete(`Incomplete${Date.now()}`.padEnd(60, 'x'));
    await page.goto('/tax');
    await expect(problems(page).getByRole('listitem').first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
