import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { editClassification } from '../src/server/services/transactions';
import {
  createManualTransaction,
  deleteManualTransaction,
} from '../src/server/services/transactions/manual';
import { addDays } from '../src/lib/dates';
import { region, TODAY } from './support/analytics';
import { withServices } from './support/services';
import { withoutSectionReveal } from './support/view-transitions';

/** The changes of Analytics' breakdowns by Category against the Comparison period (GLOSSARY). */

test.beforeEach(({ page }) => withoutSectionReveal(page));

/** Within the last 30 days, within the 30 before them, and long before both. */
const NOW = TODAY;
const EARLIER = addDays(TODAY, -40);
const LONG_AGO = addDays(TODAY, -2000);

const GROUPS = { Pay: 'income', Living: 'expense', Wealth: 'capital' } as const;

const BOOKINGS: [keyof typeof GROUPS, string, string, number][] = [
  ['Pay', 'Salary', EARLIER, 8_000_00],
  ['Pay', 'Salary', NOW, 8_500_00],
  ['Living', 'Groceries', EARLIER, -1_000_00],
  ['Living', 'Groceries', NOW, -1_250_00],
  ['Living', 'Travel', EARLIER, -2_400_00],
  ['Wealth', 'Property', EARLIER, -20_000_00],
  ['Wealth', 'Property', NOW, -80_000_00],
  ['Wealth', 'Notary', EARLIER, -5_000_00],
];

/** Books them, and returns what takes them away: other specs read a household without them. */
async function seedChanges(suffix: number): Promise<() => Promise<void>> {
  const ids: string[] = [];
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Changes bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Changes account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: LONG_AGO,
    });
    const book = async (bookingDate: string, amountMinor: number, categoryId?: string) => {
      const { id } = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor,
        description: `Changes ${ids.length} ${suffix}`,
      });
      ids.push(id);
      if (categoryId) await editClassification(ctx, id, { categoryId });
    };
    await book(LONG_AGO, 1_00);
    const groups = new Map<string, string>();
    const categories = new Map<string, string>();
    for (const [group, name, date, amount] of BOOKINGS) {
      const groupId =
        groups.get(group) ??
        (await createCategoryGroup(ctx, { name: `${group} ${suffix}`, type: GROUPS[group] })).id;
      groups.set(group, groupId);
      const categoryId = categories.get(name) ?? (await createCategory(ctx, { groupId, name })).id;
      categories.set(name, categoryId);
      await book(date, amount, categoryId);
    }
  });
  return () =>
    withServices(async (ctx) => {
      for (const id of ids) await deleteManualTransaction(ctx, id);
    });
}

for (const width of [1440, 390]) {
  test(`each breakdown says its change against the Comparison period, at ${width}px`, async ({
    page,
  }) => {
    const suffix = Date.now();
    const removeChanges = await seedChanges(suffix);
    try {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/analytics?period=rolling-30-days');

      // Each Card's own change opens the Transactions of both stretches.
      for (const name of ['Income by Category', 'Spending by Category', 'Capital movements']) {
        const change = region(page, name).getByRole('link', { name: /^(Up|Down) CHF .+ vs / });
        await expect(change).toHaveAttribute('href', /^\/drill\?.*origin=analytics/);
      }

      // More income is good, more spending is not, and Capital is neither.
      const income = region(page, 'Income by Category');
      await expect(
        income.getByRole('link', { name: /› Salary 8'500 .+, then 8'000 .+, change \+500$/ }),
      ).toBeVisible();
      const spending = region(page, 'Spending by Category');
      await expect(
        spending.getByRole('link', { name: /› Groceries 1'250 .+, then 1'000 .+, change \+250$/ }),
      ).toBeVisible();
      await expect(
        spending.getByRole('listitem').filter({ hasText: `Living ${suffix} › Travel` }),
      ).toContainText(/none now, then [\d']+ .+, change -[\d']+/);

      // The Comparison period is a ring of its own inside the Period's.
      for (const breakdown of [income, spending]) {
        await expect(breakdown.locator('[data-ring="now"]')).toBeVisible();
        await expect(breakdown.locator('[data-ring="then"]')).toBeVisible();
        await expect(breakdown.getByTestId('ring')).toContainText(/then [\d']+$/);
      }
      // Capital movements states both stretches: Now, Then and Change, the net included.
      const capital = region(page, 'Capital movements');
      const out = capital.getByRole('list', { name: 'Money out' });
      await expect(
        out.getByRole('link', { name: /› Property 80'000 .+, then 20'000, change \+60'000$/ }),
      ).toHaveText("Property80'00020'000+60'000");
      // What has nothing now is a row of its own, opening nothing.
      const notary = out.getByRole('listitem').last();
      await expect(notary).toContainText(/› Notary none now, then 5'000, change -5'000/);
      await expect(notary.getByRole('link')).toHaveCount(0);
      await expect(capital.getByRole('link', { name: /^Money out / })).toHaveAccessibleName(
        "Money out CHF 80'000, then 25'000, change +55'000",
      );
      await expect(capital.getByRole('link', { name: /^Net / })).toHaveAccessibleName(
        "Net CHF -80'000, then -25'000, change -55'000",
      );

      // The rows never push the page sideways.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    } finally {
      await removeChanges();
    }
  });
}
