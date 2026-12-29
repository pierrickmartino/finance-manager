import { analyticsDrillUrl } from '@/lib/analytics/links';
import type { CategoryChange, CategoryChanges } from '@/lib/financial-health/spending';
import { percentOf } from '@/lib/reporting/percent-of';
import { NO_FX_RATE_NOTE } from '../analytics/card-comparison';
import {
  bothStretchesQuery,
  comparesFlows,
  flowsComparisonNote,
} from '../analytics/key-figure-change';
import { runReportQuery, type ReportTable } from '../reporting';
import { reportQueryInput, type ReportQueryInput } from '../reporting/query';
import type { HealthReading } from './reading';
import { SPENDING_STRUCTURE } from './thresholds';

/**
 * Expense by Category, over the Period and its Comparison period, as every Category report counts
 * it: net of refunds within a Category, Split lines under their own, Transfers left out. Unlike
 * Spending by Category it leaves Unclassified money out, so the Categories add up to Expense.
 */

const EXPENSE_FILTERS = { categoryGroupTypes: ['expense' as const] };

/** One Category's Expense, spending positive, in CHF minor units; 0 with nothing booked. */
export interface ExpenseCategory {
  key: string;
  /** With its Category group: "Living › Rent". */
  label: string;
  now: number;
  earlier: number;
  /** Its Transactions over the Period. */
  nowHref: string;
  /** Its Transactions of both stretches. */
  bothHref: string;
}

export interface ExpenseCategories {
  /** Every Category with Expense in either stretch. */
  all: readonly ExpenseCategory[];
  /** Why the stretches are not compared, `earlier` then being 0; null when they are. */
  note: string | null;
}

const byCategory = (dateRange: ReportQueryInput['dateRange']): ReportQueryInput => ({
  filters: EXPENSE_FILTERS,
  dateRange,
  rows: 'category',
  columns: null,
});

/** Its Transactions all lack an FX rate: its Expense is unknown, not zero. */
const isUnknown = ({ total, unconvertedCount }: ReportTable): boolean =>
  total === null && unconvertedCount > 0;

/** Each Category's label and Expense, by id. */
const expenseById = ({
  rows,
  rowTotals,
}: Pick<ReportTable, 'rows' | 'rowTotals'>): Map<string, { label: string; expense: number }> =>
  new Map(
    rows.flatMap(({ key, label }, index) =>
      key === null ? [] : [[key, { label, expense: 0 - (rowTotals[index] ?? 0) }] as const],
    ),
  );

export async function loadExpenseCategories({
  ctx,
  reading,
  comparison,
}: Pick<HealthReading, 'ctx' | 'reading' | 'comparison'>): Promise<ExpenseCategories> {
  const window = await comparison;
  const [nowReport, earlierReport] = await Promise.all([
    runReportQuery(ctx, byCategory(reading.range)),
    comparesFlows(window)
      ? runReportQuery(ctx, byCategory({ kind: 'fixed', ...window.period }))
      : null,
  ]);
  const now = expenseById(nowReport);
  const earlier = expenseById(earlierReport ?? { rows: [], rowTotals: [] });
  const both = reportQueryInput.parse({
    ...bothStretchesQuery(window, { filters: EXPENSE_FILTERS }),
    columns: 'category',
  });
  const all = [...new Map([...earlier, ...now])].map(([key, { label }]) => ({
    key,
    label,
    now: now.get(key)?.expense ?? 0,
    earlier: earlier.get(key)?.expense ?? 0,
    nowHref: analyticsDrillUrl(reading.page, nowReport.query, { row: key }),
    bothHref: analyticsDrillUrl(reading.page, both, { column: key, withPeriodSubtotals: true }),
  }));
  if (earlierReport === null) return { all, note: flowsComparisonNote(window) };
  const hasUnknown = isUnknown(nowReport) || isUnknown(earlierReport);
  return { all, note: hasUnknown ? NO_FX_RATE_NOTE : null };
}

/** The Categories that rose and fell most, `label` naming what they are compared with. */
export function categoryChanges(
  { all, note }: ExpenseCategories,
  label: string | null,
): CategoryChanges {
  if (note !== null) return { label: null, note, increases: [], decreases: [] };
  const changes = all.map(({ key, label: name, now, earlier, bothHref }): CategoryChange => {
    const amount = now - earlier;
    return {
      key,
      label: name,
      earlier,
      now,
      amount,
      percent: percentOf(amount, earlier),
      href: bothHref,
    };
  });
  const { changesEachWay } = SPENDING_STRUCTURE;
  return {
    label,
    note: null,
    increases: changes
      .filter(({ amount }) => amount > 0)
      .toSorted((a, b) => b.amount - a.amount)
      .slice(0, changesEachWay),
    decreases: changes
      .filter(({ amount }) => amount < 0)
      .toSorted((a, b) => a.amount - b.amount)
      .slice(0, changesEachWay),
  };
}
