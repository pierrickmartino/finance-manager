import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, openDrill, originOf, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { openTestAccount } from '@test/support/tax';
import { presetPeriod } from '@/lib/analytics/period';
import { type FinancialHealth, keyIndicators } from '@/lib/financial-health/indicator';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';

/**
 * Financial health's Income stability. Today is 20 May 2025: Last 90 days starts on 20 February,
 * and its Comparison period on 22 November 2024.
 */

const t = setupTestDatabase();

type CategoryName = 'salary' | 'rent' | 'groceries';
type Row = readonly [bookingDate: string, category: CategoryName | null, amountMinor: number];

let account: Account;
let categoryIds: Record<CategoryName, string>;

beforeEach(async () => {
  fixToday('2025-05-20');
  account = await openTestAccount(t.ctx, 'UBS');
  const { id: income } = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const { id: living } = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const category = async (groupId: string, name: string) =>
    (await createCategory(t.ctx, { groupId, name })).id;
  categoryIds = {
    salary: await category(income, 'Salary'),
    rent: await category(income, 'Rent received'),
    groceries: await category(living, 'Groceries'),
  };
});

afterEach(() => {
  vi.useRealTimers();
});

const seed = (rows: readonly Row[], on: Account = account) =>
  seedClassified(
    t.ctx,
    on,
    rows.map(([bookingDate, category, amountMinor]) => ({
      bookingDate,
      amountMinor,
      ...(category && { classify: { categoryId: categoryIds[category] } }),
    })),
  );

const read = async (id: string, preset?: Parameters<typeof readHealth>[1]) =>
  indicatorOf(await readHealth(t.ctx, preset), id);

describe('Income growth', () => {
  it('is the % against the Comparison period, with the CHF change beside it', async () => {
    await seed([
      ['2024-11-22', 'salary', 80_000],
      ['2025-03-25', 'salary', 90_000],
      ['2025-04-25', 'rent', 10_000],
    ]);

    const growth = await read('incomeGrowth');

    expect(growth).toMatchObject({
      dimension: 'incomeStability',
      label: 'Income growth',
      value: { unit: 'percent', amount: 0.25 },
      reference: { kind: 'period', from: '2025-02-20', to: '2025-05-20' },
      earlier: { unit: 'chf', amount: 80_000 },
      change: { unit: 'chf', amount: 20_000, percent: null, direction: 'up', isGood: true },
      comparisonNote: null,
      confidence: { level: 'complete', reasons: [] },
    });
    expect((await openDrill(t.ctx, growth.href)).total).toBe(3);
    expect(originOf(growth.href!)).toEqual({
      kind: 'financialHealth',
      period: presetPeriod('rolling-90-days'),
    });
    const sums = await Promise.all(
      growth.calculation.inputs.map(
        async ({ href }) => (await openDrill(t.ctx, href!)).sumChfMinor,
      ),
    );
    expect(sums).toEqual([100_000, 80_000]);
  });

  it('is minus 100% when Income stops', async () => {
    await seed([
      ['2024-11-22', 'salary', 80_000],
      ['2025-03-25', 'groceries', -5_000],
    ]);

    expect(await read('incomeGrowth')).toMatchObject({
      value: { unit: 'percent', amount: -1 },
      change: { amount: -80_000, isGood: false },
    });
  });

  it.each([
    ['zero', 'groceries', -5_000, 100_000, 'Income was zero over the Comparison period.'],
    ['negative', 'salary', -5_000, 105_000, 'Income was negative over the Comparison period.'],
    [
      'over 1000% away',
      'salary',
      9_000,
      91_000,
      "Income is too far from the Comparison period's for a % to say.",
    ],
  ] as const)(
    'has no % but keeps the CHF change when the earlier Income is %s',
    async (_, category, amountMinor, change, reason) => {
      await seed([
        ['2024-11-22', category, amountMinor],
        ['2025-03-25', 'salary', 100_000],
      ]);

      expect(await read('incomeGrowth')).toMatchObject({
        value: null,
        change: { unit: 'chf', amount: change, percent: null },
        confidence: { level: 'unavailable', reasons: [{ text: reason }] },
      });
    },
  );

  it('has no % when Income turned negative', async () => {
    await seed([
      ['2024-11-22', 'salary', 80_000],
      ['2025-03-25', 'salary', -20_000],
    ]);

    expect(await read('incomeGrowth')).toMatchObject({
      value: null,
      change: { amount: -100_000, percent: null },
      confidence: { reasons: [{ text: 'Income is negative over this Period.' }] },
    });
  });

  it('is unavailable, and says why, when the Transactions leave the Comparison period uncovered', async () => {
    await seed([['2025-02-01', 'salary', 100_000]]);

    expect(await read('incomeGrowth')).toMatchObject({
      value: null,
      earlier: null,
      change: null,
      comparisonNote: 'Not compared: Transactions start 1 Feb 2025',
      confidence: {
        level: 'unavailable',
        reasons: [{ text: 'Not compared: Transactions start 1 Feb 2025.' }],
      },
      calculation: { inputs: [{ label: 'Income' }, { value: null }] },
    });
  });

  it('is Partial for Unclassified money in the Comparison period alone, which it leaves out', async () => {
    await seed([
      ['2024-11-22', 'salary', 80_000],
      ['2024-12-22', null, 50_000],
      ['2025-03-25', 'salary', 100_000],
    ]);

    expect(await read('incomeGrowth')).toMatchObject({
      value: { amount: 0.25 },
      confidence: { level: 'partial', reasons: [{ value: { unit: 'chf', amount: 50_000 } }] },
    });
  });

  it('is not compared when no earlier Income has an FX rate: unknown is not zero', async () => {
    const foreign = await openTestAccount(t.ctx, 'Foreign', { currency: 'USD' });
    await seed([
      ['2024-11-22', 'groceries', -5_000],
      ['2025-03-25', 'salary', 100_000],
    ]);
    await seed([['2024-12-22', 'salary', 90_000]], foreign);

    expect(await read('incomeGrowth')).toMatchObject({
      value: null,
      earlier: null,
      change: null,
      comparisonNote: 'Not compared: no FX rate',
    });
  });

  it('stands in the key indicator row', async () => {
    await seed([['2025-03-25', 'salary', 100_000]]);

    expect(keyIndicators(await readHealth(t.ctx)).map(({ id }) => id)).toContain('incomeGrowth');
  });
});

