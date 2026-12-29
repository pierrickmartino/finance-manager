import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, openDrill, originOf, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { openTestAccount } from '@test/support/tax';
import { presetPeriod } from '@/lib/analytics/period';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';
import { loadFinancialHealth } from '.';

/**
 * How regular Profit is, in Financial health's Profitability: the monthly figures over the
 * Period's complete calendar months, the Income-to-expense ratio, and Profit per month. Today is
 * 20 May 2025: Last 90 days starts on 20 February, so its complete months are March and April.
 */

const t = setupTestDatabase();

type CategoryName = 'salary' | 'groceries' | 'renovation';
type Row = readonly [bookingDate: string, category: CategoryName | null, amountMinor: number];

let account: Account;
let categoryIds: Record<CategoryName, string>;

beforeEach(async () => {
  fixToday('2025-05-20');
  account = await openTestAccount(t.ctx, 'UBS');
  const category = async (group: string, type: 'income' | 'expense' | 'capital', name: string) => {
    const { id: groupId } = await createCategoryGroup(t.ctx, { name: group, type });
    return (await createCategory(t.ctx, { groupId, name })).id;
  };
  categoryIds = {
    salary: await category('Pay', 'income', 'Salary'),
    groceries: await category('Living', 'expense', 'Groceries'),
    renovation: await category('Home', 'capital', 'Renovation'),
  };
});

afterEach(() => {
  vi.useRealTimers();
});

const seed = (rows: readonly Row[]) =>
  seedClassified(
    t.ctx,
    account,
    rows.map(([bookingDate, category, amountMinor]) => ({
      bookingDate,
      amountMinor,
      ...(category && { classify: { categoryId: categoryIds[category] } }),
    })),
  );

/**
 * Transactions from 15 January to 10 May. Complete months: February +300.00, March -100.00,
 * April +500.00. January and May are partial, and large enough to show if either counted.
 */
const THREE_COMPLETE: readonly Row[] = [
  ['2025-01-15', 'salary', 900_000],
  ['2025-02-05', 'salary', 100_000],
  ['2025-02-28', 'groceries', -70_000],
  ['2025-03-01', 'salary', 50_000],
  ['2025-03-31', 'groceries', -60_000],
  ['2025-04-10', 'salary', 80_000],
  ['2025-04-11', 'groceries', -30_000],
  ['2025-04-12', 'renovation', -400_000],
  ['2025-05-10', 'groceries', -700_000],
];

