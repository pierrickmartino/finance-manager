import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/lib/dates';
import { openTile } from './support/accounts';
import { TODAY } from './support/analytics';
import { addManualTransaction } from './support/manual-transactions';
import { seedUbsAccount, transactionDrawer } from './support/transactions';

/*
 * An Account's Ledger (spec #374): its imported Transactions oldest first with the balance after
 * each, read over its own Period, opened in the Transaction drawer and stepped through, and kept
 * across the Account page's tabs.
 */

/** The Account page's tabs. */
const accountTabs = (page: Page) => page.getByRole('navigation', { name: 'Account', exact: true });

/** The Ledger's Period control, in the open Ledger tile. */
const ledgerPeriod = (page: Page) =>
  page.getByRole('dialog', { name: 'Ledger' }).getByRole('form', { name: 'Ledger Period' });

test("reads an Account's Ledger over its Period, opens a row and keeps the Period across tabs", async ({
  page,
}) => {
  // The UBS file is October 2025's: an import lands on the Account page's Manage tab
  const { id, name: accountName } = await seedUbsAccount('Ledger');
  await page.goto(`/accounts/${id}?tab=manage`);
  await accountTabs(page).getByRole('link', { name: 'Ledger' }).click();
  await expect(page.getByRole('heading', { name: accountName, level: 1 })).toBeVisible();
  const tile = await openTile(page, 'Ledger');
  const ledger = page.getByRole('table', { name: 'Ledger' });
  const rows = ledger.locator('[data-transaction-row]');

  // It opens on All time, no shorter Period holding the file's latest Transaction: all 14 of
  // them, oldest first, by month, each with its balance
  await expect(rows).toHaveCount(14);
  await expect(ledger.getByRole('rowheader', { name: 'Oct 2025', exact: true })).toBeVisible();
  // The Account opens within it: its opening balance is a figure of its own, so the summary adds up
  await expect(page.getByRole('definition').filter({ hasText: "8'450.35" })).toBeVisible();
  await expect(ledger.getByRole('row', { name: /Account opened/ })).toBeVisible();

  // Year to date, long after the file: no Transactions, and the way back to them
  await ledgerPeriod(page).getByRole('link', { name: /^YTD,/ }).click();
  await expect(
    ledger.getByRole('cell', { name: /^No Transactions in this Period\./ }),
  ).toBeVisible();
  await expect(ledger.getByRole('row', { name: /Opening balance/ })).toBeVisible();
  await ledger.getByRole('link', { name: 'See All time' }).click();
  await expect(page).toHaveURL(/[?&]period=all-time/);
  await expect(rows).toHaveCount(14);
  // The months since the file hold no rows: folded into one quiet row, the running one "to date"
  // until its last day
  const isMonthEnd = addDays(TODAY, 1).endsWith('-01');
  await expect(
    ledger.getByRole('rowheader', {
      name: isMonthEnd ? /^(?!.*to date).* · no Transactions$/ : /· to date · no Transactions$/,
    }),
  ).toBeVisible();
  const closing = ledger.getByRole('row', { name: /Closing balance/ });
  await expect(closing).toContainText("12'903.05");
  const transactionRows = ledger
    .getByRole('row')
    .filter({ has: page.locator('[data-transaction-row]') });
  // The last Transaction's balance after it is the closing balance
  await expect(transactionRows.last().getByRole('cell').last()).toHaveText("12'903.05");

  // A row opens in the Transaction drawer, which steps through the Ledger in its order
  const first = await rows.first().getAttribute('data-transaction-row');
  const second = await rows.nth(1).getAttribute('data-transaction-row');
  await rows.first().click();
  const drawer = transactionDrawer(page);
  await expect(drawer.getByRole('heading', { name: 'Classification' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]selected=${first}`));
  const stepper = drawer.getByRole('navigation', { name: 'Ledger' });
  await expect(stepper.getByText('1 of 14', { exact: true })).toBeVisible();
  await stepper.getByRole('link', { name: 'Next Transaction' }).click();
  await expect(stepper.getByText('2 of 14', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`period=all-time&selected=${second}`));
  await drawer.getByRole('link', { name: /Close/ }).click();
  await expect(drawer).toHaveCount(0);

  // Manage and back: the Ledger keeps its Period
  await tile.getByRole('button', { name: 'Close' }).click();
  await expect(tile).toHaveCount(0);
  await accountTabs(page).getByRole('link', { name: 'Manage' }).click();
  await expect(page.getByRole('heading', { name: 'Imports' })).toBeVisible();
  await accountTabs(page).getByRole('link', { name: 'Ledger' }).click();
  await openTile(page, 'Ledger');
  await expect(ledgerPeriod(page).getByRole('link', { name: /^All,/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(rows).toHaveCount(14);
});

test('adds a Manual transaction from the Ledger, which shows it in its Period', async ({
  page,
}) => {
  const { id } = await seedUbsAccount('Ledger add');
  await page.goto(`/accounts/${id}?tab=manage`);
  await accountTabs(page).getByRole('link', { name: 'Ledger' }).click();
  const rows = page.getByRole('table', { name: 'Ledger' }).locator('[data-transaction-row]');
  await expect(page.getByText('Latest 6 of 14 Transactions')).toBeVisible();

  const description = `Cash top-up ${Date.now()}`;
  await addManualTransaction(page, { date: '2025-10-15', amount: '-20', description });
  // Still on the Ledger, the drawer's parameter gone
  await expect(page).not.toHaveURL(/[?&](add|tab)=/);
  await openTile(page, 'Ledger');
  await expect(rows).toHaveCount(15);
  await expect(rows.filter({ hasText: description })).toHaveCount(1);
});
