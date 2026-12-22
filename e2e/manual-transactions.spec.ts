import { expect, test, type Page } from '@playwright/test';
import {
  accountDetail,
  accountListEntry,
  chooseOption,
  openAccountManage,
  openAccountSettings,
  openAddAccount,
} from './support/accounts';
import {
  addManualTransaction,
  fillManualTransaction,
  openAccountAdd,
} from './support/manual-transactions';
import { withServices } from './support/services';

/** Creates a Bank and a manual Account (no Import format) and opens the Account page. */
async function openNewManualAccount(page: Page, accountName: string, bankName: string) {
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(bankName);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: bankName })).toBeVisible();

  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), bankName);
  await form.getByLabel('Account name').fill(accountName);
  await form.getByLabel('Opening balance').fill('1000');
  await form.getByLabel('Opening date (optional)', { exact: true }).fill('2025-01-01');
  await form.getByRole('button', { name: 'Add Account' }).click();
  await openAccountManage(page, accountName);
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();
}

/** The page's announcement of an added item, in the Add drawer's status region. */
const announced = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

test('enters several Manual transactions in a row from the Add drawer, then checks them against a Balance snapshot', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: use names no other test creates.
  const suffix = Date.now();
  const accountName = `Cler current ${suffix}`;
  await openNewManualAccount(page, accountName, `Cler ${suffix}`);

  const entry = page.getByRole('region', { name: 'Manual transactions' });
  const rows = entry.getByRole('table', { name: 'Manual transactions' }).locator('tbody tr');
  // The quick entry is gone: Manual transactions are added from the Add button
  await expect(entry.getByLabel('Description')).toHaveCount(0);

  const drawer = await openAccountAdd(page, 'Manual transaction');
  await expect(page).toHaveURL(/[?&]add=manual-transaction/);
  // The Account is the page's, stated as text; the cursor starts in Amount
  await expect(drawer.getByText(accountName, { exact: true })).toBeVisible();
  await expect(drawer.getByLabel('Account', { exact: true })).toHaveCount(0);
  const date = drawer.getByLabel('Date', { exact: true });
  const amount = drawer.getByLabel('Amount (CHF)');
  const description = drawer.getByLabel('Description');
  await expect(amount).toBeFocused();
  const another = drawer.getByRole('button', { name: 'Add and add another' });

  // Row 1: "Add and add another" keeps the drawer open, the date and the Account
  await fillManualTransaction(drawer, {
    date: '2025-03-01',
    amount: '-45.90',
    description: 'Coop Pronto',
    counterparty: 'Coop',
  });
  await another.click();
  await expect(announced(page, 'Manual transaction Coop Pronto added.')).toHaveCount(1);
  await expect(drawer).toBeVisible();
  await expect(date).toHaveValue('01.03.2025');
  await expect(amount).toHaveValue('');
  await expect(description).toHaveValue('');
  await expect(drawer.getByLabel('Counterparty')).toHaveValue('');
  await expect(amount).toBeFocused();

  // Row 2: typed on, the cursor back in Amount; money out needs no minus
  await expect(drawer.getByRole('radio', { name: 'Money out' })).toBeChecked();
  await page.keyboard.type('12');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Migros');
  await another.click();
  await expect(announced(page, 'Manual transaction Migros added.')).toHaveCount(1);

  // Nothing new typed: Cancel closes without asking, on both rows
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]add=/);
  await expect(rows).toHaveCount(2);

  // Row 3: a new date; "Add Manual transaction" adds it and closes the drawer
  await addManualTransaction(page, {
    date: '2025-03-25',
    amount: "2'000",
    description: 'Salary',
  });
  await expect(rows).toHaveCount(3);
  await expect(page).toHaveURL(/\?tab=manage$/);

  // Newest first
  await expect(rows.nth(0)).toContainText("2'000.00");
  await expect(rows.nth(1)).toContainText('-12.00');
  await expect(rows.nth(2)).toContainText('01.03.2025');
  await expect(rows.nth(2)).toContainText('Coop Pronto');
  await expect(page.getByText("Balance CHF 2'942.10")).toBeVisible();

  // A Balance snapshot that disagrees, from the Add drawer: warned on the Account and in the overview
  const snapshots = page.getByRole('region', { name: 'Balance snapshots' });
  await expect(snapshots.getByLabel('Snapshot date', { exact: true })).toHaveCount(0);
  const snapshot = await openAccountAdd(page, 'Balance snapshot');
  await expect(snapshot.getByText(accountName, { exact: true })).toBeVisible();
  await expect(snapshot.getByLabel('Snapshot date', { exact: true })).toBeFocused();
  await snapshot.getByLabel('Snapshot date', { exact: true }).fill('2025-03-31');
  await snapshot.getByLabel('Balance (CHF)').fill("2'900");
  await snapshot.getByRole('button', { name: 'Add Balance snapshot' }).click();
  await expect(snapshot).toHaveCount(0);
  await expect(announced(page, 'Balance snapshot of 31.03.2025 added.')).toHaveCount(1);
  await expect(snapshots.getByRole('table', { name: 'Balance snapshots' })).toContainText(
    'Differs by CHF 42.10',
  );
  const warning = page.getByRole('status').filter({ hasText: 'differs from the computed balance' });
  await expect(warning).toContainText(
    "On 31.03.2025 the Balance snapshot says CHF 2'900.00, but the computed balance is CHF 2'942.10",
  );
  await page.goto('/accounts');
  // The overview names the Account in one line; its figures are in its own pane.
  await expect(
    page.getByRole('status').filter({ hasText: 'differ' }).getByRole('link', { name: accountName }),
  ).toBeVisible();
  await expect(accountListEntry(page, accountName)).toContainText('Mismatch');

  // The Account's own pane says so too, with the way to its Ledger around the snapshot's date
  await accountListEntry(page, accountName).click();
  const detail = accountDetail(page, accountName);
  await expect(detail).toContainText("the Balance snapshot says CHF 2'900.00");
  await detail.getByRole('link', { name: 'See the Ledger around 31.03.2025' }).click();
  await expect(page).toHaveURL(/\/accounts\/[^?]+\?period=/);
  await expect(page.getByRole('heading', { name: accountName, level: 1 })).toBeVisible();
  await page.goto('/accounts');

  // Enter the missing Transaction: the warning clears
  await openAccountManage(page, accountName);
  await addManualTransaction(page, {
    date: '2025-03-20',
    amount: '-42.10',
    description: 'Pharmacy',
  });
  await expect(rows).toHaveCount(4);
  await expect(snapshots.getByRole('table', { name: 'Balance snapshots' })).toContainText(
    'Matches',
  );
  await expect(warning).toHaveCount(0);

  // Fix a typo, then delete a row
  await entry.getByRole('link', { name: 'Migros', exact: true }).click();
  await page.getByRole('link', { name: 'Edit details' }).click();
  await expect(page.getByRole('heading', { name: 'Manual transaction' })).toBeVisible();
  await page.getByLabel('Description').fill('Migros Plainpalais');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this Manual transaction' }).click();
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'Migros' })).toHaveCount(0);
});

