import type { ProfitPerIntervalCard } from '@/lib/analytics/cards';
import { toHeatmap } from '@/lib/reporting/heatmap';
import { intervalFacts } from '@/lib/reporting/interval-facts';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import type { AxisSelector } from '../reporting/cell-ref';
import {
  byGroupType,
  cellCount,
  hasTransactions,
  UNCLASSIFIED_CELL,
  type GroupTypeKey,
} from './by-group-type';
import { cellOf, intervalRow, intervalRowsSource, statusOf, sumOf } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Profit per interval, drawn as a heatmap, in the Profit and loss's order whatever the
 * Period: Income and Expense per interval, then Profit (Income − Expense), Capital (only when
 * something is booked to it), Unclassified (only when the Period has any) and Net cash flow
 * (Profit + Capital + Unclassified), each with its Total.
 * Signed CHF amounts, as booked: expense is negative and a refund nets within it. Figures go
 * by Category group type; Transfers (whole Transactions and Split-line sides) are left out and
 * Split lines count by their own Category (the reporting engine's base rows). Net cash flow is
 * every flow the report holds. Under it, Profit across the complete intervals: the best, the
 * weakest and their average (`intervalFacts`; ADR-0030).
 */

export const PROFIT_PER_INTERVAL = 'Profit per interval';

export type ProfitPerIntervalRow =
  'income' | 'expense' | 'capital' | 'profit' | 'unclassified' | 'netCashFlow';

interface RowDefinition {
  key: ProfitPerIntervalRow;
  label: string;
  /** The Category group types the row adds up. */
  types: readonly GroupTypeKey[];
  /** The same types as a selector on the report's rows; absent for all of them. */
  selector?: AxisSelector;
}

const ROWS: readonly RowDefinition[] = [
  { key: 'income', label: 'Income', types: ['income'], selector: 'income' },
  { key: 'expense', label: 'Expense', types: ['expense'], selector: 'expense' },
  {
    key: 'profit',
    label: 'Profit',
    types: ['income', 'expense'],
    selector: { except: ['capital', null] },
  },
  { key: 'capital', label: 'Capital', types: ['capital'], selector: 'capital' },
  { key: 'unclassified', label: 'Unclassified', types: [null], selector: null },
  { key: 'netCashFlow', label: 'Net cash flow', types: ['income', 'expense', 'capital', null] },
];

export async function profitPerInterval(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<ProfitPerIntervalCard> {
  const report = await runReportQuery(ctx, byGroupType(reading.range, reading.grain));
  // Unclassified shows when the Period has any Unclassified Transactions, even netting to zero.
  const hasUnclassified = hasTransactions(await cellCount(ctx, report, UNCLASSIFIED_CELL));
  const cell = cellOf(report);
  const shown = ROWS.filter(({ key }) => key !== 'unclassified' || hasUnclassified);
  const built = shown.map(({ key, label, types, selector }) =>
    intervalRow(reading, {
      key,
      label,
      query: report.query,
      selector,
      valueAt: (interval) => sumOf(types.map((type) => cell(type, interval))),
    }),
  );
  // Capital shows when something is booked to it: a row of dashes says nothing.
  const rows = built.filter(
    (row) => row.key !== 'capital' || row.cells.some((interval) => interval.value !== null),
  );
  const heatmap = toHeatmap(intervalRowsSource(reading, rows, report));
  return {
    id: 'profit-per-interval',
    name: PROFIT_PER_INTERVAL,
    ...statusOf(report),
    heatmap,
    facts: intervalFacts(heatmap, 'profit', 'unclassified'),
  };
}
