import { monthIndex, monthStart } from '@/lib/dates';
import type { ServiceContext } from '../context';
import { runReportQuery, type ReportTable } from '../reporting';
import { insightFlowOf, type InsightFlow } from '@/lib/reporting/overview';
import { reportSource, statusOf, type SectionStatus } from './figures';
import { readingOf, type AnalyticsReading } from './reading';

/**
 * Spending insights (`lastCompleteMonthInsights`) does not follow the Period (ADR-0016): it sets
 * the last complete month's spending against the months before it, from each month's income and
 * what it spent (`incomeAndSpendingByInterval`): Expense plus the money out still Unclassified, as
 * Spending by Category counts it (ADR-0047).
 *
 * Intervals before the first one with income or expense are left out: they are no basis for a
 * judgement, but an empty interval after it counts as spending nothing.
 */

export const SPENDING_INSIGHTS = 'Spending insights';

/** The report from its first interval with income or expense on; all of it when none has any. */
function fromFirstData(report: ReportTable): ReportTable {
  const first = report.cells.findIndex((row) => row.some((value) => value !== null));
  if (first <= 0) return report;
  return {
    ...report,
    rows: report.rows.slice(first),
    cells: report.cells.slice(first),
    rowTotals: report.rowTotals.slice(first),
  };
}

/** How many complete months the insight reads: the last one, judged against those before it. */
const INSIGHT_MONTHS = 12;

/**
 * What the insight reads, whatever the Period: by month, the INSIGHT_MONTHS complete months
 * before today's, then this month to date (never judged). It keeps the reading's Period, so its
 * Drill-downs lead back to the Period the page is read over.
 */
function insightReading(reading: AnalyticsReading): AnalyticsReading {
  const from = monthStart(monthIndex(reading.to) - INSIGHT_MONTHS);
  return {
    ...readingOf({ kind: 'custom', from }, reading.to),
    period: reading.period,
    page: reading.page,
  };
}

/**
 * The income, the expense and the Unclassified money out of each interval of a reading, by
 * Category group type (Unclassified in the `null` column): what the insight reads.
 */
function incomeAndSpendingByInterval(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<ReportTable> {
  return runReportQuery(ctx, {
    filters: {
      categoryGroupTypes: ['income', 'expense'],
      includeUnclassified: true,
      unclassifiedDirection: 'out',
    },
    dateRange: reading.range,
    rows: reading.grain,
    columns: 'categoryGroupType',
  });
}

/** Spending insights' figures: its months' income and spending, null with nothing in them. */
export interface SpendingInsights extends SectionStatus {
  flow: InsightFlow | null;
}

/** Spending insights: the last complete month against the months before it, whatever the Period. */
export async function lastCompleteMonthInsights(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<SpendingInsights> {
  const insight = insightReading(reading);
  const report = await incomeAndSpendingByInterval(ctx, insight);
  const status = statusOf(report);
  if (status.isEmpty) return { ...status, flow: null };
  const data = reportSource(fromFirstData(report), insight);
  return { ...status, flow: insightFlowOf(data) };
}
