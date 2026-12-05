import { expect, test, type Page } from '@playwright/test';
import { importUbsAccount, transactionDrawer } from './support/transactions';

/*
 * An Account's Ledger (spec #374): its imported Transactions oldest first with the balance after
 * each, read over its own Period, opened in the Transaction drawer and stepped through, and kept
 * across the Account page's tabs.
 */

/** The Account page's tabs. */
const accountTabs = (page: Page) => page.getByRole('navigation', { name: 'Account', exact: true });

/** The Ledger's Period control. */
const ledgerPeriod = (page: Page) => page.getByRole('form', { name: 'Ledger Period' });

test("reads an Account's Ledger over its Period, opens a row and keeps the Period across tabs", async ({
  page,
}) => {
  // The UBS file is October 2025's: an import lands on the Account page's Manage tab
  const accountName = await importUbsAccount(page, 'Ledger');
  await accountTabs(page).getByRole('link', { name: 'Ledger' }).click();
  await expect(page.getByRole('heading', { name: accountName, level: 1 })).toBeVisible();
  const ledger = page.getByRole('table', { name: 'Ledger' });
  const rows = ledger.locator('[data-transaction-row]');

  // It opens on Last 30 days, long after the file: no Transactions, balances on both ends
  await expect(ledgerPeriod(page).getByRole('link', { name: /^30D,/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(ledger.getByText('No Transactions in this Period.')).toBeVisible();
  await expect(ledger.getByRole('row', { name: /Opening balance/ })).toBeVisible();

  // All time shows the file's 14 Transactions, oldest first, by month, each with its balance
  await ledgerPeriod(page).getByRole('link', { name: /^All,/ }).click();
  await expect(page).toHaveURL(/[?&]period=all-time/);
  await expect(rows).toHaveCount(14);
  await expect(ledger.getByRole('rowheader', { name: 'Oct 2025', exact: true })).toBeVisible();
  // The running month is set apart, "to date"
  await expect(ledger.getByRole('rowheader', { name: 'Dec 2026 · to date' })).toBeVisible();
  const closing = ledger.getByRole('row', { name: /Closing balance/ });
  await expect(closing).toContainText("12'903.05");
  const transactionRows = ledger
    .getByRole('row')
    .filter({ has: page.locator('[data-transaction-row]') });
  // The last Transaction's balance after it is the closing balance
  await expect(transactionRows.last().getByRole('cell').last()).toHaveText("CHF 12'903.05");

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
  await accountTabs(page).getByRole('link', { name: 'Manage' }).click();
  await expect(page.getByRole('heading', { name: 'Imports' })).toBeVisible();
  await accountTabs(page).getByRole('link', { name: 'Ledger' }).click();
  await expect(ledgerPeriod(page).getByRole('link', { name: /^All,/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(rows).toHaveCount(14);
});