describe("Largest Income Category's share", () => {
  it('is the largest positive Income Category over Income, and says it is of Income', async () => {
    await seed([
      ['2025-02-25', 'salary', 50_000],
      ['2025-03-25', 'salary', 30_000],
      ['2025-04-25', 'rent', 20_000],
      ['2025-04-26', 'groceries', -90_000],
    ]);

    const share = await read('largestIncomeCategoryShare');

    expect(share).toMatchObject({
      dimension: 'incomeStability',
      label: "Largest Income Category's share of Income",
      value: { unit: 'percent', amount: 0.8 },
      reference: { kind: 'period', from: '2025-02-25', to: '2025-05-20' },
      earlier: null,
      change: null,
      confidence: { level: 'complete' },
      calculation: {
        inputs: [
          {
            label: 'Largest Income Category: Pay › Salary',
            value: { unit: 'chf', amount: 80_000 },
          },
          { label: 'Income', value: { unit: 'chf', amount: 100_000 } },
        ],
      },
    });
    expect((await openDrill(t.ctx, share.href)).sumChfMinor).toBe(80_000);
  });

  it('can pass 100% when another Category nets negative', async () => {
    await seed([
      ['2025-03-25', 'salary', 100_000],
      ['2025-04-25', 'rent', -20_000],
    ]);

    expect((await read('largestIncomeCategoryShare')).value).toEqual({
      unit: 'percent',
      amount: 1.25,
    });
  });

  it('leaves Unclassified money in out of both sides', async () => {
    await seed([
      ['2025-03-25', 'salary', 75_000],
      ['2025-04-25', 'rent', 25_000],
      ['2025-04-26', null, 300_000],
    ]);

    expect(await read('largestIncomeCategoryShare')).toMatchObject({
      value: { amount: 0.75 },
      confidence: { level: 'partial', reasons: [{ value: { unit: 'chf', amount: 300_000 } }] },
    });
  });

  it.each([
    ['zero', [['2025-03-25', 'groceries', -5_000]], 'Income is zero over this Period.'],
    [
      'negative',
      [
        ['2025-03-25', 'salary', 5_000],
        ['2025-03-26', 'rent', -9_000],
      ],
      'Income is negative over this Period.',
    ],
  ] as const)('is unavailable when Income is %s', async (_, rows, reason) => {
    await seed(rows);

    expect(await read('largestIncomeCategoryShare')).toMatchObject({
      value: null,
      confidence: { level: 'unavailable', reasons: [{ text: reason }] },
    });
  });
});

