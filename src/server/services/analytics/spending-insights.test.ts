import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fixToday,
  loadSection,
  openDrill,
  originOf,
  seedAccount,
  seedClassified,
} from '@test/support/analytics';
import { MONTHLY, QUARTERLY, YEARLY } from '@test/support/periods';

import { presetPeriod, PERIOD_PRESETS, periodLabel, type Period } from '@/lib/analytics/period';
import { spendingBars, spendingInsight } from '@/lib/reporting/overview';
import { setupTestDatabase } from '@test/support/db';
import { createCategory, createCategoryGroup } from '../categories';

/**
 * Analytics' Spending insights (spec #170, user stories 18-22; ticket #176; spec #204, ticket
 * #236).
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

interface Booking {
  date: string;
  /** Signed CHF minor units: income positive, expense negative. */
  amount: number;
}

/** Bookings classified as income (positive) or expense (negative) on one Account. */
async function seed(bookings: Booking[]): Promise<void> {
  const pay = await createCategoryGroup(t.ctx, { name: 'Income', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const salary = await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' });
  const groceries = await createCategory(t.ctx, { groupId: living.id, name: 'Groceries' });
  const account = await seedAccount(t.ctx, 'UBS');
  await seedClassified(
    t.ctx,
    account,
    bookings.map(({ date, amount }) => ({
      bookingDate: date,
      amountMinor: amount,
      classify: { categoryId: (amount > 0 ? salary : groceries).id },
    })),
  );
}

/**
 * Today is 20 March 2025. Spending of 600.00 in June 2023, 200.00 in August 2024, 100.00 in
 * December 2024, 300.00 in January, 400.00 in February and 50.00 in March (to date). Income of
 * 1,500.00 in June 2023, 500.00 in December 2024 and 1,000.00 in each of January, February and
 * March.
 */
const DATASET: Booking[] = [
  { date: '2023-06-12', amount: -60_000 },
  { date: '2023-06-25', amount: 150_000 },
  { date: '2024-08-08', amount: -20_000 },
  { date: '2024-12-09', amount: -10_000 },
  { date: '2024-12-24', amount: 50_000 },
  { date: '2025-01-14', amount: -30_000 },
  { date: '2025-01-25', amount: 100_000 },
  { date: '2025-02-11', amount: -40_000 },
  { date: '2025-02-25', amount: 100_000 },
  { date: '2025-03-05', amount: -5_000 },
  { date: '2025-03-10', amount: 100_000 },
];

/** The insight the insight Card tells from the section's flow, and the flow itself. */
async function insightAt(view: Period) {
  const card = await loadSection(t.ctx, view, 'spendingInsights');
  const { flow } = card;
  return { card, flow, insight: flow && spendingInsight(flow.months, flow.period) };
}

describe('Spending insights', () => {
  it('by month, sets the latest complete month against the complete months before it', async () => {
    fixToday('2025-03-20');
    await seed(DATASET);

    const { flow, insight } = await insightAt(MONTHLY);

    expect(flow?.period).toBe('month');
    // The months with data start in August: 200, 0, 0, 0, 100 and 300 average 100.00, so
    // February's 400.00 is 300% above. Income 2,500.00 against spending 1,000.00 from August to
    // February: 60% kept. March, to date, is not judged.
    expect(insight).toEqual({
      headline: 'Spending in Feb 2025',
      detail: [
        'Feb 2025 came in ',
        '300% above',
        ' the average of the 6 months before. Over these 7 months you kept 60% of what came in.',
      ],
    });
  });

  it('judges the last complete month under every Period, whatever its start or grain', async () => {
    fixToday('2025-03-20');
    await seed(DATASET);

    const monthly = await insightAt(MONTHLY);
    const periods: Period[] = [
      ...PERIOD_PRESETS.map(presetPeriod),
      { kind: 'custom', from: '2025-03-01' },
      { kind: 'custom', from: '2023-01-01' },
    ];

    for (const period of periods) {
      const { flow, insight } = await insightAt(period);
      // From 1 March there is no complete month, Since 2021 reads by year: the insight still names
      // February 2025, against the months before it.
      const label = periodLabel(period, '2025-03-20');
      expect(flow?.period, label).toBe('month');
      expect(insight, label).toEqual(monthly.insight);
      expect(insight?.detail[0], label).toBe('Feb 2025 came in ');
    }
  });

  it('charts the complete intervals from the first with data, against the average of the ones before the latest', async () => {
    fixToday('2025-03-20');
    await seed(DATASET);

    const { flow } = await insightAt(MONTHLY);
    const chart = spendingBars(flow!.months)!;

    expect(chart.bars.map((bar) => [bar.label, bar.spent, bar.isLatest])).toEqual([
      ['Aug 2024', 20_000, false],
      ['Sep 2024', 0, false],
      ['Oct 2024', 0, false],
      ['Nov 2024', 0, false],
      ['Dec 2024', 10_000, false],
      ['Jan 2025', 30_000, false],
      ['Feb 2025', 40_000, true],
    ]);
    // February is the tallest; the average line sits at a quarter of it.
    expect(chart.averageShare).toBe(0.25);
    // March is still running: in the flow, never charted nor judged.
    expect(flow!.months.at(-1)).toMatchObject({
      label: 'Mar 2025',
      isPartial: true,
      spent: 5_000,
    });
  });

  it('gives no insight with fewer than two complete months with data, under every Period', async () => {
    fixToday('2025-03-20');
    // February is the only complete month with data, whatever the Period's grain.
    await seed([
      { date: '2025-02-11', amount: -40_000 },
      { date: '2025-02-25', amount: 100_000 },
      { date: '2025-03-05', amount: -5_000 },
    ]);

    for (const view of [MONTHLY, QUARTERLY, YEARLY]) {
      const { card, insight } = await insightAt(view);
      expect(insight, periodLabel(view, '2025-03-20')).toBeNull();
      expect(card.isEmpty).toBe(false);
    }
  });

  it('judges spending with no income, leaving out the share kept', async () => {
    fixToday('2025-03-20');
    // Spending only: 300.00 in January, 400.00 in February.
    await seed([
      { date: '2025-01-14', amount: -30_000 },
      { date: '2025-02-11', amount: -40_000 },
    ]);

    const { insight } = await insightAt(MONTHLY);

    expect(insight).toEqual({
      headline: 'Spending in Feb 2025',
      detail: ['Feb 2025 came in ', '33% above', ' the month before.'],
    });
  });

  it('is empty with no income or expense in the months it reads', async () => {
    fixToday('2025-03-20');

    const { card, flow } = await insightAt(QUARTERLY);

    expect(card.isEmpty).toBe(true);
    expect(flow).toBeNull();
  });

  it('counts the money out still Unclassified as spent, each bar opening what it says', async () => {
    fixToday('2025-03-20');
    await seed(DATASET);
    const post = await seedAccount(t.ctx, 'Post');
    // January's rent is not classified yet, nor is a receipt, which is no spending.
    await seedClassified(t.ctx, post, [
      { bookingDate: '2025-01-05', amountMinor: -90_000 },
      { bookingDate: '2025-01-06', amountMinor: 70_000 },
    ]);

    const { flow } = await insightAt(MONTHLY);
    const january = flow!.months.find((month) => month.label === 'Jan 2025')!;

    expect(january).toMatchObject({ income: 100_000, spent: 120_000, unclassified: 90_000 });
    expect((await openDrill(t.ctx, january.spentHref)).value).toBe(-120_000);
  });

  it('opens a Drill-down behind the change and the last complete month, back to the same Period', async () => {
    fixToday('2025-03-20');
    await seed(DATASET);

    for (const view of [MONTHLY, QUARTERLY, YEARLY]) {
      const { flow } = await insightAt(view);
      const complete = flow!.months.filter((month) => !month.isPartial);
      // "See the Transactions": the latest complete interval's income and expense.
      const latest = await openDrill(t.ctx, flow!.latestHref);
      expect(latest.value).toBe(complete.at(-1)!.income - complete.at(-1)!.spent);
      expect(originOf(flow!.latestHref!)).toEqual({
        kind: 'analytics',
        page: { period: view, cardPeriods: {} },
      });
      // The change's working: every complete interval's spending, subtotalled per interval.
      const working = await openDrill(t.ctx, flow!.changeHref);
      expect(working.sumChfMinor).toBe(0 - complete.reduce((sum, month) => sum + month.spent, 0));
      const current = flow!.months.at(-1)!;
      expect(current.isPartial).toBe(true);
      expect(working.subtotals?.map((interval) => interval.key)).not.toContain(current.key);
    }
  });
});
