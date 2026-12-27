import { expect, test, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { recordBalanceSnapshot } from '../src/server/services/balance-snapshots';
import { createBank } from '../src/server/services/banks';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { swissToday } from '../src/lib/dates';
import { openAccountSettings, openTile } from './support/accounts';
import { openAccountAdd } from './support/manual-transactions';
import { withServices } from './support/services';
import { PHONE, transactionDrawer } from './support/transactions';

/** An Account's page: what it reports leads to where it is fixed, by keyboard and on a phone too. */

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

interface SeedOptions {
  importFormat?: 'ubs_csv' | null;
  /** How many Manual transactions of -10 to add today. */
  transactions?: number;
}

/** A Bank and an Account of a name no other test uses, opening with CHF 1'000. */
async function seedAccount(
  label: string,
  { importFormat = null, transactions = 0 }: SeedOptions = {},
): Promise<{ id: string; name: string; path: string }> {
  const name = `${label} ${Date.now()}`;
  const id = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `${name} bank` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name,
      currency: 'CHF',
      kind: 'current',
      importFormat,
      openingBalanceMinor: 1_000_00,
      openingDate: '2025-01-01',
    });
    for (let index = 0; index < transactions; index += 1) {
      await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: swissToday(),
        amountMinor: -10_00,
        description: `Purchase ${index + 1}`,
      });
    }
    return account.id;
  });
  seededIds = [...seededIds, id];
  return { id, name, path: `/accounts/${id}` };
}

/** The Accounts seeded by the running test. */
let seededIds: string[] = [];

// The run shares one database, and later specs read its totals, dates and warnings.
test.afterEach(async () => {
  const ids = seededIds;
  seededIds = [];
  await withServices(async (ctx) => {
    await ctx.db.query('DELETE FROM balance_snapshot WHERE account_id = ANY($1::uuid[])', [ids]);
    await ctx.db.query('DELETE FROM "transaction" WHERE account_id = ANY($1::uuid[])', [ids]);
    await ctx.db.query('DELETE FROM account WHERE id = ANY($1::uuid[])', [ids]);
  });
});

const ledger = (page: Page) => page.getByRole('table', { name: 'Ledger' });

