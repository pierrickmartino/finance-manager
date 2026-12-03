import type { IncomeVsExpenseCard } from '@/lib/analytics/cards';
import { incomeAndExpenseOf } from '@/lib/reporting/flow-source';
import { runningFlowPoints } from '@/lib/reporting/line-flow';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import type { ReportQueryInput } from '../reporting/query';
import { reportSource, statusOf } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Income vs. expense (ADR-0020): two overlapping areas by day, each point the running
 * total from the reading's first day, so the last gap is the Period's Profit. Always by day,
 * whatever the Period's length. Only the Income and Expense Category groups count: Capital and
 * Unclassified Transactions are left out, as are Transfers (whole and Split-line sides); Split
 * lines count by their own Category, refunds net within expense and foreign amounts are in CHF at
 * each Transaction's date (the reporting engine's base rows).
 */

export const INCOME_VS_EXPENSE = 'Income vs. expense';

/** The query behind the card: income and expense, a row per day of the reading. */
const incomeAndExpenseByDay = (reading: AnalyticsReading): ReportQueryInput => ({
  filters: { categoryGroupTypes: ['income', 'expense'] },
  dateRange: reading.range,
  rows: 'day',
  columns: 'categoryGroupType',
});

export async function incomeVsExpense(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<IncomeVsExpenseCard> {
  const report = await runReportQuery(ctx, incomeAndExpenseByDay(reading));
  return {
    id: 'income-vs-expense',
    name: INCOME_VS_EXPENSE,
    ...statusOf(report),
    points: runningFlowPoints(incomeAndExpenseOf(reportSource(report, reading))),
  };
}
