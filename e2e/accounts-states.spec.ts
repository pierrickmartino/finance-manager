import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { accountDetail, accountListEntry, openNewAccountForm } from './support/accounts';
import { withServices } from './support/services';

/** The Accounts page's states: the New Account form's errors, the filters, the pending pane. */

async function seed(suffix: number): Promise<{ bankName: string; current: string; loan: string }> {
  const names = {
    bankName: `States Bank ${suffix}`,
    current: `States current ${suffix}`,
    loan: `States loan ${suffix}`,
  };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: names.bankName });
    // A second Bank, so the New Account form has a choice to ask for.
    await createBank(ctx, { name: `${names.bankName} other` });
    const base = {
      bankId: bank.id,
      currency: 'CHF',
      importFormat: null,
      openingDate: '2024-01-01',
    };
    await createAccount(ctx, {
      ...base,
      name: names.current,
      kind: 'current',
      openingBalanceMinor: 1,
    });
    await createAccount(ctx, { ...base, name: names.loan, kind: 'loan', openingBalanceMinor: -1 });
  });
  return names;
}

test('the New Account form asks for a Bank, and shows each error beside its field', async ({
  page,
}) => {
  const { bankName } = await seed(Date.now());
  const form = await openNewAccountForm(page);
  const bank = form.getByLabel('Bank');
  await expect(bank).toHaveValue('');

  // Empty: the browser's bubble stays away; the app's errors sit by their fields, focus on the first.
  await form.getByRole('button', { name: 'Add Account' }).click();
  await expect(bank).toHaveAttribute('aria-invalid', 'true');
  await expect(bank).toHaveAccessibleDescription('Choose the Bank this Account is at');
  await expect(bank).toBeFocused();
  const name = form.getByLabel('Account name');
  await expect(name).toHaveAccessibleDescription('Account name is required');

  // Fixing a field clears its error; the server's errors land by their fields too.
  await bank.selectOption({ label: bankName });
  await expect(bank).not.toHaveAttribute('aria-invalid', 'true');
  await name.fill(`States new ${Date.now()}`);
  const iban = form.getByLabel('IBAN');
  await iban.fill('CH6900235235123456011');
  const openingBalance = form.getByLabel('Opening balance');
  await openingBalance.fill('12x');
  await form.getByRole('button', { name: 'Add Account' }).click();
  // Every error in one go, focus on the first (the opening balance comes before the IBAN).
  await expect(openingBalance).toHaveAttribute('aria-invalid', 'true');
  await expect(iban).toHaveAttribute('aria-invalid', 'true');
  await expect(iban).toHaveAccessibleDescription(/check digits don't match/);
  await expect(openingBalance).toBeFocused();
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
});

test('the kind applies as soon as it is picked, keeping the date and the New Account form', async ({
  page,
}) => {
  const { current, loan } = await seed(Date.now());
  await page.goto('/accounts');
  await page
    .getByRole('form', { name: 'Balance date' })
    .getByLabel('Kind')
    .selectOption({ label: 'Loan' });
  await expect(page).toHaveURL(/\/accounts\?kind=loan$/);
  await expect(accountListEntry(page, loan)).toBeVisible();
  await expect(accountListEntry(page, current)).toHaveCount(0);

  // Today's date stays out of the URL; a chosen date and the New Account form stay in it.
  await page.goto('/accounts?account=new&date=2025-06-30');
  await page
    .getByRole('form', { name: 'Balance date' })
    .getByLabel('Kind')
    .selectOption({ label: 'Current' });
  await expect(page).toHaveURL(/\/accounts\?account=new&date=2025-06-30&kind=current$/);
  await expect(page.getByRole('region', { name: 'New Account' })).toBeVisible();
});

test('Show leaves today out of the URL', async ({ page }) => {
  await seed(Date.now());
  await page.goto('/accounts?date=2025-06-30');
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page).toHaveURL(/\/accounts$/);
  await page.getByRole('button', { name: 'Show balances' }).click();
  await expect(page).toHaveURL(/\/accounts$/);
});

test('a picked Account shows as selected at once, the pane held as pending until it arrives', async ({
  page,
}) => {
  const { current, loan } = await seed(Date.now());
  await page.goto('/accounts');
  await accountListEntry(page, current).click();
  await expect(accountDetail(page, current)).toBeVisible();

  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/accounts\?account=/, async (route) => {
    await held;
    await route.continue();
  });
  await accountListEntry(page, loan).click();
  await expect(accountListEntry(page, loan)).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('accounts-pending')).toHaveAttribute('aria-busy', 'true');
  release();
  await expect(accountDetail(page, loan)).toBeVisible();
  await expect(page.getByTestId('accounts-pending')).not.toHaveAttribute('aria-busy', 'true');
});

test('the warnings already on the page are status, not alerts', async ({ page }) => {
  await seed(Date.now());
  await page.goto('/accounts');
  await expect(page.getByRole('alert').filter({ hasText: 'FX rates are stale' })).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'FX rates are stale' })).toBeVisible();
});

test('an importing Account offers its file import from the pane; a manual one does not', async ({
  page,
}) => {
  const suffix = Date.now();
  const names = { camt: `States camt ${suffix}`, manual: `States manual ${suffix}` };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `States importing Bank ${suffix}` });
    const base = { bankId: bank.id, currency: 'CHF', kind: 'current' as const, openingDate: null };
    await createAccount(ctx, {
      ...base,
      name: names.camt,
      importFormat: 'camt053',
      openingBalanceMinor: 0,
    });
    await createAccount(ctx, {
      ...base,
      name: names.manual,
      importFormat: null,
      openingBalanceMinor: 0,
    });
  });
  await page.goto('/accounts');

  await accountListEntry(page, names.manual).click();
  await expect(
    accountDetail(page, names.manual).getByRole('link', { name: 'Import a file' }),
  ).toHaveCount(0);

  await accountListEntry(page, names.camt).click();
  await accountDetail(page, names.camt).getByRole('link', { name: 'Import a file' }).click();
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]{36}\?tab=manage#import-file$/);
  await expect(page.getByRole('heading', { name: 'Import a file' })).toBeVisible();
});
