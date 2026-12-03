import type { IncomeAndExpensePerIntervalCard } from '@/lib/analytics/cards';
import { averageProfitOf, intervalPairsOf } from '@/lib/reporting/bars-flow';
import { incomeAndExpenseOf } from '@/lib/reporting/flow-source';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { reportSource, statusOf } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Income and expense per interval (ADR-0022): an Income bar and an Expense bar for
 * every Interval of the Period, on a value axis with the average Profit of the complete ones.
 * Only the Income and Expense Category groups count: Capital and Unclassified Transactions are
 * left out, as are Transfers (the reporting engine's base rows). Each bar opens the Drill-down of
 * its Interval and side.
 */

export const INCOME_AND_EXPENSE_PER_INTERVAL = 'Income and expense per interval';

export async function incomeAndExpensePerInterval(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<IncomeAndExpensePerIntervalCard> {
  const report = await runReportQuery(ctx, {
    filters: { categoryGroupTypes: ['income', 'expense'] },
    dateRange: reading.range,
    rows: reading.grain,
    columns: 'categoryGroupType',
  });
  const { data, slots } = incomeAndExpenseOf(reportSource(report, reading));
  const intervals = intervalPairsOf(data, slots);
  return {
    id: 'income-and-expense-per-interval',
    name: INCOME_AND_EXPENSE_PER_INTERVAL,
    ...statusOf(report),
    intervals,
    averageProfit: averageProfitOf(intervals),
  };
}
