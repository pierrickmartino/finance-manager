import { expect, test, type Page } from '@playwright/test';
import {
  accountListEntry,
  chooseOption,
  openAccountManage,
  openAccountPage,
  openAccountSettings,
  openAddAccount,
} from './support/accounts';

async function createBank(page: Page, name: string): Promise<void> {
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(name);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: name }),
  ).toBeVisible();
}

function zurichDate(offsetDays: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(
    new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000),
  );
}

test('creates, edits and archives an Account, then finds each change in History', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: use names no other test creates.
  const suffix = Date.now();
  const bankName = `BCGE ${suffix}`;
  const accountName = `Savings ${suffix}`;
  const renamed = `Joint savings ${suffix}`;
  await createBank(page, bankName);

  // Create
  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), bankName);
  await form.getByLabel('Account name').fill(accountName);
  await chooseOption(form.getByLabel('Kind'), 'Savings');
  await chooseOption(form.getByLabel('Import format'), 'BCGE CAMT.053');
  await form.getByLabel('Opening balance').fill("1'234.50");
  await form.getByLabel('Opening date (optional)', { exact: true }).fill('2021-01-01');
  await form.getByRole('button', { name: 'Add Account' }).click();

  // The new Account is marked right away
  const entry = accountListEntry(page, accountName);
  await expect(entry).toContainText("CHF 1'234.50");
  await expect(entry).toHaveAttribute('aria-current', 'true');

  // A rejected edit keeps what was typed and explains why
  await openAccountManage(page, accountName);
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();
  await openAccountSettings(page);
  await page.getByLabel('Opening balance').fill('12x');
  await page.getByRole('button', { name: 'Save' }).click();
  // Beside the field, which takes the focus and reads it
  const openingBalance = page.getByLabel('Opening balance');
  await expect(openingBalance).toHaveAttribute('aria-invalid', 'true');
  await expect(openingBalance).toHaveAccessibleDescription(
    /Opening balance "12x" is not an amount/,
  );
  await expect(openingBalance).toBeFocused();
  await expect(openingBalance).toHaveValue('12x');

  // Edit
  await page.getByLabel('Opening balance').fill("1'234.50");
  await page.getByLabel('Account name').fill(renamed);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: renamed })).toBeVisible();

  // Archive
  const settings = await openAccountSettings(page);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Archive Account' }).click();
  await expect(page.getByText(/Archived on/)).toBeVisible();
  await expect(settings).toBeHidden();

  await page.goto('/accounts');
  await expect(accountListEntry(page, renamed)).toContainText('(archived)');

  // History, filtered to this Account
  await openAccountPage(page, renamed);
  await page.getByRole('link', { name: 'History of this Account' }).click();
  const entries = page.getByRole('table', { name: 'History entries' });
  const historyRows = entries.locator('tbody tr');
  await expect(historyRows.filter({ hasText: 'archivedAt' })).toHaveCount(1);
  await expect(historyRows.filter({ hasText: 'importFormat' })).toContainText('camt053');
  await expect(historyRows.filter({ hasText: 'openingBalanceMinor' })).toContainText("1'234.50");
  // Every row is this Account: creation fields, the rename and the archive.
  await expect(historyRows.filter({ hasNotText: 'account' })).toHaveCount(0);

  // Filter by the Batch of the rename: only that change
  await historyRows
    .filter({ hasText: renamed })
    .getByRole('link', { name: /^[0-9a-f]{8}$/ })
    .click();
  await expect(page).toHaveURL(/batchId=/);
  await expect(historyRows).toHaveCount(1);
  await expect(historyRows.first()).toContainText(accountName);
  await expect(historyRows.first()).toContainText(renamed);

  // Filter by actor and by date through the form
  await historyRows.first().getByRole('link', { name: 'account', exact: true }).click();
  await expect(page).toHaveURL(/entityId=/);
  const filters = page.getByRole('form', { name: 'Filter History' });
  await chooseOption(filters.getByLabel('Actor'), 'rule');
  await filters.getByRole('button', { name: 'Filter' }).click();
  await expect(page.getByText('No History entries match.')).toBeVisible();

  await chooseOption(filters.getByLabel('Actor'), 'manual');
  await filters.getByLabel('From', { exact: true }).fill(zurichDate(1));
  await filters.getByRole('button', { name: 'Filter' }).click();
  await expect(page.getByText('No History entries match.')).toBeVisible();

  await filters.getByLabel('From', { exact: true }).fill(zurichDate(0));
  await filters.getByLabel('To', { exact: true }).fill(zurichDate(0));
  await filters.getByRole('button', { name: 'Filter' }).click();
  await expect(historyRows.filter({ hasText: 'archivedAt' })).toHaveCount(1);
  await expect(page).toHaveURL(/actorType=manual/);
});

test('an unreadable opening date is refused, never saved as no date', async ({ page }) => {
  const suffix = Date.now();
  const bankName = `Cler ${suffix}`;
  await createBank(page, bankName);
  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), bankName);
  await form.getByLabel('Account name').fill(`Typo ${suffix}`);
  await chooseOption(form.getByLabel('Kind'), 'Savings');
  await form.getByLabel('Opening balance').fill('0');
  await form.getByLabel('Opening date (optional)', { exact: true }).fill('31.13.2021');
  await form.getByRole('button', { name: 'Add Account' }).click();

  // The drawer stays open on the mistake rather than creating an Account with no opening date
  await expect(form).toBeVisible();
  await expect(form).toContainText('Opening date must be a date');
  await expect(accountListEntry(page, `Typo ${suffix}`)).toHaveCount(0);
});

test('a date picked on the calendar counts as an unsaved change', async ({ page }) => {
  const form = await openAddAccount(page);
  await form.getByRole('button', { name: /on a calendar$/ }).click();
  const calendar = page.getByRole('dialog', { name: /on a calendar$/ });
  await calendar.locator('[role="gridcell"]:not([data-outside]) button').first().click();
  await expect(calendar).toBeHidden();

  const asked: string[] = [];
  page.once('dialog', (dialog) => {
    asked.push(dialog.message());
    return dialog.dismiss();
  });
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => asked).toEqual(['Discard unsaved changes?']);
  await expect(form).toBeVisible();
});
