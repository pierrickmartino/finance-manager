import { presetPeriod } from '@/lib/analytics/period';
import { readingOf } from '../analytics/reading';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { intersect, periodSpan } from '../reporting/periods';

/**
 * Payee totals (GLOSSARY): each Payee's net signed amount in CHF over the last 12 months to
 * today, by month. One reporting-engine query (Payees × months, the sum, Capital included), so a
 * Transaction counts as every report counts it: converted at its booking date (ADR-0002), a Split
 * line under its own Payee or its Transaction's (ADR-0004, ADR-0006), Transfers and Transfer-side
 * Split lines left out (ADR-0005), Unclassified amounts kept. Nothing is stored.
 */

/** One month of a Payee total's window, oldest first. */
export interface PayeeTotalMonth {
  /** The month's key, `2025-03`. */
  key: string;
  /** `Mar 2025`. */
  label: string;
  /** The days of the month inside the window (inclusive): the first and last may be cut short. */
  from: string;
  to: string;
  /** The Payee's net in the month, in CHF minor units; 0 when nothing was booked. */
  valueMinor: number;
  /** Set apart from complete months: the first, cut short by the window, or the last, to date. */
  isPartial: boolean;
  /** The current month, still running: shown "to date". */
  isToDate: boolean;
}

/** One Payee's total over the window. */
export interface PayeeTotal {
  payeeId: string;
  /** Its net in CHF minor units, or null when nothing of it falls in the window. */
  totalMinor: number | null;
  /** Every month of the window, oldest first, the same for every Payee. */
  months: PayeeTotalMonth[];
  /** Its Transactions in the window, a split one counted once. */
  transactionCount: number;
}

/** The window a Payee total covers: Analytics' Last 12 months, split as it splits it. */
const WINDOW = presetPeriod('rolling-12-months');

/**
 * Every Payee's total on `today` (a Swiss calendar day), in no particular order: a Payee with
 * nothing in the window comes back with a null total, every month at 0 and no Transactions.
 */
export async function listPayeeTotals(ctx: ServiceContext, today: string): Promise<PayeeTotal[]> {
  const reading = readingOf(WINDOW, today);
  const window = { from: reading.from, to: reading.to };
  const [report, payees] = await Promise.all([
    runReportQuery(ctx, {
      dateRange: { kind: 'fixed', ...window },
      rows: 'payee',
      columns: 'month',
      measure: 'sum',
      includeCapital: true,
    }),
    ctx.db.query<{ id: string }>('SELECT id::text AS id FROM payee'),
  ]);
  const rowIndex = new Map(report.rows.map((row, index) => [row.key, index]));
  const columnIndex = new Map(report.columns.map((column, index) => [column.key, index]));

  return payees.rows.map(({ id }) => {
    const r = rowIndex.get(id);
    const cells = r === undefined ? [] : report.cells[r]!;
    const months = reading.intervals.map((interval): PayeeTotalMonth => {
      const c = columnIndex.get(interval.key);
      const span = intersect(periodSpan(interval.key, 'month'), window) ?? window;
      return {
        key: interval.key,
        label: interval.label,
        from: span.from,
        to: span.to,
        valueMinor: (c === undefined ? null : cells[c]) ?? 0,
        isPartial: interval.isPartial || interval.isToDate,
        isToDate: interval.isToDate,
      };
    });
    return {
      payeeId: id,
      totalMinor: r === undefined ? null : report.rowTotals[r]!,
      months,
      transactionCount: r === undefined ? 0 : report.rowCounts[r]!,
    };
  });
}
