import { expect, test, type Locator, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import {
  createHolder,
  createPensionAsset,
  deletePensionAsset,
  recordPensionAssetValue,
} from '../src/server/services/pension';
import { chooseOption, openAccountSettings } from './support/accounts';
import { addDrawer, openAddFromMenu } from './support/add-drawer';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** Saves the Account's settings and waits for the answer, so leaving the page loses nothing. */
async function saveSettings(page: Page): Promise<void> {
  const answered = page.waitForResponse((response) => response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save' }).click();
  await (await answered).finished();
}

/** Opens one Holder's Edit drawer from its card on the Pension page. */
async function editHolder(page: Page, holder: string): Promise<Locator> {
  await page.getByRole('link', { name: `Edit ${holder}` }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit Holder' });
  await expect(drawer.getByLabel('Holder name')).toHaveValue(holder);
  return drawer;
}

test('adds a Holder, names it on a 3a Account and sees that Account in its total', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: use names no other test creates.
  const suffix = Date.now();
  const holder = `Anna ${suffix}`;
  const accountName = `Pillar ${suffix}`;

  // From the Accounts page, whatever it lists: the Pension page has no navigation item
  await page.goto('/accounts');
  await page.getByRole('link', { name: 'Pension' }).click();
  await expect(page).toHaveURL(/\/accounts\/pension$/);
  await expect(page.getByRole('heading', { name: 'Pension', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Switch page' }).click();
  const pages = page.getByRole('navigation', { name: 'Main' });
  await expect(pages.getByRole('link', { name: 'Accounts' })).toBeVisible();
  await expect(pages.getByRole('link', { name: 'Pension' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // The first Holder, from the Add button
  const drawer = await openAddFromMenu(page, 'Holder');
  await drawer.getByLabel('Holder name').fill(holder);
  await drawer.getByRole('button', { name: 'Add Holder' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('region', { name: holder })).toContainText('Total CHF 0');

  const account = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `VIAC ${suffix}` });
    return createAccount(ctx, {
      bankId: bank.id,
      name: accountName,
      currency: 'CHF',
      kind: '3a',
      openingBalanceMinor: 12_345_67,
    });
  });

  // Named by none yet, then by the Holder, chosen in the Account's settings
  await page.reload();
  const noHolder = page.getByRole('region', { name: 'No holder' });
  await noHolder.getByRole('link', { name: accountName }).click();
  await expect(page.getByRole('heading', { name: accountName, level: 1 })).toBeVisible();
  await page.goto(`/accounts/${account.id}?tab=manage`);
  await openAccountSettings(page);
  await chooseOption(page.getByLabel('Holder (optional)'), holder);
  await saveSettings(page);
  await expect(page.getByLabel('Holder (optional)')).toHaveText(holder);

  await page.goto('/accounts/pension');
  const section = page.getByRole('region', { name: holder });
  await expect(section.getByRole('link', { name: accountName })).toContainText("CHF 12'345.67");
  await expect(section).toContainText("Total CHF 12'346");
  expect((await textContrastFailures(page)).failures).toEqual([]);

  // Kept while the Account names it, saying why
  page.on('dialog', (dialog) => dialog.accept());
  const editing = await editHolder(page, holder);
  await editing.getByRole('button', { name: 'Delete Holder' }).click();
  await expect(editing.getByRole('alert')).toContainText(accountName);

  // Narrowed to one kind, the Accounts page leaves the link out
  await page.goto('/accounts');
  await expect(page.getByRole('link', { name: 'Pension' })).toBeVisible();
  await page.goto('/accounts?kind=3a');
  await expect(page.getByRole('heading', { name: 'Accounts', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pension' })).toHaveCount(0);

  // Another kind has no Holder: the field goes, and saving clears it
  await page.goto(`/accounts/${account.id}?tab=manage`);
  await openAccountSettings(page);
  await chooseOption(page.getByLabel('Kind'), 'Savings');
  await expect(page.getByLabel('Holder (optional)')).toHaveCount(0);
  await saveSettings(page);
  await expect(page.getByLabel('Kind')).toHaveText('Savings');
  await page.goto('/accounts/pension');
  await expect(section).toContainText('Total CHF 0');

  // Then it can go
  await (await editHolder(page, holder)).getByRole('button', { name: 'Delete Holder' }).click();
  await expect(section).toHaveCount(0);
  await expect(page).toHaveURL(/\/accounts\/pension$/);
  // Nothing of the drawer is left over the page
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Add Holder' })).toBeVisible();
});

test('adds a Holder and a Pension asset with a value, then sees Net worth including pension', async ({
  page,
}) => {
  const suffix = Date.now();
  const holder = `Lena ${suffix}`;
  const name = `Provident ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Bank ${suffix}` });
    await createAccount(ctx, {
      bankId: bank.id,
      name: `Everyday ${suffix}`,
      currency: 'CHF',
      kind: 'current',
      openingBalanceMinor: 1_000_00,
    });
  });

  await page.goto('/accounts/pension');
  const holderDrawer = await openAddFromMenu(page, 'Holder');
  await holderDrawer.getByLabel('Holder name').fill(holder);
  await holderDrawer.getByRole('button', { name: 'Add Holder' }).click();
  await expect(holderDrawer).toBeHidden();
  const assetDrawer = await openAddFromMenu(page, 'Pension asset');
  await assetDrawer.getByLabel('Pension asset name').fill(name);
  await chooseOption(assetDrawer.getByLabel('Holder'), holder);
  await assetDrawer.getByRole('button', { name: 'Add Pension asset' }).click();
  await expect(assetDrawer).toBeHidden();
  const section = page.getByRole('region', { name: holder });
  await section.getByRole('link', { name }).click();
  await page.getByRole('link', { name: 'Add value' }).click();
  const valueDrawer = addDrawer(page, 'value');
  await valueDrawer.getByLabel('Date', { exact: true }).fill('2025-12-31');
  await valueDrawer.getByLabel('Value (CHF)').fill('250000');
  await valueDrawer.getByRole('button', { name: 'Add value' }).click();
  await expect(valueDrawer).toBeHidden();

  // On the Pension page: the asset under its Holder, and the figure it counts in
  await page.goto('/accounts/pension');
  await expect(section).toContainText("Total CHF 250'000");
  const figure = page.getByRole('group', { name: 'Net worth including pension' });
  const amount = /CHF -?[\d']+/;
  await expect(figure).toContainText(amount);
  const stated = (await figure.textContent())!.match(amount)![0];
  expect((await textContrastFailures(page)).failures).toEqual([]);

  // The same figure on the Accounts page, whose rows leave the Pension asset out
  await page.goto('/accounts');
  const line = page.getByRole('link', { name: /^Net worth including pension/ });
  await expect(line).toContainText(stated);
  await expect(page.getByText(name)).toHaveCount(0);
  expect((await textContrastFailures(page)).failures).toEqual([]);

  // On another date the figure is still today's, and says so
  await page.goto('/accounts?date=2025-06-30');
  await expect(line).toContainText(`today ${stated}`);
  await line.click();
  await expect(page).toHaveURL(/\/accounts\/pension$/);

  // And on the Account balances Card, in full below Net worth
  await page.goto('/analytics');
  const row = page
    .getByRole('region', { name: 'Account balances in CHF' })
    .getByRole('link', { name: /^Net worth including pension/ });
  await expect(row).toHaveAttribute('href', '/accounts/pension');
  await expect(row).toContainText(/CHF/);
});

test('adds a Pension asset, enters its values and closes it with a final zero', async ({
  page,
}) => {
  const suffix = Date.now();
  const holder = `Paul ${suffix}`;
  const name = `Fund ${suffix}`;
  await withServices((ctx) => createHolder(ctx, { name: holder }));
  page.on('dialog', (dialog) => dialog.accept());

  await page.goto('/accounts/pension');
  const drawer = await openAddFromMenu(page, 'Pension asset');
  await drawer.getByLabel('Pension asset name').fill(name);
  await chooseOption(drawer.getByLabel('Holder'), holder);
  await drawer.getByRole('button', { name: 'Add Pension asset' }).click();
  await expect(drawer).toBeHidden();

  const section = page.getByRole('region', { name: holder });
  await expect(section.getByRole('link', { name })).toContainText('No value yet');
  await section.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();

  const addValue = async (date: string, amount: string) => {
    await page.getByRole('link', { name: 'Add value' }).click();
    const valueDrawer = addDrawer(page, 'value');
    await valueDrawer.getByLabel('Date', { exact: true }).fill(date);
    await valueDrawer.getByLabel('Value (CHF)').fill(amount);
    await valueDrawer.getByRole('button', { name: 'Add value' }).click();
    await expect(valueDrawer).toBeHidden();
  };
  await addValue('2025-12-31', '120000');
  await addValue('2024-12-31', '100000.50');
  const values = page.getByRole('table', { name: 'Values' });
  await expect(values.getByRole('row')).toHaveCount(3);
  await expect(values).toContainText("CHF +19'999.50");
  const today = page.getByRole('group', { name: 'Value today, before tax' });
  await expect(today).toContainText("CHF 120'000.00");
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await page.goto('/accounts/pension');
  await expect(section.getByRole('link', { name })).toContainText('Before tax');
  await expect(section).toContainText("Total CHF 120'000");
  expect((await textContrastFailures(page)).failures).toEqual([]);

  // Its Holder is kept while it names it, saying why
  const editing = await editHolder(page, holder);
  await editing.getByRole('button', { name: 'Delete Holder' }).click();
  await expect(editing.getByRole('alert')).toContainText(name);
  await editing.getByRole('button', { name: 'Cancel' }).click();
  await expect(editing).toBeHidden();

  // Closed, it stands apart and adds nothing, its values kept
  await section.getByRole('link', { name }).click();
  await addValue('2026-01-31', '0');
  await expect(today).toContainText('Closed');
  await page.goto('/accounts/pension');
  await expect(section.getByRole('heading', { name: 'Closed Pension assets' })).toBeVisible();
  await expect(section.getByRole('link', { name })).toContainText('Closed');
  await expect(section).toContainText('Total CHF 0');

  // Deleted, it is gone, and the Pension page opens
  await section.getByRole('link', { name }).click();
  await page.getByRole('link', { name: `Edit ${name}` }).click();
  await page.getByRole('button', { name: 'Delete Pension asset' }).click();
  await expect(page).toHaveURL(/\/accounts\/pension$/);
  await expect(section.getByRole('link', { name })).toHaveCount(0);
});

test('adds a Life policy, enters its surrender values and closes it with a final zero', async ({
  page,
}) => {
  const suffix = Date.now();
  const holder = `Mia ${suffix}`;
  const name = `Policy ${suffix}`;
  await withServices(async (ctx) => {
    await createHolder(ctx, { name: holder });
    // Records to start from, whatever else the run has created
    const bank = await createBank(ctx, { name: `Records ${suffix}` });
    await createAccount(ctx, {
      bankId: bank.id,
      name: `Records ${suffix}`,
      currency: 'CHF',
      kind: 'current',
      openingBalanceMinor: 0,
      openingDate: '2025-01-01',
    });
  });
  page.on('dialog', (dialog) => dialog.accept());

  await page.goto('/accounts/pension');
  await expect(page.getByText('surrender value, which counts in Net worth')).toBeVisible();
  const drawer = await openAddFromMenu(page, 'Life policy');
  await drawer.getByLabel('Life policy name').fill(name);
  await chooseOption(drawer.getByLabel('Holder'), holder);
  // Whether it is tied to 3a is asked, never assumed
  await drawer.getByRole('button', { name: 'Add Life policy' }).click();
  await expect(drawer).toBeVisible();
  await chooseOption(drawer.getByLabel('Tied to 3a'), 'Yes');
  await drawer.getByRole('button', { name: 'Add Life policy' }).click();
  await expect(drawer).toBeHidden();

  const section = page.getByRole('region', { name: holder });
  const row = section.getByRole('link', { name });
  await expect(row).toContainText('Life policy, tied to 3a');
  await expect(row).toContainText('No value yet');
  await row.click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();

  const valueDrawer = addDrawer(page, 'surrender value');
  const openValueDrawer = () => page.getByRole('link', { name: 'Add surrender value' }).click();
  const addValue = async (date: string, amount: string) => {
    await valueDrawer.getByLabel('Date', { exact: true }).fill(date);
    await valueDrawer.getByLabel('Surrender value (CHF)').fill(amount);
    await valueDrawer.getByRole('button', { name: 'Add surrender value' }).click();
    await expect(valueDrawer).toBeHidden();
  };
  await openValueDrawer();
  await expect(valueDrawer).toContainText('never the insured sum');
  await expect(valueDrawer).toContainText('when your records start');
  await addValue('2025-01-01', '20000');
  const values = page.getByRole('table', { name: 'Surrender values' });
  await expect(values.getByRole('row')).toHaveCount(2);

  // The start is suggested for the first value only
  await openValueDrawer();
  await expect(valueDrawer).toContainText('never the insured sum');
  await expect(valueDrawer).not.toContainText('when your records start');
  await addValue('2025-12-31', '21500');
  await expect(values).toContainText("CHF +1'500.00");
  const today = page.getByRole('group', { name: 'Surrender value today, before tax' });
  await expect(today).toContainText("CHF 21'500.00");
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await page.goto('/accounts/pension');
  await expect(row).toContainText('Surrender value');
  await expect(section).toContainText("Total CHF 21'500");
  expect((await textContrastFailures(page)).failures).toEqual([]);

  // Net worth counts it: the Accounts page lists it with its value on the date
  await page.goto('/accounts');
  const listed = page.getByRole('region', { name: 'Life policies' }).getByRole('link', { name });
  await expect(listed).toContainText("CHF 21'500.00");
  await expect(page.getByText(/^Every Account.* and Life policy in CHF/)).toBeVisible();
  expect((await textContrastFailures(page)).failures).toEqual([]);
  await page.goto('/accounts?date=2025-06-30');
  await expect(listed).toContainText("CHF 20'000.00");
  await page.goto('/accounts?date=2024-12-31');
  await expect(listed).toContainText('No value yet');
  // Narrowed to one kind, it is left out
  await page.goto('/accounts?kind=current');
  await expect(page.getByRole('heading', { name: 'Accounts', level: 1 })).toBeVisible();
  await expect(listed).toHaveCount(0);
  await page.goto('/accounts');
  await listed.click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await page.goto('/accounts/pension');

  // Closed, it stands apart and adds nothing, its values kept
  await row.click();
  await openValueDrawer();
  await addValue('2026-01-31', '0');
  await expect(today).toContainText('Closed');
  await page.goto('/accounts/pension');
  await expect(section.getByRole('heading', { name: 'Closed Life policies' })).toBeVisible();
  await expect(section).toContainText('Total CHF 0');

  // Edited, then deleted, it is gone and the Pension page opens
  await row.click();
  const edit = page.getByRole('link', { name: `Edit ${name}` });
  await edit.click();
  const editing = page.getByRole('dialog', { name: 'Edit Life policy' });
  await chooseOption(editing.getByLabel('Tied to 3a'), 'No, it can be surrendered freely');
  await editing.getByRole('button', { name: 'Save' }).click();
  await expect(editing).toBeHidden();
  await expect(page.getByText('Life policy, not tied to 3a')).toBeVisible();
  await expect(edit).toBeFocused();
  await edit.click();
  await page.getByRole('button', { name: 'Delete Life policy' }).click();
  await expect(page).toHaveURL(/\/accounts\/pension$/);
  await expect(row).toHaveCount(0);
});

test('the bell says a Pension asset was last valued long ago and opens its page', async ({
  page,
}) => {
  const suffix = Date.now();
  const name = `Dated fund ${suffix}`;
  const assetId = await withServices(async (ctx) => {
    const holder = await createHolder(ctx, { name: `Nora ${suffix}` });
    const asset = await createPensionAsset(ctx, {
      name,
      holderId: holder.id,
      type: 'pension_fund',
    });
    await recordPensionAssetValue(ctx, asset.id, { date: '2024-01-31', amountMinor: 90_000_00 });
    return asset.id;
  });

  try {
    await page.goto('/accounts/pension');
    await page.getByRole('button', { name: 'Notifications' }).click();
    const item = page
      .getByRole('dialog', { name: /Needs attention/ })
      .getByRole('link', { name: new RegExp(name) });
    await expect(item).toContainText('Old value');
    await expect(item).toContainText(
      `${name} was last valued 31.01.2024: enter its new certificate`,
    );
    await item.click();
    await expect(page).toHaveURL(new RegExp(`/accounts/pension/assets/${assetId}$`));
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  } finally {
    // The bell is every later test's too.
    await withServices((ctx) => deletePensionAsset(ctx, assetId));
  }
});

test('renames one Holder of several from its own Edit drawer', async ({ page }) => {
  const suffix = Date.now();
  const [first, second] = [`Ada ${suffix}`, `Ben ${suffix}`];
  await withServices(async (ctx) => {
    await createHolder(ctx, { name: first });
    await createHolder(ctx, { name: second });
  });
  await page.goto('/accounts/pension');

  const editing = await editHolder(page, second);
  await expect(page).toHaveURL(/\?edit=holder&item=[0-9a-f-]+$/);
  await editing.getByLabel('Holder name').fill(`Benoit ${suffix}`);
  await editing.getByRole('button', { name: 'Save' }).click();

  await expect(editing).toBeHidden();
  await expect(page).toHaveURL(/\/accounts\/pension$/);
  await expect(page.getByRole('region', { name: `Benoit ${suffix}` })).toBeVisible();
  await expect(page.getByRole('region', { name: first })).toBeVisible();
  await expect(page.getByRole('link', { name: `Edit Benoit ${suffix}` })).toBeFocused();
  await expect(
    page.getByRole('status').filter({ hasText: `Holder Benoit ${suffix} saved.` }),
  ).toHaveCount(1);
});
