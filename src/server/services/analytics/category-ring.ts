import type { LinkedTotal } from '@/lib/analytics/cards';
import { ringSlices, type RingSlice } from '@/lib/reporting/ring';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { reportSource, statusOf } from './figures';
import type { AnalyticsReading } from './reading';

/** The Unclassified money each type of Category counts, and the direction it leaves out. */
const UNCLASSIFIED = {
  income: { counted: 'in', leftOut: 'out' },
  expense: { counted: 'out', leftOut: 'in' },
} as const;

/** The Transactions a ring counts: its type's, and the Unclassified money going their way. */
export const categoryRingFilters = (type: keyof typeof UNCLASSIFIED) => ({
  categoryGroupTypes: [type],
  includeUnclassified: true,
  unclassifiedDirection: UNCLASSIFIED[type].counted,
});

export interface CategoryRing {
  isEmpty: boolean;
  unconvertedCount: number;
  slices: RingSlice[];
  total: LinkedTotal;
  /** The Unclassified money the other way, signed as booked: never in the ring. */
  unclassifiedLeftOut: number;
}

/**
 * What Income by Category and Spending by Category read: a ring of one type's Categories over the
 * whole Period (no Intervals), then the money going their way still Unclassified as its last part
 * (GLOSSARY); the total in its hole counts both (ADR-0047). Unclassified money going the other
 * way never nets against it: it is returned apart. Past the ring's named parts the rest fold into
 * "Other"; Unclassified never does. Signed CHF amounts, as booked, netting within each Category,
 * so one whose net runs against the total is a counter part. Transfers are left out (a pending
 * candidate is still Unclassified) and Split lines count by their own Category (the reporting
 * engine's base rows).
 */
export async function categoryRing(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  type: keyof typeof UNCLASSIFIED,
): Promise<CategoryRing> {
  const { leftOut } = UNCLASSIFIED[type];
  const [report, otherWay] = await Promise.all([
    runReportQuery(ctx, {
      filters: categoryRingFilters(type),
      dateRange: reading.range,
      rows: 'category',
      columns: null,
    }),
    runReportQuery(ctx, {
      filters: { includeUnclassified: true, direction: leftOut },
      dateRange: reading.range,
    }),
  ]);
  // Every row is a Category of the type but the "none" one: the Unclassified money counted.
  const data = reportSource(report, reading);
  return {
    ...statusOf(report),
    slices: ringSlices(data, { includeUnclassified: true }),
    total: { value: data.total, href: data.hrefs.total },
    unclassifiedLeftOut: otherWay.total ?? 0,
  };
}
