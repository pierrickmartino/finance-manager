import { presetPeriod, type PeriodPreset } from '@/lib/analytics/period';
import { loadDataStart } from '../analytics/data-start';
import { readingOf } from '../analytics/reading';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { intersect, periodSpan } from '../reporting/periods';

/**
 * Payee totals (GLOSSARY): each Payee's net signed amount in CHF over the Payees page's Period,
 * per Interval of it. One reporting-engine query (Payees × Intervals, the sum, Capital included), so a
 * Transaction counts as every report counts it: converted at its booking date (ADR-0002), a Split
 * line under its own Payee or its Transaction's (ADR-0004, ADR-0006), Transfers and Transfer-side
 * Split lines left out (ADR-0005), Unclassified amounts kept. Nothing is stored.
 */

/** One Interval of a Payee total's Period, oldest first. */
export interface PayeeTotalInterval {
  /** The Interval's key: `2025-03`, `2025-Q1` or `2025`. */
  key: string;
  /** `Mar 2025`, `Q1 2025` or `2025`. */
  label: string;
  /** The days of the Interval inside the Period (inclusive): the first and last may be cut short. */
  from: string;
  to: string;
  /** The Payee's net in the Interval, in CHF minor units; 0 when nothing was booked. */
  valueMinor: number;
  /** Set apart from complete Intervals: the first, cut short by the Period, or the last, to date. */
  isPartial: boolean;
  /** The current Interval, still running: shown "to date". */
  isToDate: boolean;
}

/** One Payee's total over the Period. */
export interface PayeeTotal {
  payeeId: string;
  /** Its net in CHF minor units, or null when nothing of it falls in the Period. */
  totalMinor: number | null;
  /** Every Interval of the Period, oldest first, the same for every Payee. */
  intervals: PayeeTotalInterval[];
  /** Its Transactions in the Period, a split one counted once. */
  transactionCount: number;
}

/**
 * Every Payee's total over `preset` on `today` (a Swiss calendar day), in no particular order. The
 * Period is read as Analytics reads it: cut to the household's first Transaction (All time starts
 * there), split by the grain its length gives. A Payee with nothing in the Period comes back with a null total, every Interval at 0 and no Transactions.
 */
export async function listPayeeTotals(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
): Promise<PayeeTotal[]> {
  const { firstTransaction } = await loadDataStart(ctx);
  const reading = readingOf(presetPeriod(preset), today, firstTransaction);
  const dates = { from: reading.from, to: reading.to };
  const [report, payees] = await Promise.all([
    runReportQuery(ctx, {
      dateRange: { kind: 'fixed', ...dates },
      rows: 'payee',
      columns: reading.grain,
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
    const intervals = reading.intervals.map((interval): PayeeTotalInterval => {
      const c = columnIndex.get(interval.key);
      const span = intersect(periodSpan(interval.key, reading.grain), dates) ?? dates;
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
      intervals,
      transactionCount: r === undefined ? 0 : report.rowCounts[r]!,
    };
  });
}
