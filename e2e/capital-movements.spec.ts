import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { editClassification } from '../src/server/services/transactions';
import {
  createManualTransaction,
  deleteManualTransaction,
} from '../src/server/services/transactions/manual';
import { region, TODAY } from './support/analytics';
import { withServices } from './support/services';
import { withoutSectionReveal } from './support/view-transitions';

/** Analytics' Capital movements Card (GLOSSARY). */

test.beforeEach(({ page }) => withoutSectionReveal(page));

/** Today's Capital, in minor units: a flat bought and one sold in one Category, and a notary. */
const BOOKINGS = [
  ['Property', -80_000_00, 'bought'],
  ['Property', 300_000_00, 'sold'],
  ['Notary', -5_000_00, 'notary'],
] as const;

/** Books them, and returns what takes them away: other specs read a household with no Capital. */
async function seedCapital(suffix: number): Promise<() => Promise<void>> {
  const ids: string[] = [];
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Capital bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Capital account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Wealth ${suffix}`, type: 'capital' });
    const categories = new Map<string, string>();
    for (const [name, amountMinor, label] of BOOKINGS) {
      const categoryId =
        categories.get(name) ?? (await createCategory(ctx, { groupId: group.id, name })).id;
      categories.set(name, categoryId);
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: TODAY,
        amountMinor,
        description: `Capital ${label} ${suffix}`,
      });
      ids.push(transaction.id);
      await editClassification(ctx, transaction.id, { categoryId });
    }
  });
  return () =>
    withServices(async (ctx) => {
      for (const id of ids) await deleteManualTransaction(ctx, id);
    });
}

test('Capital movements states money out and in apart, beside Income vs. expense, each amount opening its Transactions', async ({
  page,
}) => {
  const suffix = Date.now();
  const removeCapital = await seedCapital(suffix);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/analytics');
    const card = region(page, 'Capital movements');

    // Each with nothing then and its change, when the Transactions reach back far enough to
    // compare, or with its share.
    // The purchase shows whole, though a larger sale came in under the same Category.
    const out = card.getByRole('list', { name: 'Money out' }).getByRole('link');
    await expect(out).toHaveText([
      /^Property80'000(–\+80'000|\d+%)$/,
      /^Notary5'000(–\+5'000|\d+%)$/,
    ]);
    const moneyIn = card.getByRole('list', { name: 'Money in' }).getByRole('link');
    await expect(moneyIn).toHaveText([/^Property300'000(–\+300'000|100%)$/]);
    await expect(card.getByRole('link', { name: /^Net/ })).toHaveAccessibleName(/^Net CHF 215'000/);

    // Beside Income vs. expense from `xl`, half the page each.
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    const flowBox = (await region(page, 'Income vs. expense').boundingBox())!;
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.y).toBe(flowBox.y);
    expect(cardBox.x).toBeGreaterThan(flowBox.x + flowBox.width);
    expect(Math.round(cardBox.width)).toBe(Math.round(flowBox.width));

    // The bars take Tab once: the arrow keys walk their amounts, and the plate names the Interval.
    const bars = card.getByRole('figure', { name: 'Capital by Interval' });
    const segments = bars.getByRole('link');
    await expect(segments).toHaveCount(3);
    await segments.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(segments.nth(1)).toBeFocused();
    await expect(segments.nth(1)).toHaveAccessibleName(/Money out, .+ › Notary: CHF 5'000$/);

    // A bar's segment opens the Transactions of its direction alone, and leads back.
    await bars.getByRole('link', { name: /Money out, .+ › Property/ }).click();
    const table = page.getByRole('table', { name: 'Drill-down Transactions' });
    await expect(table.getByText(`Capital bought ${suffix}`, { exact: true })).toBeVisible();
    await expect(table.getByText(`Capital sold ${suffix}`, { exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to Analytics' }).click();
    await expect(page).toHaveURL(/\/analytics/);
  } finally {
    await removeCapital();
  }
});

test('Capital movements stays on the page with nothing booked to Capital, and can be pinned', async ({
  page,
}) => {
  await page.goto('/analytics');
  const card = region(page, 'Capital movements');
  await expect(card.getByText(/^No Capital moved /)).toBeVisible();

  await card.getByLabel('Period for Capital movements').selectOption('all-time');
  await expect(page).toHaveURL(/capital-movements=all-time/);
  await expect(card.getByTestId('card-period')).toContainText('All time');
});
