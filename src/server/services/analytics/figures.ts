import { averaged, drillUrl } from '@/lib/reporting/drill-link';
import { analyticsDrillOrigin, type DrillOrigin } from '@/lib/reporting/drill-origin';
import type { CardData } from '@/lib/reporting/card';
import type { ChartSource } from '@/lib/reporting/chart-data';
import { drillLinks, toChartSource } from '@/lib/reporting/pivot-source';
import type { ReportTable } from '../reporting';
import type { ReportHeader } from '../reporting/headers';
import type { AxisSelector, CellRef } from '../reporting/cell-ref';
import type { ReportQuery } from '../reporting/query';
import type { ReportSource, Visualisation } from '../reporting/sources';
import { isIncomplete, type AnalyticsInterval, type AnalyticsReading } from './reading';

/**
 * The building blocks of Analytics' sections. Each section is drawn by Analytics' own
 * cards (GLOSSARY: Card), so it hands them what they read from a Card: its data as a chart
 * source, every value linked to its Drill-down back to Analytics, read the same way.
 */

/** A figure's Drill-down (GLOSSARY): the query and cell `listCellTransactions` reads. */
export interface DrillRef {
  query: ReportQuery;
  cell: CellRef;
}

/** One reported number: CHF minor units, null where no Transaction falls. */
export interface Figure {
  value: number | null;
  drill: DrillRef;
}

/** What every section says besides its figures. */
export interface SectionStatus {
  /** Nothing the section reports falls in the Period. */
  isEmpty: boolean;
  /** Transactions (Accounts, for balances) left out for want of an FX rate. */
  unconvertedCount: number;
}

/** A report's status: empty without a total, and what it left out. */
export function statusOf(report: ReportTable): SectionStatus {
  return { isEmpty: report.total === null, unconvertedCount: report.unconvertedCount };
}

/** A section drawn as a Card the generic card still reads, and whether it has anything. */
export interface LegacyCard extends CardData {
  isEmpty: boolean;
}

/**
 * What the Key figures read from elsewhere, sharing their promises rather than run them again:
 * the Account balances' status, Net worth's trend and the Period's income and expense per
 * interval.
 */
export interface SharedSections {
  balances: Promise<SectionStatus>;
  trend: Promise<ReportTable>;
  perInterval: Promise<ReportTable>;
}

export interface AnalyticsCardSpec {
  id: string;
  name: string;
  source?: ReportSource;
  visualisation: Visualisation;
  /** The data's row axis, as a report query's (a time axis makes balances Net worth). */
  rows: ReportQuery['rows'];
  /**
   * The data's column axis, as a report query's: by Category group type, a line's placeholder
   * hints at a flow's two areas. None by default.
   */
  columns?: ReportQuery['columns'];
  data: ChartSource;
  status: SectionStatus;
}

/** A section's card, as a Card's on Analytics. */
export function analyticsCard(spec: AnalyticsCardSpec): LegacyCard {
  return {
    id: `analytics-${spec.id}`,
    name: spec.name,
    source: spec.source ?? 'query',
    visualisation: spec.visualisation,
    query: { rows: spec.rows, columns: spec.columns ?? null },
    data: spec.data,
    error: null,
    ...spec.status,
  };
}

/**
 * How an incomplete interval is set apart: partial, and cut short when it is partial only for
 * starting after its first day (the to-date one, even if also cut short, is still running).
 */
function incompleteFlags(
  interval: AnalyticsInterval,
): Pick<ReportHeader, 'isPartial' | 'isCutShort'> {
  return interval.isToDate ? { isPartial: true } : { isPartial: true, isCutShort: true };
}

/**
 * A report's headers with the reading's incomplete intervals (its partial first and its to-date
 * last) marked partial: over the reading's fixed range, the engine marks none of them.
 */
function markIncomplete(report: ReportTable, reading: AnalyticsReading): ReportTable {
  const incomplete = new Map(
    reading.intervals
      .filter(isIncomplete)
      .map((interval) => [interval.key, incompleteFlags(interval)] as const),
  );
  const mark = (headers: readonly ReportHeader[]) =>
    headers.map((header) => {
      const flags = header.key === null ? undefined : incomplete.get(header.key);
      return flags ? { ...header, ...flags } : header;
    });
  return { ...report, rows: mark(report.rows), columns: mark(report.columns) };
}

/**
 * A report over the reading's intervals, each value opening its Drill-down from Analytics, read
 * the same way; its incomplete intervals are set apart.
 */
export function reportSource(report: ReportTable, reading: AnalyticsReading): ChartSource {
  const marked = markIncomplete(report, reading);
  return toChartSource(marked, drillLinks(marked, analyticsDrillOrigin(reading.page)));
}