test('adds a Manual transaction from the Transactions list, choosing its Account', async ({
  page,
}) => {
  const suffix = Date.now();
  const accountName = `Raiffeisen savings ${suffix}`;
  const archivedName = `Raiffeisen old ${suffix}`;
  await openNewManualAccount(page, archivedName, `Raiffeisen ${suffix}`);
  await openAccountSettings(page);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Archive Account' }).click();
  await expect(page.getByText(/Archived on/)).toBeVisible();

  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), `Raiffeisen ${suffix}`);
  await form.getByLabel('Account name').fill(accountName);
  await form.getByRole('button', { name: 'Add Account' }).click();
  await expect(accountDetail(page, accountName)).toBeVisible();

  await page.goto(`/transactions?text=${encodeURIComponent(`Bakery ${suffix}`)}`);
  await page.getByRole('link', { name: 'Add Manual transaction' }).click();
  const drawer = page.getByRole('dialog', { name: 'Add Manual transaction' });
  await expect(drawer).toBeVisible();
  // The search is kept beside the drawer's parameter
  await expect(page).toHaveURL(/[?&]add=manual-transaction/);
  await expect(page).toHaveURL(/[?&]text=Bakery/);

  // Only the Accounts that aren't archived are offered; one is required
  const account = drawer.getByLabel('Account', { exact: true });
  await account.click();
  await expect(page.getByRole('option', { name: accountName })).toHaveCount(1);
  await expect(page.getByRole('option', { name: archivedName })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeVisible();
  await fillManualTransaction(drawer, {
    date: '2025-06-02',
    amount: '-8.40',
    description: `Bakery ${suffix}`,
  });
  await drawer.getByRole('button', { name: 'Add Manual transaction' }).click();
  await expect(drawer).toBeVisible();
  await expect(account).toBeFocused();

  // An unreadable amount: told in the drawer, which stays open with what was typed
  await chooseOption(account, accountName);
  await expect(drawer.getByLabel('Amount (CHF)')).toBeVisible();
  await drawer.getByLabel('Amount (CHF)').fill('8x');
  await drawer.getByRole('button', { name: 'Add Manual transaction' }).click();
  const unreadable = drawer.getByLabel('Amount (CHF)');
  await expect(unreadable).toHaveAccessibleDescription(/^"8x" is not an amount\. Type one like /);
  await expect(unreadable).toBeFocused();
  await expect(drawer.getByLabel('Description')).toHaveValue(`Bakery ${suffix}`);

  // Fixed, it is added and shows in the list
  await drawer.getByLabel('Amount (CHF)').fill('-8.40');
  await drawer.getByRole('button', { name: 'Add Manual transaction' }).click();
  await expect(drawer).toHaveCount(0);
  await expect(announced(page, `Manual transaction Bakery ${suffix} added.`)).toHaveCount(1);
  await expect(page).not.toHaveURL(/[?&]add=/);
  await expect(page.getByText('1 Transaction', { exact: true })).toBeVisible();
  await expect(page.getByText(`Bakery ${suffix}`).first()).toBeVisible();
});

