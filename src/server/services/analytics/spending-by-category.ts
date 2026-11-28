import type { ServiceContext } from '../context';
import { runWidgetQuery } from '../reporting';
import { analyticsCard, reportSource, statusOf, type AnalyticsCard } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Spending by Category, drawn as the Dashboard's card for a Donut Widget: a ring of
 * the Expense Categories over the whole Period (no Intervals), the total in its hole, the seven
 * largest named and the rest folded into "Other". Signed CHF amounts, as booked: spending is
 * negative and a refund nets within its Category, so one whose refunds outweigh its spending is
 * a counter part. Transfers are left out and Split lines count by their own Category (the
 * reporting engine's base rows).
 */

export const SPENDING_BY_CATEGORY = 'Spending by Category';

export async function spendingByCategory(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<AnalyticsCard> {
  const report = await runWidgetQuery(ctx, {
    filters: { categoryGroupTypes: ['expense'] },
    dateRange: reading.range,
    rows: 'category',
    columns: null,
  });
  return analyticsCard({
    id: 'spending-by-category',
    name: SPENDING_BY_CATEGORY,
    visualisation: 'donut',
    rows: 'category',
    // The type filter leaves no Unclassified bucket: every row is an Expense Category.
    data: reportSource(report, reading),
    status: statusOf(report),
  });
}
