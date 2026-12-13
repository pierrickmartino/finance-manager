import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import type { PeriodPreset } from '@/lib/analytics/period';
import {
  createCategory,
  createCategoryGroup,
  listCategoryGroupTotals,
  listCategoryTotals,
  type CategoryTotal,
} from '.';

const t = setupTestDatabase();

/**
 * The tests' today: Last 12 months, the page's default Period, is 21 Mar 2024 to 20 Mar 2025, Mar
 * 2024 to Mar 2025 by month.
 */
const TODAY = '2025-03-20';

async function totalOf(
  categoryId: string,
  preset: PeriodPreset = 'rolling-12-months',
): Promise<CategoryTotal> {
  const totals = await listCategoryTotals(t.ctx, TODAY, preset);
  const found = totals.find((total) => total.categoryId === categoryId);
  if (!found) throw new Error(`No Category total for ${categoryId}`);
  return found;
}

async function category(name: string, type: 'income' | 'expense' | 'capital' = 'expense') {
  const group = await createCategoryGroup(t.ctx, { name: `${name} group`, type });
  return createCategory(t.ctx, { groupId: group.id, name });
}

describe('Category totals', () => {
  it('nets a Category over the default Period, Last 12 months, a refund reducing it', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const groceries = await category('Groceries');
    await seedClassified(t.ctx, ubs, [
      // The household's first Transaction, before the Period: Last 12 months is read whole.
      { bookingDate: '2023-01-05', amountMinor: -100 },
      { bookingDate: '2024-06-10', amountMinor: -12000, classify: { categoryId: groceries.id } },
      { bookingDate: '2024-06-20', amountMinor: 2000, classify: { categoryId: groceries.id } },
      { bookingDate: '2025-03-02', amountMinor: -5000, classify: { categoryId: groceries.id } },
    ]);

    const total = await totalOf(groceries.id);

    expect(total.totalMinor).toBe(-15000);
    expect(total.transactionCount).toBe(3);
    expect(total.intervals).toHaveLength(13);
    expect(total.intervals.find((interval) => interval.key === '2024-06')).toMatchObject({
      label: 'Jun 2024',
      valueMinor: -10000,
      isPartial: false,
    });
    expect(total.intervals.at(-1)).toMatchObject({
      key: '2025-03',
      from: '2025-03-01',
      to: '2025-03-20',
      valueMinor: -5000,
      isPartial: true,
      isToDate: true,
    });
  });

  it('counts a Split line under its own Category, once per Transaction', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const groceries = await category('Groceries');
    const household = await category('Household');
    const [shopping] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-11-05', amountMinor: -10000 },
    ]);
    await splitTransaction(t.ctx, shopping!, [
      { amountMinor: -6000, categoryId: groceries.id },
      { amountMinor: -1000, categoryId: household.id },
      { amountMinor: -3000, categoryId: groceries.id },
    ]);

    expect(await totalOf(groceries.id)).toMatchObject({ totalMinor: -9000, transactionCount: 1 });
    expect(await totalOf(household.id)).toMatchObject({ totalMinor: -1000, transactionCount: 1 });
  });

  it('leaves out Split lines that are Transfer sides', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const savings = await seedAccount(t.ctx, 'Savings');
    const rent = await category('Rent');
    const [rentAndSaving] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-10-15', amountMinor: -150000 },
    ]);
    const [lineInto] = await seedClassified(t.ctx, savings, [
      { bookingDate: '2024-10-15', amountMinor: 50000 },
    ]);
    const split = await splitTransaction(t.ctx, rentAndSaving!, [
      { amountMinor: -100000, categoryId: rent.id },
      { amountMinor: -50000, categoryId: rent.id },
    ]);
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(split.splitLines[1]!.id), transactionSide(lineInto!)],
    });

    expect(await totalOf(rent.id)).toMatchObject({ totalMinor: -100000, transactionCount: 1 });
  });

  it('converts a EUR Transaction to CHF at its booking date, and counts Income and Capital', async () => {
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const salary = await category('Salary', 'income');
    const property = await category('Property', 'capital');
    await seedEurRates(t.ctx, [['2024-09-10', '0.9400']]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-09-10', amountMinor: 10000, classify: { categoryId: salary.id } },
      { bookingDate: '2024-09-10', amountMinor: -20000, classify: { categoryId: property.id } },
    ]);

    expect((await totalOf(salary.id)).totalMinor).toBe(9400);
    expect((await totalOf(property.id)).totalMinor).toBe(-18800);
  });

  it('returns a Category with nothing in the Period with no total, every Interval at 0', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const old = await category('Old');
    const unused = await category('Unused');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2023-05-01', amountMinor: -4000, classify: { categoryId: old.id } },
    ]);

    for (const { id } of [old, unused]) {
      const total = await totalOf(id);
      expect(total.totalMinor).toBeNull();
      expect(total.transactionCount).toBe(0);
      expect(total.intervals).toHaveLength(13);
      expect(total.intervals.every((interval) => interval.valueMinor === 0)).toBe(true);
    }
  });

  it('nets only the days of a shorter Period, Quarter to date by month', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const groceries = await category('Groceries');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-12-31', amountMinor: -9000, classify: { categoryId: groceries.id } },
      { bookingDate: '2025-01-01', amountMinor: -1000, classify: { categoryId: groceries.id } },
    ]);

    const total = await totalOf(groceries.id, 'quarter-to-date');

    expect(total.totalMinor).toBe(-1000);
    expect(total.intervals.map((interval) => interval.key)).toEqual([
      '2025-01',
      '2025-02',
      '2025-03',
    ]);
  });

  it('totals a group as its Categories together, a Transaction split between them counted once', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const food = await createCategoryGroup(t.ctx, { name: 'Food', type: 'expense' });
    const groceries = await createCategory(t.ctx, { groupId: food.id, name: 'Groceries' });
    const restaurants = await createCategory(t.ctx, { groupId: food.id, name: 'Restaurants' });
    const [split] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-11-05', amountMinor: -10000 },
      { bookingDate: '2024-12-05', amountMinor: -2000, classify: { categoryId: groceries.id } },
    ]);
    await splitTransaction(t.ctx, split!, [
      { amountMinor: -6000, categoryId: groceries.id },
      { amountMinor: -4000, categoryId: restaurants.id },
    ]);

    const totals = await listCategoryGroupTotals(t.ctx, TODAY, 'rolling-12-months');
    const total = totals.find((one) => one.groupId === food.id);

    expect(total).toMatchObject({ totalMinor: -12000, transactionCount: 2 });
    expect(total?.intervals.find((interval) => interval.key === '2024-11')?.valueMinor).toBe(
      -10000,
    );
  });
});
