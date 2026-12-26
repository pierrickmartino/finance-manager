import { expect, test, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { editClassification } from '../src/server/services/transactions/classification';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { swissToday } from '../src/lib/dates';
import { openTile } from './support/accounts';
import { withServices } from './support/services';
import { PHONE, transactionDrawer } from './support/transactions';

/** The Account page's tiles (ADR-0050): each grows into its detail, kept in the URL. */

let seededIds: string[] = [];

/** An Account opened with CHF 1'000 that spent 60.00 under one Category and 25.00 Unclassified. */
async function seedAccount(label: string): Promise<{ path: string; category: string }> {
  const name = `${label} ${Date.now()}`;
  const category = `${name} food`;
  const id = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `${name} bank` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name,
      currency: 'CHF',
      kind: 'current',
      importFormat: null,
      openingBalanceMinor: 1_000_00,
      openingDate: '2025-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `${name} group`, type: 'expense' });
    const food = await createCategory(ctx, { groupId: group.id, name: category });
    const spend = (amountMinor: number, description: string) =>
      createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: swissToday(),
        amountMinor,
        description,
      });
    const lunch = await spend(-60_00, 'Lunch');
    await editClassification(ctx, lunch.id, { categoryId: food.id });
    await spend(-25_00, 'Kiosk');
    return account.id;
  });
  seededIds = [...seededIds, id];
  return { path: `/accounts/${id}`, category };
}

// The run shares one database, and later specs read its totals.
test.afterEach(async () => {
  const ids = seededIds;
  seededIds = [];
  await withServices(async (ctx) => {
    await ctx.db.query('DELETE FROM "transaction" WHERE account_id = ANY($1::uuid[])', [ids]);
    await ctx.db.query('DELETE FROM account WHERE id = ANY($1::uuid[])', [ids]);
  });
});

const tileLink = (page: Page, title: string) =>
  page.getByRole('region', { name: title, exact: true }).getByRole('link');

test('a tile opens by keyboard into the URL, holds the focus and gives it back', async ({
  page,
}) => {
  const { path } = await seedAccount('Tile keys');
  await page.goto(path);
  await expect(page.getByRole('region', { name: 'Balance', exact: true })).toContainText(
    'CHF 915.00',
  );
  const link = tileLink(page, 'Money in and out');
  await link.focus();
  await page.keyboard.press('Enter');
  const tile = page.getByRole('dialog', { name: 'Money in and out' });
  await expect(tile.getByRole('table', { name: 'Money in and out per month' })).toBeVisible();
  await expect(page).toHaveURL(/[?&]tile=money$/);
  await expect(tile.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(tile).toHaveCount(0);
  await expect(link).toBeFocused();
  await expect(page).not.toHaveURL(/tile=/);

  // The browser's own Back and Forward, then a link straight to it
  await page.goBack();
  await expect(tile).toBeVisible();
  await page.goBack();
  await expect(tile).toHaveCount(0);
  await page.goto(`${path}?tile=money`);
  await expect(tile).toBeVisible();
});

test('spending leads to its Transactions, whose drawer returns to it', async ({ page }) => {
  const { path, category } = await seedAccount('Tile spending');
  await page.goto(path);
  const tile = await openTile(page, 'Spending by Category');
  await expect(tile.getByRole('region', { name: category })).toContainText('Lunch');
  // Spending reads positive, in whole units
  await expect(tile.getByRole('button', { name: /^Unclassified/ })).toHaveText(
    /^Unclassified[\d']+$/,
  );
  await tile.getByRole('button', { name: /^Unclassified/ }).click();
  await tile.getByRole('link', { name: 'Kiosk' }).click();
  await expect(transactionDrawer(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(transactionDrawer(page)).toHaveCount(0);
  await expect(tile).toBeVisible();
  await expect(tile.getByRole('link', { name: 'Kiosk' })).toBeFocused();
  await expect(page).toHaveURL(/tile=categories/);
});

test('a tile grows and shrinks at once under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { path } = await seedAccount('Tile still');
  await page.goto(path);
  const tile = await openTile(page, 'Balance');
  const surface = tile.getByRole('heading', { name: 'Balance' });
  const first = await surface.boundingBox();
  await page.waitForTimeout(150);
  expect(await surface.boundingBox()).toEqual(first);
});

test('the tiles and an open one fit a phone', async ({ page }) => {
  const { path } = await seedAccount('Tile phone');
  await page.setViewportSize({ width: 320, height: PHONE.height });
  await page.goto(path);
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  for (const title of ['Money in and out', 'Spending by Payee', 'Ledger']) {
    const tile = await openTile(page, title);
    await expect(tile.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(tile).toHaveCount(0);
  }
});