/**
 * From 15 January to 10 May. Complete months: February 1'000, March 500, April 800. January and May
 * are partial, and would be the highest and the lowest if they counted.
 */
const THREE_COMPLETE: readonly Row[] = [
  ['2025-01-15', 'salary', 900_000],
  ['2025-02-05', 'salary', 100_000],
  ['2025-03-01', 'salary', 40_000],
  ['2025-03-31', 'rent', 10_000],
  ['2025-04-10', 'salary', 80_000],
  ['2025-04-11', 'groceries', -30_000],
  ['2025-05-10', 'salary', 1],
];

describe('Lowest and highest monthly Income', () => {
  it('are among the complete months only, and open their month', async () => {
    await seed(THREE_COMPLETE);

    const health = await readHealth(t.ctx, 'all-time');
    const lowest = indicatorOf(health, 'lowestMonthlyIncome');
    const highest = indicatorOf(health, 'highestMonthlyIncome');

    expect(lowest).toMatchObject({
      dimension: 'incomeStability',
      label: 'Lowest monthly Income',
      value: { unit: 'chf', amount: 50_000 },
      reference: { label: 'Over 3 complete months', from: '2025-02-01', to: '2025-04-30' },
      calculation: {
        inputs: [
          { label: 'Income in Mar 2025', value: { unit: 'chf', amount: 50_000 } },
          { label: 'Complete months', value: { unit: 'count', amount: 3 } },
        ],
      },
    });
    expect(highest).toMatchObject({
      label: 'Highest monthly Income',
      value: { unit: 'chf', amount: 100_000 },
      calculation: { inputs: [{ label: 'Income in Feb 2025' }, {}] },
    });
    expect((await openDrill(t.ctx, lowest.href)).total).toBe(2);
    expect((await openDrill(t.ctx, highest.href)).sumChfMinor).toBe(100_000);
  });

  it('counts a complete month with nothing booked as zero', async () => {
    await seed([
      ['2025-01-01', 'salary', 100_000],
      ['2025-02-01', 'salary', 100_000],
      ['2025-04-01', 'salary', 100_000],
    ]);

    expect((await read('lowestMonthlyIncome', 'all-time')).value).toEqual({
      unit: 'chf',
      amount: 0,
    });
  });

  it('are unavailable with under 3 complete months, and none is marked', async () => {
    await seed([['2025-03-01', 'salary', 100_000]]);

    const health = await readHealth(t.ctx, 'all-time');

    for (const id of ['lowestMonthlyIncome', 'highestMonthlyIncome']) {
      expect(indicatorOf(health, id)).toMatchObject({
        value: null,
        confidence: {
          level: 'unavailable',
          reasons: [{ text: 'It needs at least 3 complete months in the Period: there are 2.' }],
        },
      });
    }
    expect(chartOf(health).map(({ marks }) => marks)).toEqual([undefined, undefined, undefined]);
  });
});

const chartOf = (health: FinancialHealth) => dimensionOf(health, 'incomeStability').monthlyIncome;

describe('Income per month', () => {
  it('gives every month of the Period, its lowest and highest complete ones marked', async () => {
    await seed(THREE_COMPLETE);

    const months = chartOf(await readHealth(t.ctx, 'all-time'));

    expect(months.map(({ label, amount, marks }) => [label, amount, marks])).toEqual([
      ['Jan 2025', 900_000, undefined],
      ['Feb 2025', 100_000, ['highest']],
      ['Mar 2025', 50_000, ['lowest']],
      ['Apr 2025', 80_000, undefined],
      ['May 2025', 1, undefined],
    ]);
  });

  it('marks the latest month when several share the amount', async () => {
    await seed([
      ['2025-02-01', 'salary', 100_000],
      ['2025-03-01', 'salary', 100_000],
      ['2025-04-01', 'salary', 100_000],
    ]);

    const months = chartOf(await readHealth(t.ctx, 'all-time'));

    expect(months.filter(({ marks }) => marks)).toMatchObject([
      { label: 'Apr 2025', marks: ['lowest', 'highest'] },
    ]);
  });
});

describe('Income composition', () => {
  it("links to Analytics' Income by Category over the same Period", async () => {
    await seed([['2025-03-25', 'salary', 100_000]]);

    const { dimensions } = await readHealth(t.ctx);

    expect(dimensionOf({ dimensions }, 'incomeStability').incomeByCategoryHref).toBe(
      '/analytics?period=rolling-90-days#card-analytics-income-by-category',
    );
  });
});
