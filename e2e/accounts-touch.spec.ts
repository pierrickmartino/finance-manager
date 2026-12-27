import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { addAccountButton, addAccountDrawer, chooseOption } from './support/accounts';
import { withServices } from './support/services';
import { smallTargets, touchTargets } from './support/touch';

/** The Accounts page on a phone (ADR-0034): a tap opens the Account, every control is 44px. */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function seedAccount(suffix: number): Promise<string> {
  const name = `Touch current ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Touch Bank ${suffix}` });
    await createAccount(ctx, {
      bankId: bank.id,
      name,
      kind: 'current',
      currency: 'CHF',
      importFormat: null,
      openingBalanceMinor: 120_000,
      openingDate: '2024-01-01',
    });
  });
  return name;
}

test('tapping an Account in the list opens its page', async ({ page }) => {
  const name = await seedAccount(Date.now());
  await page.goto('/accounts');

  await page.getByRole('navigation', { name: 'Account list' }).getByRole('link', { name }).tap();
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
});

test("the page's controls offer a 44px target", async ({ page }) => {
  await seedAccount(Date.now());
  // With a date chosen, so the Today link shows too.
  await page.goto('/accounts?date=2025-06-30');
  await expect(page.getByRole('link', { name: 'Today' })).toBeVisible();

  expect((await touchTargets(page)).length).toBeGreaterThan(3);
  expect(await smallTargets(page)).toEqual([]);
});

test('Add Account sits in the title row and adds an Account from the drawer', async ({ page }) => {
  const suffix = Date.now();
  await seedAccount(suffix);
  const name = `Touch added ${suffix}`;
  await page.goto('/accounts');

  const title = (await page.getByRole('heading', { name: 'Accounts', level: 1 }).boundingBox())!;
  const button = (await addAccountButton(page).boundingBox())!;
  expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);
  expect(Math.abs(button.y + button.height / 2 - (title.y + title.height / 2))).toBeLessThan(
    title.height,
  );

  await addAccountButton(page).tap();
  const drawer = addAccountDrawer(page);
  await expect(drawer).toBeVisible();
  await chooseOption(drawer.getByLabel('Bank'), `Touch Bank ${suffix}`);
  await drawer.getByLabel('Account name').fill(name);
  await drawer.getByRole('button', { name: 'Add Account' }).tap();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: `Account ${name} added.` })).toHaveCount(
    1,
  );
  await expect(
    page.getByRole('navigation', { name: 'Account list' }).getByRole('link', { name }),
  ).toBeVisible();
});