/** The sum of some figures; null when every one is null. */
export function sumOf(values: readonly (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length === 0 ? null : present.reduce((sum, value) => sum + value, 0);
}

/** A report's cell by its row and column keys. */
export function cellOf(report: ReportTable) {
  const rowIndex = new Map(report.rows.map((row, index) => [row.key, index]));
  const columnIndex = new Map(report.columns.map((column, index) => [column.key, index]));
  return (rowKey: string | null, columnKey: string | null): number | null => {
    const r = rowIndex.get(rowKey);
    const c = columnIndex.get(columnKey);
    return r === undefined || c === undefined ? null : (report.cells[r]?.[c] ?? null);
  };
}

/** A row worked out by Analytics itself: a figure per interval of the Period, then its Total. */
export interface IntervalRow {
  key: string;
  label: string;
  cells: Figure[];
  /** The whole Period, both incomplete intervals included. */
  total: Figure;
}

export interface IntervalRowSpec {
  key: string;
  label: string;
  /** The query behind the row; its columns are the reading's intervals. */
  query: ReportQuery;
  /** The row's selector on the query's rows; absent for the whole of them. */
  selector?: AxisSelector;
  /** The row's value in one interval of the Period. */
  valueAt: (periodKey: string) => number | null;
}

/** A row of figures over the reading, each with its Drill-down: a cell per interval, the Total. */
export function intervalRow(reading: AnalyticsReading, spec: IntervalRowSpec): IntervalRow {
  const { query, selector } = spec;
  const at = (interval?: string): CellRef => ({
    ...(selector === undefined ? {} : { row: selector }),
    ...(interval === undefined ? {} : { column: interval }),
  });
  const cells = reading.intervals.map((interval) => ({
    value: spec.valueAt(interval.key),
    drill: { query, cell: at(interval.key) },
  }));
  return {
    key: spec.key,
    label: spec.label,
    cells,
    total: { value: sumOf(cells.map((cell) => cell.value)), drill: { query, cell: at() } },
  };
}

/** A reading's intervals as a card's column headers, a partial or to-date one partial. */
function intervalHeaders(reading: AnalyticsReading): ReportHeader[] {
  return reading.intervals.map((interval) => ({
    key: interval.key,
    label: interval.label,
    isPartial: isIncomplete(interval),
  }));
}

/**
 * Rows Analytics works out itself (a net, a subtotal) as a card's data, intervals across. Each
 * column total and the total are the report's own: every row's Transactions in that interval.
 * Every Drill-down leads back to `origin`: Analytics with its Period and pins by default.
 */
export function intervalRowsSource(
  reading: AnalyticsReading,
  rows: readonly IntervalRow[],
  report: ReportTable,
  origin: DrillOrigin = analyticsDrillOrigin(reading.page),
): ChartSource {
  const href = ({ query, cell }: DrillRef) => drillUrl({ query, origin }, cell);
  const { intervals } = reading;
  const totals = new Map(report.columns.map((column, c) => [column.key, report.columnTotals[c]]));
  return {
    measure: 'sum',
    rows: rows.map((row) => ({ key: row.key, label: row.label, isPartial: false })),
    columns: intervalHeaders(reading),
    cells: rows.map((row) => row.cells.map((cell) => cell.value)),
    rowTotals: rows.map((row) => row.total.value),
    columnTotals: intervals.map((interval) => totals.get(interval.key) ?? null),
    total: report.total,
    hrefs: {
      cells: rows.map((row) => row.cells.map((cell) => href(cell.drill))),
      rowTotals: rows.map((row) => href(row.total.drill)),
      columnTotals: intervals.map((interval) =>
        href({ query: report.query, cell: { column: interval.key } }),
      ),
      total: href({ query: report.query, cell: {} }),
    },
    // Its rows are no single axis of one query: nothing a card works out itself can drill.
    drill: null,
  };
}

/**
 * Each row's Average Drill-down (GLOSSARY: Interval, averages use complete ones only): the row's
 * Transactions in the reading's complete intervals, as an average per interval of their sum, so
 * it works out the same number the heatmap shows. Null for every row when no interval is complete.
 */
export function intervalRowAverageHrefs(
  reading: AnalyticsReading,
  rows: readonly IntervalRow[],
  origin: DrillOrigin,
): (string | null)[] {
  const incomplete = reading.intervals.filter(isIncomplete).map((interval) => interval.key);
  if (incomplete.length === reading.intervals.length) return rows.map(() => null);
  return rows.map(({ total: { drill } }) =>
    drillUrl(averaged({ query: drill.query, origin }, reading.grain), {
      ...drill.cell,
      ...(incomplete.length === 0 ? {} : { column: { except: incomplete } }),
    }),
  );
}
