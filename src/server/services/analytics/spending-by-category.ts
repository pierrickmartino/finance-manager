import type { SpendingByCategoryCard } from '@/lib/analytics/cards';
import { ringSlices } from '@/lib/reporting/ring';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { reportSource, statusOf } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Spending by Category: a ring of the Expense Categories over the whole Period (no
 * Intervals), then the money out still Unclassified as its last part (GLOSSARY); the total in its
 * hole counts both, so Spent = Expense + Unclassified money out (ADR-0047). Unclassified money in
 * is no spending and never nets against it: the Card says how much is left out. Past eight parts the largest Categories stay named and the rest fold into
 * "Other"; Unclassified never does. Signed CHF amounts, as booked: spending is negative and a
 * refund nets within its Category, so one whose refunds outweigh its spending is a counter
 * part. Transfers are left out (a pending candidate is still
 * Unclassified) and Split lines count by their own Category (the reporting engine's base rows).
 */

export const SPENDING_BY_CATEGORY = 'Spending by Category';

export async function spendingByCategory(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<SpendingByCategoryCard> {
  const [report, moneyIn] = await Promise.all([
    runReportQuery(ctx, {
      filters: {
        categoryGroupTypes: ['expense'],
        includeUnclassified: true,
        unclassifiedDirection: 'out',
      },
      dateRange: reading.range,
      rows: 'category',
      columns: null,
    }),
    runReportQuery(ctx, {
      filters: { includeUnclassified: true, direction: 'in' },
      dateRange: reading.range,
    }),
  ]);
  // Every row is an Expense Category but the "none" one: the Unclassified money out.
  const data = reportSource(report, reading);
  return {
    id: 'spending-by-category',
    name: SPENDING_BY_CATEGORY,
    ...statusOf(report),
    slices: ringSlices(data, { includeUnclassified: true }),
    total: { value: data.total, href: data.hrefs.total },
    unclassifiedIn: moneyIn.total ?? 0,
  };
}