describe('Average monthly Profit', () => {
  it('is over the complete calendar months only, which it names', async () => {
    await seed(THREE_COMPLETE);

    const average = indicatorOf(await readHealth(t.ctx, 'all-time'), 'averageMonthlyProfit');

    // (300 - 100 + 500) / 3, in minor units: never rounded.
    expect(average.value).toMatchObject({ unit: 'chf' });
    expect((average.value as { amount: number }).amount).toBeCloseTo(23_333.3333, 3);
    expect(average).toMatchObject({
      dimension: 'profitability',
      label: 'Average monthly Profit',
      reference: {
        kind: 'stretch',
        label: 'Over 3 complete months',
        from: '2025-02-01',
        to: '2025-04-30',
      },
      earlier: null,
      change: null,
      confidence: { level: 'complete', reasons: [] },
    });
    expect((await openDrill(t.ctx, average.href)).sumChfMinor).toBe(70_000);
    expect(originOf(average.href!)).toEqual({
      kind: 'financialHealth',
      period: presetPeriod('all-time'),
    });
  });

  it.each([
    ['1 complete month', '2025-03-15', 'Over 1 complete month', 'there is 1.'],
    ['2 complete months', '2025-03-01', 'Over 2 complete months', 'there are 2.'],
  ])('is unavailable with %s, and says so', async (_, start, label, count) => {
    await seed([
      [start, 'salary', 100_000],
      ['2025-04-10', 'groceries', -30_000],
    ]);

    const health = await readHealth(t.ctx, 'all-time');

    for (const id of ['averageMonthlyProfit', 'profitableMonths']) {
      expect(indicatorOf(health, id)).toMatchObject({
        value: null,
        reference: { label },
        confidence: {
          level: 'unavailable',
          reasons: [{ text: `It needs at least 3 complete months in the Period: ${count}` }],
        },
      });
    }
    // What reads the whole Period needs no complete month.
    expect(indicatorOf(health, 'profit').value).toEqual({ unit: 'chf', amount: 70_000 });
  });

  it('is unavailable over the Period itself when it holds no complete month', async () => {
    await seed([['2025-05-02', 'salary', 100_000]]);

    expect(indicatorOf(await readHealth(t.ctx, 'all-time'), 'averageMonthlyProfit')).toMatchObject({
      value: null,
      reference: { kind: 'period', from: '2025-05-02', to: '2025-05-20' },
      confidence: {
        level: 'unavailable',
        reasons: [{ text: 'It needs at least 3 complete months in the Period: there are 0.' }],
      },
    });
  });

  it('counts the first month when the Transactions start on its 1st', async () => {
    await seed([
      ['2025-02-01', 'salary', 90_000],
      ['2025-04-10', 'salary', 30_000],
    ]);

    const average = indicatorOf(await readHealth(t.ctx, 'all-time'), 'averageMonthlyProfit');

    // March, with nothing booked, is one of the three.
    expect(average.value).toEqual({ unit: 'chf', amount: 40_000 });
    expect(average.reference).toMatchObject({ label: 'Over 3 complete months' });
  });

  it('is Partial for money still Unclassified in the complete months, not outside them', async () => {
    await seed([...THREE_COMPLETE, ['2025-05-11', null, -500_000]]);
    const outside = await readHealth(t.ctx, 'all-time');
    await seed([['2025-03-15', null, -500_000]]);
    const inside = await readHealth(t.ctx, 'all-time');

    expect(indicatorOf(outside, 'averageMonthlyProfit').confidence.level).toBe('complete');
    expect(indicatorOf(inside, 'averageMonthlyProfit').confidence.level).toBe('partial');
  });

  it.each([
    ['quarters', 'quarter', '2023-08-01', 21],
    ['years', 'year', '2018-01-01', 88],
  ])('still reads months over a Period split into %s', async (_, grain, start, count) => {
    await seed([
      [start, 'salary', count * 10_000],
      ['2025-05-05', 'salary', 999_999],
    ]);

    const { reading, health } = await loadFinancialHealth(t.ctx, presetPeriod('all-time'));
    const average = indicatorOf((await health)!, 'averageMonthlyProfit');

    expect(reading.grain).toBe(grain);
    expect(average.value).toEqual({ unit: 'chf', amount: 10_000 });
    expect(average.reference).toMatchObject({
      label: `Over ${count} complete months`,
      from: start,
      to: '2025-04-30',
    });
  });
});

describe('Profitable months', () => {
  it('is the share of complete months with a Profit above zero', async () => {
    await seed(THREE_COMPLETE);

    const profitable = indicatorOf(await readHealth(t.ctx, 'all-time'), 'profitableMonths');

    expect(profitable).toMatchObject({
      dimension: 'profitability',
      label: 'Profitable months',
      value: { unit: 'percent', amount: 2 / 3 },
      reference: { label: 'Over 3 complete months' },
      calculation: {
        inputs: [{ value: { unit: 'count', amount: 2 } }, { value: { unit: 'count', amount: 3 } }],
      },
    });
    expect((await openDrill(t.ctx, profitable.href)).total).toBe(6);
  });

  it('counts neither a month at exactly zero nor one with nothing booked', async () => {
    await seed([
      ['2025-01-01', 'salary', 1],
      ['2025-02-10', 'salary', 50_000],
      ['2025-02-11', 'groceries', -50_000],
      ['2025-04-10', 'groceries', -1],
    ]);

    // January alone, of January to April.
    expect(indicatorOf(await readHealth(t.ctx, 'all-time'), 'profitableMonths').value).toEqual({
      unit: 'percent',
      amount: 0.25,
    });
  });
});

