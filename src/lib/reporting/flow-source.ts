import type { CellRef } from '@/server/services/reporting/cell-ref';
import type { ChartSource } from './chart-data';
import { drillUrl } from './drill-link';

/**
 * Income and expense by Category group type (GLOSSARY: Card, read as a flow): a source whose
 * columns are the Income and Expense Category groups, read as Income then Expense whatever their
 * sign, so a Period with no income, or a side netting the wrong way, still reads as both
 * (ADR-0022). Amounts are minor units.
 */

/** Which column holds the income and which the expense. */
export interface FlowSlots {
  incomeSlot: number;
  expenseSlot: number;
}

/** A flow's source and which of its columns is the income and which the expense. */
export interface FlowSource {
  data: ChartSource;
  slots: FlowSlots;
}

/** The two sides of a flow by Category group type, in the order its source holds them. */
const FLOW_SIDES = [
  { key: 'income', label: 'Income' },
  { key: 'expense', label: 'Expense' },
] as const;

/** Where a side's figure drills when the source has no column for it: its own, empty, cell. */
function absentSideHref(data: ChartSource, cell: CellRef): string {
  return data.drill ? drillUrl(data.drill, cell) : data.hrefs.total;
}

/**
 * A source by Category group type, its columns income, expense or both, as Income then Expense:
 * a side with no Transaction in the range is an empty column whose links open its own (empty)
 * Drill-downs.
 */
export function incomeAndExpenseOf(data: ChartSource): FlowSource {
  const at = FLOW_SIDES.map(({ key }) => data.columns.findIndex((column) => column.key === key));
  const side = <T>(values: readonly T[] | undefined, s: number, absent: () => T): T =>
    at[s] === -1 ? absent() : values![at[s]!]!;
  const both = <T>(of: (s: number) => T): T[] => FLOW_SIDES.map((_, s) => of(s));
  return {
    data: {
      ...data,
      columns: both((s) => side(data.columns, s, () => ({ ...FLOW_SIDES[s]!, isPartial: false }))),
      cells: data.rows.map((_, r) => both((s) => side(data.cells[r], s, () => null))),
      columnTotals: both((s) => side(data.columnTotals, s, () => 0)),
      hrefs: {
        ...data.hrefs,
        cells: data.rows.map((row, r) =>
          both((s) =>
            side(data.hrefs.cells[r], s, () =>
              absentSideHref(data, { row: row.key, column: FLOW_SIDES[s]!.key }),
            ),
          ),
        ),
        columnTotals: both((s) =>
          side(data.hrefs.columnTotals, s, () =>
            absentSideHref(data, { column: FLOW_SIDES[s]!.key }),
          ),
        ),
      },
    },
    slots: { incomeSlot: 0, expenseSlot: 1 },
  };
}
