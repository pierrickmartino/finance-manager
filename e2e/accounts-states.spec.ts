import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import type { ServiceContext } from '../src/server/services/context';
import {
  createHolder,
  createLifePolicy,
  deleteHolder,
  deleteLifePolicy,
  recordLifePolicyValue,
} from '../src/server/services/pension';
import {
  createRealEstate,
  deleteRealEstate,
  recordValuation,
} from '../src/server/services/real-estate';
import {
  accountDetail,
  accountListEntry,
  addAccountButton,
  addAccountDrawer,
  chooseOption,
  openAccountManage,
  openAccountSettings,
  openAddAccount,
} from './support/accounts';
import { withServices } from './support/services';

/** The Accounts page's states: the Add drawer, its errors, the filters, the pending pane. */

/**
 * Sets a table's rows aside (the E2E database is shared by the whole run), as
 * `setAsideTransactions` does; `restore` puts them back.
 */
async function setAside(table: 'bank' | 'account'): Promise<void> {
  await withServices((ctx) =>
    ctx.db.query(
      `BEGIN;
       ALTER TABLE ${table} RENAME TO ${table}_set_aside;
       CREATE TABLE ${table} (LIKE ${table}_set_aside INCLUDING ALL);
       COMMIT;`,
    ),
  );
}

async function restore(table: 'bank' | 'account'): Promise<void> {
  await withServices((ctx) =>
    ctx.db.query(
      `BEGIN;
       DROP TABLE ${table};
       ALTER TABLE ${table}_set_aside RENAME TO ${table};
       COMMIT;`,
    ),
  );
}

async function seed(suffix: number): Promise<{ bankName: string; current: string; loan: string }> {
  const names = {
    bankName: `States Bank ${suffix}`,
    current: `States current ${suffix}`,
    loan: `States loan ${suffix}`,
  };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: names.bankName });
    // A second Bank, so the Add drawer's Account form has a choice to ask for.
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

test('the Add drawer asks for a Bank, and shows each error beside its field', async ({ page }) => {
  const { bankName } = await seed(Date.now());
  const drawer = await openAddAccount(page);
  const bank = drawer.getByLabel('Bank');
  await expect(bank).toHaveText('Choose a Bank…');

  // Empty: the browser's bubble stays away; the app's errors sit by their fields, focus on the first.
  await drawer.getByRole('button', { name: 'Add Account' }).click();
  await expect(bank).toHaveAttribute('aria-invalid', 'true');
  await expect(bank).toHaveAccessibleDescription('Choose the Bank this Account is at');
  await expect(bank).toBeFocused();
  const name = drawer.getByLabel('Account name');
  await expect(name).toHaveAccessibleDescription('Account name is required');

  // Fixing a field clears its error; the server's errors land by their fields too.
  await chooseOption(bank, bankName);
  await expect(bank).not.toHaveAttribute('aria-invalid', 'true');
  await name.fill(`States new ${Date.now()}`);
  const iban = drawer.getByLabel('IBAN');
  await iban.fill('CH6900235235123456011');
  const openingBalance = drawer.getByLabel('Opening balance');
  await openingBalance.fill('12x');
  await drawer.getByRole('button', { name: 'Add Account' }).click();
  // Every error in one go, focus on the first (the opening balance comes before the IBAN).
  await expect(openingBalance).toHaveAttribute('aria-invalid', 'true');
  await expect(iban).toHaveAttribute('aria-invalid', 'true');
  await expect(iban).toHaveAccessibleDescription(/check digits don't match/);
  await expect(openingBalance).toBeFocused();
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await expect(drawer).toBeVisible();
});

test("Add Account opens the drawer keeping the date and kind, its kind starting as the list's", async ({
  page,
}) => {
  await seed(Date.now());
  await page.goto('/accounts?date=2025-06-30&kind=loan');

  const title = (await page.getByRole('heading', { name: 'Accounts', level: 1 }).boundingBox())!;
  const button = (await addAccountButton(page).boundingBox())!;
  expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);

  await addAccountButton(page).click();
  await expect(page).toHaveURL(/\/accounts\?date=2025-06-30&kind=loan&add=account$/);
  const drawer = addAccountDrawer(page);
  await expect(drawer.getByLabel('Kind')).toHaveText('Loan');

  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/accounts\?date=2025-06-30&kind=loan$/);
  await expect(addAccountButton(page)).toBeFocused();
});

test('creates an Account from the Add drawer, announces it, selects it and focuses its pane', async ({
  page,
}) => {
  const { bankName } = await seed(Date.now());
  const name = `States created ${Date.now()}`;
  await page.goto('/accounts?date=2025-06-30');

  await addAccountButton(page).click();
  const drawer = addAccountDrawer(page);
  await chooseOption(drawer.getByLabel('Bank'), bankName);
  await drawer.getByLabel('Account name').fill(name);
  await chooseOption(drawer.getByLabel('Kind'), 'Savings');
  await chooseOption(drawer.getByLabel('Import format'), 'UBS CSV');
  await drawer.getByRole('button', { name: 'Add Account' }).click();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: `Account ${name} added.` })).toHaveCount(
    1,
  );
  await expect(page).toHaveURL(/\/accounts\?date=2025-06-30&account=[0-9a-f-]{36}$/);
  await expect(accountListEntry(page, name)).toHaveAttribute('aria-current', 'true');
  await expect(accountDetail(page, name).getByRole('heading', { name, level: 2 })).toBeFocused();
});

