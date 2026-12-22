import { presetPeriod, type PeriodPreset } from '@/lib/analytics/period';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { intersect, periodSpan, type DateSpan } from '../reporting/periods';
import { loadDataStart } from './data-start';
import { readingOf, type AnalyticsReading } from './reading';

/**
 * Totals over a page's own Period, per Interval of it, of every Payee, Category, Category group or
 * Tag: the Payees page's Payee totals, the Categories page's Category totals and the Tags page's Tag
 * totals (GLOSSARY). One reporting-engine query
 * (rows × Intervals, the sum, Capital included), so a Transaction counts as every report counts it:
 * converted at its booking date (ADR-0002), a Split line under its own Category and Payee or its
 * Transaction's (ADR-0004, ADR-0006) and under its own Tags and its Transaction's, Transfers and
 * Transfer-side Split lines left out (ADR-0005). An amount with several Tags counts under each, so
 * Tag totals are never added together.
 * Nothing is stored.
 */

/** One Interval of a total's Period, oldest first. */
export interface TotalInterval {
  /** The Interval's key: `2025-03`, `2025-Q1` or `2025`. */
  key: string;
  /** `Mar 2025`, `Q1 2025` or `2025`. */
  label: string;
  /** The days of the Interval inside the Period (inclusive): the first and last may be cut short. */
  from: string;
  to: string;
  /** The net in the Interval, in CHF minor units; 0 when nothing was booked. */
  valueMinor: number;
  /** Set apart from complete Intervals: the first, cut short by the Period, or the last, to date. */
  isPartial: boolean;
  /** The current Interval, still running: shown "to date". */
  isToDate: boolean;
}

/** One row's total over the Period. */
export interface IntervalTotal {
  /** Its net in CHF minor units, or null when nothing of it falls in the Period. */
  totalMinor: number | null;
  /** Every Interval of the Period, oldest first, the same for every row. */
  intervals: TotalInterval[];
  /** Its Transactions in the Period, a split one counted once. */
  transactionCount: number;
}

/** What a total is read by: a Payee, a Category, a Category group or a Tag. */
export type TotalAxis = 'payee' | 'category' | 'categoryGroup' | 'tag';

/** A page's Period as its totals read it: its Intervals and its days. */
export interface PeriodReading {
  reading: AnalyticsReading;
  /** Its first and last days (inclusive). */
  dates: DateSpan;
}

/**
 * `preset` on `today` (a Swiss calendar day), read as Analytics reads it: cut to the household's
 * first Transaction (All time starts there), split by the grain its length gives.
 */
export async function readPresetPeriod(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
): Promise<PeriodReading> {
  const { firstTransaction } = await loadDataStart(ctx);
  const reading = readingOf(presetPeriod(preset), today, firstTransaction);
  return { reading, dates: { from: reading.from, to: reading.to } };
}

/**
 * The total of each of `ids` (Payees, Categories, Category groups or Tags, by `axis`) over `preset`
 * on `today`, in their order, the Period read by `readPresetPeriod`. One with nothing
 * in the Period comes back with a null total, every Interval at 0 and no Transactions.
 */
export async function readIntervalTotals(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
  axis: TotalAxis,
  ids: readonly string[],
): Promise<IntervalTotal[]> {
  const { reading, dates } = await readPresetPeriod(ctx, today, preset);
  const report = await runReportQuery(ctx, {
    dateRange: { kind: 'fixed', ...dates },
    rows: axis,
    columns: reading.grain,
    measure: 'sum',
    includeCapital: true,
  });
  const rowIndex = new Map(report.rows.map((row, index) => [row.key, index]));
  const columnIndex = new Map(report.columns.map((column, index) => [column.key, index]));

  return ids.map((id) => {
    const r = rowIndex.get(id);
    const cells = r === undefined ? [] : report.cells[r]!;
    const intervals = reading.intervals.map((interval): TotalInterval => {
      const c = columnIndex.get(interval.key);
      const span = intersect(periodSpan(interval.key, reading.grain), dates) ?? dates;
      return {
        key: interval.key,
        label: interval.label,
        ...span,
        valueMinor: (c === undefined ? null : cells[c]) ?? 0,
        isPartial: interval.isPartial || interval.isToDate,
        isToDate: interval.isToDate,
      };
    });
    return {
      totalMinor: r === undefined ? null : report.rowTotals[r]!,
      intervals,
      transactionCount: r === undefined ? 0 : report.rowCounts[r]!,
    };
  });
}
