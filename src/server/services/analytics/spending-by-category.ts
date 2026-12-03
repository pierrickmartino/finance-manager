import type { SpendingByCategoryCard } from '@/lib/analytics/cards';
import { ringSlices } from '@/lib/reporting/ring';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { reportSource, statusOf } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Spending by Category: a ring of the Expense Categories over the whole Period (no
 * Intervals), the total in its hole, the seven largest named and the rest folded into "Other".
 * Signed CHF amounts, as booked: spending is negative and a refund nets within its Category, so
 * one whose refunds outweigh its spending is a counter part. Transfers are left out and Split
 * lines count by their own Category (the reporting engine's base rows).
 */

export const SPENDING_BY_CATEGORY = 'Spending by Category';

export async function spendingByCategory(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<SpendingByCategoryCard> {
  const report = await runReportQuery(ctx, {
    filters: { categoryGroupTypes: ['expense'] },
    dateRange: reading.range,
    rows: 'category',
    columns: null,
  });
  // The type filter leaves no Unclassified bucket: every row is an Expense Category.
  const data = reportSource(report, reading);
  return {
    id: 'spending-by-category',
    name: SPENDING_BY_CATEGORY,
    ...statusOf(report),
    slices: ringSlices(data),
    total: { value: data.total, href: data.hrefs.total },
  };
}