test('a link opens the Add drawer directly; a started form asks before it closes', async ({
  page,
}) => {
  await seed(Date.now());
  await page.goto('/accounts?kind=current&add=account');
  const drawer = addAccountDrawer(page);
  await expect(drawer.getByLabel('Kind')).toHaveText('Current');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/accounts\?kind=current$/);

  await addAccountButton(page).click();
  await chooseOption(drawer.getByLabel('Kind'), 'Savings');
  const asked: string[] = [];
  page.once('dialog', (dialog) => {
    asked.push(dialog.message());
    return dialog.dismiss();
  });
  await page.keyboard.press('Escape');
  await expect.poll(() => asked).toEqual(['Discard unsaved changes?']);
  await expect(drawer.getByLabel('Kind')).toHaveText('Savings');

  page.once('dialog', (dialog) => dialog.accept());
  await page.goBack();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/accounts\?kind=current$/);
});

test('the kind applies as soon as it is picked, keeping the date and the Add drawer', async ({
  page,
}) => {
  const { current, loan } = await seed(Date.now());
  await page.goto('/accounts');
  await chooseOption(page.getByRole('form', { name: 'Balance date' }).getByLabel('Kind'), 'Loan');
  await expect(page).toHaveURL(/\/accounts\?kind=loan$/);
  await expect(accountListEntry(page, loan)).toBeVisible();
  await expect(accountListEntry(page, current)).toHaveCount(0);

  // Today's date stays out of the URL; a chosen date stays in it.
  await page.goto('/accounts?date=2025-06-30');
  await chooseOption(
    page.getByRole('form', { name: 'Balance date' }).getByLabel('Kind'),
    'Current',
  );
  await expect(page).toHaveURL(/\/accounts\?date=2025-06-30&kind=current$/);
});

test('with no Bank yet, the drawer says so and links to add one', async ({ page }) => {
  await seed(Date.now());
  await setAside('bank');
  try {
    await page.goto('/accounts?add=account');
    const drawer = addAccountDrawer(page);
    await expect(drawer.getByText('An Account is held at a Bank')).toBeVisible();
    await expect(drawer.getByLabel('Account name')).toHaveCount(0);
    await expect(drawer.getByRole('button', { name: 'Add Account' })).toHaveCount(0);
    await expect(drawer.getByRole('link', { name: 'Add a Bank' })).toHaveAttribute(
      'href',
      '/banks?add=bank',
    );
  } finally {
    await restore('bank');
  }
});

test('with no Account yet, the page says so beside Add Account and opens no form', async ({
  page,
}) => {
  await seed(Date.now());
  await setAside('account');
  try {
    await page.goto('/accounts');
    await expect(page.getByText('No Accounts yet.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByLabel('Account name')).toHaveCount(0);

    await addAccountButton(page).click();
    await expect(addAccountDrawer(page).getByLabel('Account name')).toBeVisible();
  } finally {
    await restore('account');
  }
});

test('with no Account yet, the Real Estate and Life policies Net worth counts are listed with their total', async ({
  page,
}) => {
  const suffix = Date.now();
  await seed(suffix);
  const names = { holder: `Holder ${suffix}`, policy: `Policy ${suffix}`, home: `Home ${suffix}` };
  const removeSeeded = await withServices(async (ctx) => {
    const holder = await createHolder(ctx, { name: names.holder });
    const policy = await createLifePolicy(ctx, {
      name: names.policy,
      holderId: holder.id,
      isTiedTo3a: false,
    });
    await recordLifePolicyValue(ctx, policy.id, { date: '2024-01-01', amountMinor: 21_500_00 });
    const home = await createRealEstate(ctx, { name: names.home });
    await recordValuation(ctx, home.id, { date: '2024-06-01', amountMinor: 400_000_00 });
    return async (services: ServiceContext) => {
      await deleteLifePolicy(services, policy.id);
      await deleteHolder(services, holder.id);
      await deleteRealEstate(services, home.id);
    };
  });
  await setAside('account');
  const total = page.getByRole('group', { name: 'Net worth' });
  const policy = page
    .getByRole('region', { name: 'Life policies' })
    .getByRole('link', { name: names.policy });
  try {
    await page.goto('/accounts');
    await expect(policy).toContainText("CHF 21'500.00");
    await expect(
      page.getByRole('region', { name: 'Real Estate' }).getByRole('link', { name: names.home }),
    ).toContainText("CHF 400'000");
    await expect(total).toContainText("CHF 421'500.00");
    await expect(total).toContainText('Today');

    // On another date too, before the house's first Valuation
    await page.goto('/accounts?date=2024-03-31');
    await expect(total).toContainText("CHF 21'500.00");

    // The first Account can still be added
    await expect(page.getByText('No Accounts yet.')).toBeVisible();
    await addAccountButton(page).click();
    await expect(addAccountDrawer(page).getByLabel('Account name')).toBeVisible();

    // Narrowed to one kind they are left out, with a way back
    await page.goto('/accounts?kind=3a');
    await expect(page.getByText('No Accounts yet.')).toBeVisible();
    await expect(policy).toHaveCount(0);
    await page.getByRole('link', { name: 'Show every kind' }).click();
    await expect(policy).toBeVisible();
  } finally {
    await restore('account');
    await withServices(removeSeeded);
  }
});

test("editing an Account's settings uses the same fields as the Add drawer", async ({ page }) => {
  const { current } = await seed(Date.now());
  await page.goto('/accounts');
  await openAccountManage(page, current);
  await openAccountSettings(page);

  await expect(page.getByLabel('Kind')).toHaveText('Current');
  await chooseOption(page.getByLabel('Kind'), 'Savings');
  await chooseOption(page.getByLabel('Import format'), 'UBS CSV');
  const saved = page.waitForResponse((response) => response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save' }).click();
  await saved;

  await page.reload();
  await openAccountSettings(page);
  await expect(page.getByLabel('Kind')).toHaveText('Savings');
  await expect(page.getByLabel('Import format')).toHaveText('UBS CSV');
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