describe('Income-to-expense ratio', () => {
  it('is Income divided by Expense over the whole Period, against the Comparison period', async () => {
    await seed([
      ['2024-11-22', 'salary', 80_000],
      ['2025-01-10', 'groceries', -64_000],
      ['2025-02-25', 'salary', 90_000],
      ['2025-05-10', 'groceries', -60_000],
    ]);

    const ratio = indicatorOf(await readHealth(t.ctx), 'incomeToExpenseRatio');

    expect(ratio).toMatchObject({
      dimension: 'profitability',
      label: 'Income-to-expense ratio',
      value: { unit: 'ratio', amount: 1.5 },
      reference: { kind: 'period', from: '2025-02-20', to: '2025-05-20' },
      earlier: { unit: 'ratio', amount: 1.25 },
      change: { unit: 'ratio', amount: 0.25, percent: null, direction: 'up', isGood: true },
      comparisonNote: null,
    });
    expect((await openDrill(t.ctx, ratio.href)).total).toBe(2);
  });

  it.each([
    ['zero', [['2025-03-25', 'salary', 50_000]], 'Expense is zero over this Period.'],
    ['negative', [['2025-03-25', 'groceries', 50_000]], 'Expense is negative over this Period.'],
  ] as const)('is unavailable when Expense is %s, and says so', async (_, rows, reason) => {
    await seed(rows);

    expect(indicatorOf(await readHealth(t.ctx), 'incomeToExpenseRatio')).toMatchObject({
      value: null,
      earlier: null,
      change: null,
      confidence: { level: 'unavailable', reasons: [{ text: reason }] },
    });
  });

  it('is not compared, and says why, when Expense was zero over the Comparison period', async () => {
    await seed([
      ['2024-11-22', 'salary', 80_000],
      ['2025-03-25', 'salary', 90_000],
      ['2025-04-10', 'groceries', -60_000],
    ]);

    expect(indicatorOf(await readHealth(t.ctx), 'incomeToExpenseRatio')).toMatchObject({
      value: { unit: 'ratio', amount: 1.5 },
      earlier: null,
      change: null,
      comparisonNote: 'Not compared: Expense was zero over the Comparison period',
    });
  });
});

describe('Profit per month', () => {
  const chartOf = (health: FinancialHealth) => dimensionOf(health, 'profitability').monthlyProfit;

  it('gives every month of the Period, partial ones set apart, adding up to Profit', async () => {
    await seed(THREE_COMPLETE);

    const health = await readHealth(t.ctx, 'all-time');
    const months = chartOf(health);

    expect(months).toMatchObject([
      { label: 'Jan 2025', amount: 900_000, isPartial: true, isToDate: false },
      { label: 'Feb 2025', amount: 30_000, isPartial: false, isToDate: false },
      { label: 'Mar 2025', amount: -10_000, isPartial: false, isToDate: false },
      { label: 'Apr 2025', amount: 50_000, isPartial: false, isToDate: false },
      { label: 'May 2025', amount: -700_000, isPartial: true, isToDate: true },
    ]);
    expect(indicatorOf(health, 'profit').value).toEqual({ unit: 'chf', amount: 270_000 });
  });

  it("opens each month's Transactions, leading back to Financial health", async () => {
    await seed(THREE_COMPLETE);

    const months = chartOf(await readHealth(t.ctx, 'all-time'));

    const sums = [];
    for (const { href } of months) sums.push((await openDrill(t.ctx, href)).sumChfMinor);
    expect(sums).toEqual([900_000, 30_000, -10_000, 50_000, -700_000]);
    expect(originOf(months[2]!.href)).toEqual({
      kind: 'financialHealth',
      period: presetPeriod('all-time'),
    });
  });

  it('draws a month with nothing booked at zero, whatever Interval the Period gives', async () => {
    await seed([
      ['2023-01-01', 'salary', 10_000],
      ['2025-05-05', 'salary', 20_000],
    ]);

    const months = chartOf(await readHealth(t.ctx, 'all-time'));

    expect(months).toHaveLength(29);
    expect(months[1]).toMatchObject({ label: 'Feb 2023', amount: 0, isPartial: false });
  });
});
