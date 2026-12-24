import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  chooseOption,
  openAccountManage,
  openAccountSettings,
  openAddAccount,
} from './support/accounts';
import { addManualTransaction } from './support/manual-transactions';

const CLER_EXPORT = path.join(
  import.meta.dirname,
  '../test/fixtures/import/cler/20251120_0915_mouvements.csv',
);

/** What was typed for four of the export's seven rows: the rent a day late, the rest on the day. */
const TYPED = [
  { date: '2025-10-01', amount: '1500.00', description: 'Salary typed' },
  { date: '2025-10-12', amount: '-12.50', description: 'First coffee typed' },
  { date: '2025-10-12', amount: '-12.50', description: 'Second coffee typed' },
  { date: '2025-10-13', amount: '-1350.00', description: 'Rent typed' },
] as const;

async function previewClerExport(page: Page): Promise<void> {
  await page.getByLabel('Bank file (Cler CSV)').setInputFiles(CLER_EXPORT);
  await page.getByRole('button', { name: 'Preview import' }).click();
  await expect(page.getByRole('table', { name: 'Entries' })).toBeVisible();
}

/** A Bank and an Account of that name, kept by hand, open on its Manage tab. */
async function addClerAccount(page: Page, name: string): Promise<void> {
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(name);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: name }),
  ).toBeVisible();
  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), name);
  await form.getByLabel('Account name').fill(name);
  await form.getByLabel('Opening balance').fill('0.00');
  await form.getByLabel('Opening date (optional)', { exact: true }).fill('2025-10-01');
  await form.getByRole('button', { name: 'Add Account' }).click();
  await openAccountManage(page, name);
}

test('an Account kept by hand gains the Cler CSV format, imports with links, and re-imports with nothing new', async ({
  page,
}) => {
  // Shared E2E database: unique names
  const name = `Cler ${Date.now()}`;
  await addClerAccount(page, name);
  for (const entry of TYPED) await addManualTransaction(page, entry);

  // The Account gains the format although it has Transactions
  await openAccountSettings(page);
  await chooseOption(page.getByLabel('Import format'), 'Cler CSV');
  await page.getByRole('button', { name: 'Save' }).click();
  await previewClerExport(page);

  const salary = page.getByRole('group', { name: /Employeur Exemple SA/ });
  const coffees = page.getByRole('group', { name: /Achat TWINT/ });
  const rent = page.getByRole('group', { name: /Dauerauftrag/ });
  const linkTo = (description: string) => ({ name: new RegExp(`^Link to ${description}`) });
  await expect(page.getByRole('group').getByRole('radio', { checked: true })).toHaveCount(0);

  // One click links every row typed on the bank's date, each to its own Manual transaction
  await page.getByRole('button', { name: 'Link every match with the same date (3)' }).click();
  await expect(salary.getByRole('radio', linkTo('Salary typed'))).toBeChecked();
  await expect(coffees).toHaveCount(2);
  for (const typed of ['First coffee typed', 'Second coffee typed']) {
    await expect(
      coffees.getByRole('radio', { ...linkTo(typed), checked: true }),
      `${typed} is linked to one row`,
    ).toHaveCount(1);
  }
  // The rent was typed for another date: it is left to decide
  await expect(rent.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(
    page.getByText(/^1 row that may be a Manual transaction still/).first(),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Link every match/ })).toBeDisabled();

  // A choice the button made can be changed, and changed back
  await salary.getByRole('radio', { name: 'Add as new' }).check();
  await rent.getByRole('radio', linkTo('Rent typed')).check();
  await expect(page.getByRole('button', { name: 'Commit import (4 new, 3 linked)' })).toBeVisible();
  await salary.getByRole('radio', linkTo('Salary typed')).check();
  await expect(page.getByText('Reconciled: the balances in the file add up.')).toBeVisible();
  await page.getByRole('button', { name: 'Commit import (3 new, 4 linked)' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('Balance CHF 320.00')).toBeVisible();

  // The same export again: every row is known, the linked ones included
  await previewClerExport(page);
  const known = page
    .getByRole('table', { name: 'Entries' })
    .getByRole('row')
    .filter({ hasText: 'Already imported' });
  await expect(known).toHaveCount(7);
  await page.getByRole('button', { name: 'Commit import (0 new)' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('Balance CHF 320.00')).toBeVisible();
});

test('a preview made before the Import format changed says to upload the file again', async ({
  page,
}) => {
  const name = `Cler stale ${Date.now()}`;
  await addClerAccount(page, name);
  await openAccountSettings(page);
  await chooseOption(page.getByLabel('Import format'), 'Cler CSV');
  await page.getByRole('button', { name: 'Save' }).click();
  await previewClerExport(page);
  const preview = page.url();

  await page.getByRole('link', { name: `Back to ${name}` }).click();
  await openAccountSettings(page);
  await chooseOption(page.getByLabel('Import format'), 'UBS CSV');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByLabel('Bank file (UBS CSV)')).toBeVisible();
  await page.goto(preview);

  await expect(page.getByText(/Import format has changed since this preview was made/)).toHaveText(
    /Upload the file again/,
  );
  await expect(page.getByRole('button', { name: /^Commit import/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Go to the Account' }).click();
  await expect(page.getByLabel('Bank file (UBS CSV)')).toBeVisible();
});