test('explains in the drawer when no Account takes a Manual transaction', async ({ page }) => {
  const suffix = Date.now();
  const accountName = `Neon closed ${suffix}`;
  await openNewManualAccount(page, accountName, `Neon ${suffix}`);

  // On an archived Account: no form, the reason instead; a Balance snapshot can still be recorded
  await openAccountSettings(page);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Archive Account' }).click();
  await expect(page.getByText(/Archived on/)).toBeVisible();
  const drawer = await openAccountAdd(page, 'Manual transaction');
  await expect(drawer).toContainText('This Account is archived');
  await expect(drawer.getByLabel('Description')).toHaveCount(0);
  await expect(drawer.getByRole('button', { name: 'Add Manual transaction' })).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toHaveCount(0);
  const snapshot = await openAccountAdd(page, 'Balance snapshot');
  await expect(snapshot.getByLabel('Snapshot date', { exact: true })).toBeVisible();
  await snapshot.getByRole('button', { name: 'Cancel' }).click();

  // On the Transactions list with no Account that isn't archived: a link to add one
  const archived = await withServices(async (ctx) => {
    const result = await ctx.db.query<{ id: string }>(
      'UPDATE account SET archived_at = now() WHERE archived_at IS NULL RETURNING id',
    );
    return result.rows.map((row) => row.id);
  });
  try {
    await page.goto('/transactions?add=manual-transaction');
    const empty = page.getByRole('dialog', { name: 'Add Manual transaction' });
    await expect(empty).toContainText('No Account takes a Manual transaction');
    await expect(empty.getByLabel('Description')).toHaveCount(0);
    await empty.getByRole('link', { name: 'Add Account' }).click();
    await expect(page).toHaveURL(/\/accounts\?add=account$/);
  } finally {
    await withServices((ctx) =>
      ctx.db.query('UPDATE account SET archived_at = NULL WHERE id = ANY($1::uuid[])', [archived]),
    );
  }
});
