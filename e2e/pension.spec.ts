import { expect, test, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { chooseOption, openAccountSettings } from './support/accounts';
import { addDrawer } from './support/add-drawer';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** Saves the Account's settings and waits for the answer, so leaving the page loses nothing. */
async function saveSettings(page: Page): Promise<void> {
  const answered = page.waitForResponse((response) => response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save' }).click();
  await (await answered).finished();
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
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Pension' }),
  ).toHaveCount(0);

  // The first Holder, from the Add button
  await page.getByRole('link', { name: 'Add Holder' }).click();
  const drawer = addDrawer(page, 'Holder');
  await drawer.getByLabel('Holder name').fill(holder);
  await drawer.getByRole('button', { name: 'Add Holder' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('region', { name: holder })).toContainText('CHF 0.00');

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
  await expect(section).toContainText("Total CHF 12'345.67");
  expect((await textContrastFailures(page)).failures).toEqual([]);

  // Kept while the Account names it, saying why
  await section.getByLabel(`Edit ${holder}`).click();
  page.on('dialog', (dialog) => dialog.accept());
  await section.getByRole('button', { name: 'Delete Holder' }).click();
  await expect(section.getByRole('alert')).toContainText(accountName);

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
  await expect(section).toContainText('CHF 0.00');

  // Then it can go
  await section.getByLabel(`Edit ${holder}`).click();
  await section.getByRole('button', { name: 'Delete Holder' }).click();
  await expect(section).toHaveCount(0);
});
