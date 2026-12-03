import { describe, expect, it } from 'vitest';
import { drillable, drillOf, source } from '@test/support/card';
import { intervalPairsOf } from './bars-flow';
import type { ChartSource } from './chart-data';
import { incomeAndExpenseOf } from './flow-source';
import { runningFlowPoints } from './line-flow';
import { insightFlowOf } from './overview';
import { DEFAULT_REPORT_QUERY } from './report-params';

/** Income and expense by Category group type, as the Cards and the insight read them. */

const pairs = (data: ChartSource) =>
  intervalPairsOf(incomeAndExpenseOf(data).data, incomeAndExpenseOf(data).slots);

describe('incomeAndExpenseOf', () => {
  it('reads an Income and an Expense side every Interval though no income came in', () => {
    const data = drillable(
      source(['2025-01', '2025-02'], ['expense'], [[-600_00], [-900_00]]),
      'month',
      'categoryGroupType',
    );

    const intervals = pairs(data);

    expect(intervals.map(({ key, income, expense }) => ({ key, income, expense }))).toEqual([
      { key: '2025-01', income: 0, expense: 600_00 },
      { key: '2025-02', income: 0, expense: 900_00 },
    ]);
    // An empty Income side opens its own month's Income, and the Expense side its cell.
    expect(drillOf(intervals[1]!.incomeHref).cell).toMatchObject({
      row: '2025-02',
      column: 'income',
    });
    expect(intervals[1]!.expenseHref).toBe('cell:2025-02/expense');
  });

  it('keeps each column what it is whatever its sign, never clamping it', () => {
    // Refunds outweigh spending over the whole range: no sign could tell the columns apart.
    const data = source(
      ['2025-01', '2025-02'],
      ['expense', 'income'],
      [
        [50_00, 100_00],
        [30_00, -200_00],
      ],
    );

    expect(pairs(data).map(({ income, expense }) => ({ income, expense }))).toEqual([
      { income: 100_00, expense: -50_00 },
      { income: -200_00, expense: -30_00 },
    ]);
  });

  it('counts an empty cell as nothing', () => {
    const gaps = source(
      ['2025-01', '2025-02'],
      ['income', 'expense'],
      [
        [1000_00, null],
        [null, -200_00],
      ],
    );

    expect(pairs(gaps).map(({ income, expense }) => [income, expense])).toEqual([
      [1000_00, 0],
      [0, 200_00],
    ]);
  });
});

describe('runningFlowPoints', () => {
  it('reads running totals from the first day, each point opening the days through it', () => {
    const days = drillable(
      source(
        ['2025-03-01', '2025-03-02', '2025-03-03', '2025-03-04'],
        ['income', 'expense'],
        [
          [5000_00, -40_00],
          [null, null],
          // A refund: what went out so far falls.
          [null, 10_00],
          [null, -60_00],
        ],
        { lastIsPartial: true },
      ),
      'day',
      'categoryGroupType',
    );

    const points = runningFlowPoints(incomeAndExpenseOf(days));

    expect(
      points.map(({ key, income, expense, isPartial }) => [key, income, expense, isPartial]),
    ).toEqual([
      ['2025-03-01', 5000_00, 40_00, false],
      // A quiet day keeps the totals flat.
      ['2025-03-02', 5000_00, 40_00, false],
      ['2025-03-03', 5000_00, 30_00, false],
      ['2025-03-04', 5000_00, 90_00, true],
    ]);
    const second = points[1]!;
    expect(drillOf(second.incomeHref).cell).toMatchObject({
      row: { through: '2025-03-02' },
      column: 'income',
    });
    expect(drillOf(second.expenseHref).cell).toMatchObject({
      row: { through: '2025-03-02' },
      column: 'expense',
    });
    expect(drillOf(second.href).cell).toMatchObject({ row: { through: '2025-03-02' } });
    expect(drillOf(second.href).cell.column).toBeUndefined();
  });
});

describe('insightFlowOf', () => {
  const partial = source(
    ['2025-01', '2025-02', '2025-03'],
    ['expense', 'income'],
    [
      [-600_00, 1000_00],
      [-900_00, 1000_00],
      [-30_00, 0],
    ],
    { lastIsPartial: true },
  );

  it('reads each month in and out, and links the latest full month to that month only', () => {
    const flow = insightFlowOf(incomeAndExpenseOf(partial));

    expect(
      flow.months.map(({ key, income, expense, isPartial }) => [key, income, expense, isPartial]),
    ).toEqual([
      ['2025-01', 1000_00, 600_00, false],
      ['2025-02', 1000_00, 900_00, false],
      ['2025-03', 0, 30_00, true],
    ]);
    expect(flow.period).toBe('month');
    expect(flow.latestHref).toBe('row:2025-02');
  });

  it("opens the insight's change on the expense of every full month, subtotalled", () => {
    const data: ChartSource = {
      ...partial,
      drill: {
        query: { ...DEFAULT_REPORT_QUERY, rows: 'month', columns: 'categoryGroupType' },
        origin: { kind: 'recurringPayment' },
      },
    };

    const { changeHref } = insightFlowOf(incomeAndExpenseOf(data));

    expect(drillOf(changeHref)).toMatchObject({
      cell: { row: { except: ['2025-03'] }, column: 'expense', withPeriodSubtotals: true, page: 1 },
      origin: 'recurringPayment',
    });
    // Without Drill-downs there is nothing to open.
    expect(insightFlowOf(incomeAndExpenseOf(partial)).changeHref).toBeNull();
  });
});