test('the Add drawer takes the keyboard, from the Add button and from a link', async ({ page }) => {
  const { path } = await seedAccount('Focus', { transactions: 1 });
  await page.goto(path);
  await page.getByRole('button', { name: 'Add', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Add Manual transaction' });
  const amount = drawer.getByLabel('Amount (CHF)');
  await expect(amount).toBeFocused();

  // Tab stays inside, all the way round
  for (let press = 0; press < 12; press += 1) {
    await page.keyboard.press('Tab');
    await expect(drawer.locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeFocused();

  await page.goto(`${path}?add=balance-snapshot`);
  await expect(page.getByLabel('Snapshot date', { exact: true })).toBeFocused();
});

test('an unsigned amount is money out, a typed plus money in', async ({ page }) => {
  const { path } = await seedAccount('Direction');
  await page.goto(path);
  const drawer = await openAccountAdd(page, 'Manual transaction');
  const amount = drawer.getByLabel('Amount (CHF)');
  await amount.fill('+5');
  await expect(drawer.getByRole('radio', { name: 'Money in' })).toBeChecked();
  await amount.fill('-5');
  await expect(drawer.getByRole('radio', { name: 'Money out' })).toBeChecked();
  await amount.fill('45.20');
  await drawer.getByLabel('Description').fill('Groceries');
  await drawer.getByRole('button', { name: 'Add Manual transaction' }).click();
  await expect(drawer).toHaveCount(0);
  await openTile(page, 'Ledger');
  await expect(ledger(page).getByRole('row', { name: /Groceries/ })).toContainText('-45.20');
});

test('an empty Ledger opens what fills it', async ({ page }) => {
  const { path } = await seedAccount('Empty', { importFormat: 'ubs_csv' });
  await page.goto(path);
  const empty = page.getByRole('region', { name: 'Ledger' });
  await empty.getByRole('link', { name: 'Add a Balance snapshot' }).click();
  await expect(page.getByRole('dialog', { name: 'Add Balance snapshot' })).toBeVisible();
  await page.goto(path);
  await empty.getByRole('link', { name: 'Add a Manual transaction' }).click();
  await expect(page.getByRole('dialog', { name: 'Add Manual transaction' })).toBeVisible();
  await page.goto(path);
  await empty.getByRole('link', { name: 'Import a file' }).click();
  await expect(page.getByRole('heading', { name: 'Import a file' })).toBeInViewport();
});

test('a mismatch leads to its row, and to the snapshot to correct', async ({ page }) => {
  const { id, path } = await seedAccount('Mismatch', { transactions: 1 });
  await withServices(async (ctx) => {
    await recordBalanceSnapshot(ctx, { accountId: id, date: '2025-02-28', balanceMinor: 1_000_00 });
    await recordBalanceSnapshot(ctx, { accountId: id, date: '2025-03-31', balanceMinor: 900_00 });
  });
  await page.goto(path);
  // It opens on a Period after the mismatch: the tile tells of it all the same
  const checks = page.getByRole('region', { name: 'Statement balances' });
  await expect(checks).toContainText('1 Balance snapshot differs outside this Period.');
  await openTile(page, 'Statement balances');
  const notice = page.getByRole('status').filter({ hasText: 'differs from the computed balance' });
  await expect(notice).toContainText('The balances last agreed on 28.02.2025');
  await notice.getByRole('link', { name: 'See the Ledger around 31.03.2025' }).click();
  await expect(page).toHaveURL(/#snapshot-2025-03-31$/);
  await expect(ledger(page).getByRole('row', { name: /Differs by CHF 100\.00/ })).toBeInViewport();

  await page.keyboard.press('Escape');
  await openTile(page, 'Statement balances');
  await notice.getByRole('link', { name: 'Balance snapshots' }).click();
  const snapshots = page.getByRole('region', { name: 'Balance snapshots' });
  const dialog = page.waitForEvent('dialog');
  const removal = snapshots
    .getByRole('button', { name: 'Delete Balance snapshot of 31.03.2025' })
    .click();
  const asked = await dialog;
  expect(asked.message()).toBe('Delete the Balance snapshot of 31.03.2025, CHF 900.00?');
  await asked.accept();
  await removal;
  await expect(notice).toHaveCount(0);
});

test('a long Ledger keeps its heads in view, jumps to the latest and opens a row anywhere', async ({
  page,
}) => {
  const { path } = await seedAccount('Long', { transactions: 30 });
  await page.goto(path);
  await openTile(page, 'Ledger');
  await page.getByRole('link', { name: 'Go to latest' }).click();
  await expect(ledger(page).getByRole('row', { name: /Closing balance/ })).toBeInViewport();
  await expect(ledger(page).getByRole('columnheader', { name: 'Money out' })).toBeInViewport();

  // The balance's end of the row, away from the Transaction's name
  const row = (await ledger(page)
    .getByRole('row', { name: /Purchase 30/ })
    .boundingBox())!;
  await page.mouse.click(row.x + row.width - 20, row.y + row.height / 2);
  await expect(transactionDrawer(page)).toBeVisible();
  await expect(page).toHaveURL(/[?&]selected=/);
});

test('Manage lists the latest Manual transactions, every one on request; Edit opens the settings over either tab', async ({
  page,
}) => {
  const { path } = await seedAccount('Manage', { transactions: 12 });
  await page.goto(`${path}?tab=manage`);
  const section = page.getByRole('region', { name: 'Manual transactions' });
  await expect(section.locator('tbody tr')).toHaveCount(10);
  await expect(section.locator('tbody tr').first()).toContainText('Purchase 12');
  await section.getByRole('link', { name: 'Show all 12 Manual transactions' }).click();
  await expect(section.locator('tbody tr')).toHaveCount(12);

  for (const url of [`${path}?tab=manage`, path]) {
    await page.goto(url);
    const drawer = await openAccountSettings(page);
    await expect(drawer.getByLabel('Bank')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('link', { name: /^Edit Manage/ })).toBeFocused();
    expect(new URL(page.url()).search).toBe(new URL(url, page.url()).search);
  }
});

test('a phone shows every button whole', async ({ page }) => {
  const { id, path } = await seedAccount('Phone', { transactions: 1 });
  await withServices((ctx) =>
    recordBalanceSnapshot(ctx, { accountId: id, date: '2025-03-31', balanceMinor: 900_00 }),
  );
  await page.setViewportSize({ width: 320, height: PHONE.height });
  await page.goto(`${path}?tab=manage`);
  const table = page.getByRole('table', { name: 'Balance snapshots' });
  const overflow = await table.evaluate(
    (element) => element.parentElement!.scrollWidth - element.parentElement!.clientWidth,
  );
  expect(overflow).toBe(0);

  await page.goto(`${path}?add=manual-transaction`);
  const drawer = page.getByRole('dialog', { name: 'Add Manual transaction' });
  for (const name of ['Cancel', 'Add and add another', 'Add Manual transaction']) {
    await expect(drawer.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
});

test('the tabs stand at one height on the Ledger and on Manage', async ({ page }) => {
  const { path } = await seedAccount('Still tabs');
  const top = async (tab: string) => {
    await page.goto(`${path}?tab=${tab}`);
    const tabs = page.getByRole('navigation', { name: 'Account' });
    return Math.round((await tabs.boundingBox())!.y);
  };
  expect(await top('manage')).toBe(await top('ledger'));
});

test('the tab names the Account, and a missing one leads back to Accounts', async ({ page }) => {
  const { name, path } = await seedAccount('Titled');
  await page.goto(path);
  await expect(page).toHaveTitle(`${name} · Finance Manager`);
  await page.goto(`/accounts/${MISSING_ID}`);
  await expect(page).toHaveTitle('Not found · Finance Manager');
  await page.getByRole('link', { name: 'Go to Accounts' }).click();
  await expect(page).toHaveURL(/\/accounts$/);
});
