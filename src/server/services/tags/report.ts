import type { PeriodPreset } from '@/lib/analytics/period';
import { readPresetPeriod } from '../analytics/interval-totals';
import type { ServiceContext } from '../context';
import {
  runReportQuery,
  type MoneyDirection,
  type ReportQuery,
  type ReportQueryInput,
} from '../reporting';
import { rankTagCategories, type TagCategoryTotal } from './categories';
import { countTaggedTransferSides, type TagLeftOut } from './left-out';
import { findTag } from './model';
import { readTagTrend, type TagTrend } from './trend';

/** One Tag's report over the Tags page's Period, in CHF minor units, for its detail pane. */
export interface TagReport {
  /** Its Tag total (GLOSSARY), or null when nothing of it falls in the Period. */
  totalMinor: number | null;
  /** The money out behind it (≤ 0): each counted amount by its own sign, a Split line's its own. */
  outMinor: number;
  /** The money in behind it (≥ 0). */
  inMinor: number;
  /** Its Transactions in the Period, a split one counted once. */
  transactionCount: number;
  /** Every Category with a counted amount, largest cost first, Unclassified last. */
  categories: TagCategoryTotal[];
  /** The query each figure was read with: what its Drill-down lists; a Category's is its row. */
  queries: Record<'total' | 'out' | 'in' | 'byCategory', ReportQuery>;
  /** Its net by Interval, from its first counted amount in the Period to its last. */
  trend: TagTrend;
  /** What the Tag total leaves out. */
  leftOut: TagLeftOut;
}

/**
 * One Tag's report over `preset` on `today` (a Swiss calendar day). Each figure is a reporting
 * engine query on the Tag, so it counts what every report counts: each amount converted at its
 * booking date (ADR-0002), a Split line carrying the Tag itself or through its Transaction
 * (ADR-0004), Capital and Unclassified included, Transfer sides left out (ADR-0005).
 */
export async function getTagReport(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
  tagId: string,
): Promise<TagReport> {
  await findTag(ctx.db, tagId);
  const period = await readPresetPeriod(ctx, today, preset);
  const { dates } = period;
  const queryOf = (direction?: MoneyDirection): ReportQueryInput => ({
    dateRange: { kind: 'fixed', ...dates },
    filters: { tagIds: [tagId], direction },
    measure: 'sum',
    includeCapital: true,
  });
  const [net, out, into, byCategory, trend, transferSideCount] = await Promise.all([
    runReportQuery(ctx, queryOf()),
    runReportQuery(ctx, queryOf('out')),
    runReportQuery(ctx, queryOf('in')),
    runReportQuery(ctx, { ...queryOf(), rows: 'category' }),
    readTagTrend(ctx, period, queryOf()),
    countTaggedTransferSides(ctx, tagId, dates),
  ]);
  return {
    totalMinor: net.total,
    outMinor: out.total ?? 0,
    inMinor: into.total ?? 0,
    transactionCount: net.rowCounts[0] ?? 0,
    categories: rankTagCategories(byCategory),
    queries: {
      total: net.query,
      out: out.query,
      in: into.query,
      byCategory: byCategory.query,
    },
    trend,
    leftOut: { dates, transferSideCount, unconvertedCount: net.unconvertedCount },
  };
}
