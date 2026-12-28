import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fixToday,
  loadSection,
  openDrill,
  originOf,
  seedAccount,
  seedClassified,
} from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { presetPeriod } from '@/lib/analytics/period';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';

/**
 * Financial health's Profitability (GLOSSARY: Profit, Profit rate). Today is 20 May 2025: Last 90
 * days reads 20 February to 20 May, compared with 22 November to 19 February.
 */

const t = setupTestDatabase();

type Row = readonly [bookingDate: string, category: 'salary' | 'groceries', amountMinor: number];

let account: Account;
let categoryIds: Record<'salary' | 'groceries', string>;

beforeEach(async () => {
  fixToday('2025-05-20');
  account = await seedAccount(t.ctx, 'UBS');
  const pay = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  categoryIds = {
    salary: (await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' })).id,
    groceries: (await createCategory(t.ctx, { groupId: living.id, name: 'Groceries' })).id,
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
      classify: { categoryId: categoryIds[category] },
    })),
  );

/** A Profit of 300.00 on an Income of 1'000.00, after one of 200.00 on 800.00. */
const TWO_STRETCHES: readonly Row[] = [
  ['2024-11-22', 'salary', 80_000],
  ['2025-01-10', 'groceries', -60_000],
  ['2025-03-25', 'salary', 100_000],
  ['2025-04-10', 'groceries', -70_000],
];

describe('Profit', () => {
  it("is the Profit and loss's over the same Period, with its change", async () => {
    await seed(TWO_STRETCHES);

    const profit = indicatorOf(await readHealth(t.ctx), 'profit');
    const { rows } = await loadSection(t.ctx, presetPeriod('rolling-90-days'), 'profitAndLoss');

    expect(profit).toMatchObject({
      dimension: 'profitability',
      label: 'Profit',
      value: { unit: 'chf', amount: 30_000 },
      reference: { kind: 'period', from: '2025-02-20', to: '2025-05-20' },
      earlier: { unit: 'chf', amount: 20_000 },
      change: { unit: 'chf', amount: 10_000, percent: 0.5, label: 'vs 22 Nov 2024 – 19 Feb' },
      comparisonNote: null,
      assessment: 'neutral',
      confidence: { level: 'complete', reasons: [] },
    });
    expect(rows.find(({ id }) => id === 'profit')!.value).toBe(30_000);
  });
});

describe('Profit rate', () => {
  it('is Profit as a share of Income, its change in percentage points', async () => {
    await seed(TWO_STRETCHES);

    const rate = indicatorOf(await readHealth(t.ctx), 'profitRate');

    expect(rate.value).toEqual({ unit: 'percent', amount: 0.3 });
    expect(rate.earlier).toEqual({ unit: 'percent', amount: 0.25 });
    expect(rate.change).toMatchObject({
      unit: 'percentagePoints',
      percent: null,
      direction: 'up',
      isGood: true,
      label: 'vs 22 Nov 2024 – 19 Feb',
    });
    expect(rate.change!.amount).toBeCloseTo(0.05, 10);
  });

  it('gives its formula and the Income and Profit it is worked out from', async () => {
    await seed(TWO_STRETCHES);

    const { calculation } = indicatorOf(await readHealth(t.ctx), 'profitRate');

    expect(calculation.formula).toBe('Profit ÷ Income');
    expect(calculation.inputs).toMatchObject([
      { label: 'Profit', value: { unit: 'chf', amount: 30_000 } },
      { label: 'Income', value: { unit: 'chf', amount: 100_000 } },
    ]);
    expect(calculation.limits).not.toHaveLength(0);
  });

  it('opens the Transactions behind it, leading back to Financial health over its Period', async () => {
    await seed(TWO_STRETCHES);

    const rate = indicatorOf(await readHealth(t.ctx), 'profitRate');

    expect((await openDrill(t.ctx, rate.href)).sumChfMinor).toBe(30_000);
    expect((await openDrill(t.ctx, rate.change!.href)).total).toBe(4);
    for (const href of [rate.href!, rate.change!.href!]) {
      expect(originOf(href)).toEqual({
        kind: 'financialHealth',
        period: presetPeriod('rolling-90-days'),
      });
    }
  });

  it('is zero when Income equals Expense, which is not unavailable', async () => {
    await seed([
      ['2025-03-25', 'salary', 50_000],
      ['2025-04-10', 'groceries', -50_000],
    ]);

    const rate = indicatorOf(await readHealth(t.ctx), 'profitRate');

    expect(rate.value).toEqual({ unit: 'percent', amount: 0 });
    expect(rate.confidence.level).toBe('complete');
  });

  it.each([
    ['zero', [['2025-04-10', 'groceries', -50_000]], 'Income is zero over this Period.'],
    ['negative', [['2025-04-10', 'salary', -50_000]], 'Income is negative over this Period.'],
  ] as const)('is unavailable when Income is %s, and says so', async (_, rows, reason) => {
    await seed(rows);

    const health = await readHealth(t.ctx);
    const rate = indicatorOf(health, 'profitRate');

    expect(rate).toMatchObject({
      value: null,
      earlier: null,
      change: null,
      confidence: { level: 'unavailable', reasons: [{ text: reason }] },
    });
    expect(indicatorOf(health, 'profit').value).toEqual({ unit: 'chf', amount: -50_000 });
  });

  it('is not compared, and says why, when the Transactions start too late', async () => {
    await seed([
      ['2025-01-10', 'salary', 80_000],
      ['2025-03-25', 'salary', 100_000],
    ]);

    const rate = indicatorOf(await readHealth(t.ctx), 'profitRate');

    expect(rate).toMatchObject({
      value: { unit: 'percent', amount: 1 },
      earlier: null,
      change: null,
      comparisonNote: 'Not compared: Transactions start 10 Jan 2025',
    });
  });

  it.each([
    ['zero', 'groceries', 'Not compared: Income was zero over the Comparison period'],
    ['negative', 'salary', 'Not compared: Income was negative over the Comparison period'],
  ] as const)(
    'is not compared, and says why, when Income was %s over a covered Comparison period',
    async (_, category, note) => {
      await seed([
        ['2024-11-22', category, -10_000],
        ['2025-03-25', 'salary', 100_000],
      ]);

      const health = await readHealth(t.ctx);

      expect(indicatorOf(health, 'profitRate')).toMatchObject({
        value: { unit: 'percent', amount: 1 },
        earlier: null,
        change: null,
        comparisonNote: note,
      });
      // The CHF amounts still compare.
      expect(indicatorOf(health, 'profit').change!.amount).toBe(110_000);
    },
  );
});
