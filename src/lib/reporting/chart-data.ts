import type { CapitalMarker } from '@/server/services/reporting/capital-markers';
import type { CellRef } from '@/server/services/reporting/cell-ref';
import type { ReportHeader } from '@/server/services/reporting/headers';
import { isTimeAxis, type Measure, type TimeAxis } from '@/server/services/reporting/query';
import { drillUrl, type DrillTarget } from './drill-link';
import { intervalLabel } from './interval-label';

/**
 * The data mapping behind the chart visualisations (spec 104). Every chart is a pure renderer
 * over the reporting engine's result table: these functions turn that table (with a drill-down
 * link per value) into what a chart draws, and the chart components only draw it.
 */

/** A Bank as a row of Account balances by Bank draws it: its logo and how many Accounts it holds. */
export interface RowBank {
  /** Its website's favicon; null with no website, and its monogram stands in. */
  logoUrl: string | null;
  /** The Accounts counted under it. */
  accountCount: number;
}

/** The engine's table plus where each value drills down to (same shape as the values). */
export interface ChartSource {
  measure: Measure;
  rows: ReportHeader[];
  columns: ReportHeader[];
  cells: (number | null)[][];
  rowTotals: (number | null)[];
  columnTotals: (number | null)[];
  total: number | null;
  hrefs: {
    cells: string[][];
    rowTotals: string[];
    columnTotals: string[];
    total: string;
  };
  /**
   * Where the values the charts work out themselves ("Other", an average) drill down: null
   * when they don't (Account balances, which aren't Transactions).
   */
  drill: DrillTarget | null;
  /** Net worth over time only: its capital movements. */
  capital?: ChartCapital;
  /** Analytics' Account balances by Bank only: each row's Bank, in the rows' order. */
  rowBanks?: RowBank[];
  /** Categories per interval only: its rows as a tree of groups and their Categories. */
  rowTree?: RowTree;
  /**
   * Categories per interval's page only: each row's Average Drill-down, its complete columns
   * as an average per Interval; null where it has no complete column. Present, a tree heatmap
   * draws an Average column beside Total, worked out from the cells.
   */
  rowAverageHrefs?: (string | null)[];
}

/**
 * Rows that form a tree, in display order: sections (a Category group type), each of groups
 * whose subtotal row comes before its child rows. Rows are indexes into the source's rows.
 */
export interface RowTree {
  sections: RowTreeSection[];
}

export interface RowTreeSection {
  label: string;
  groups: RowTreeGroup[];
}

export interface RowTreeGroup {
  /** The group's subtotal row. */
  row: number;
  children: RowTreeChild[];
}

export interface RowTreeChild {
  row: number;
  /** The child's own name ("Salary"); its row keeps the whole label ("Income › Salary"). */
  label: string;
}

/** The capital movements on the Net worth line: each opens its Transaction, `href` all of them. */
export interface ChartCapital {
  markers: ChartMarker[];
  /** The Transactions list of the range's capital movements. */
  href: string;
}

/** A capital movement on the Net worth line, and the Transaction detail it opens. */
export type ChartMarker = CapitalMarker & { href: string };

type Axis = 'rows' | 'columns';

/** A header's key in a Drill-down cell; undefined (the whole axis) when the query has no axis. */
function cellKey(data: ChartSource, axis: Axis, header: ReportHeader): string | null | undefined {
  return data.drill?.query[axis] === null ? undefined : header.key;
}

/**
 * The Drill-down of every key of `axis` but `kept` (in the cell `rest`), or null where it would
 * not add up to the folded value: without Drill-downs, or on the Tag axis, where a Transaction
 * with two folded Tags counts twice in the value but is listed once.
 */
function foldedHref(
  data: ChartSource,
  axis: Axis,
  kept: ReportHeader[],
  rest: CellRef = {},
): string | null {
  if (!data.drill || data.drill.query[axis] === 'tag') return null;
  const except = { except: kept.map((header) => header.key) };
  return drillUrl(data.drill, { ...rest, [axis === 'rows' ? 'row' : 'column']: except });
}

/**
 * Categorical colours per chart: a ninth series is never a new hue, it folds into "Other"
 * (the last slot).
 */
export const MAX_SERIES = 8;
export const OTHER_LABEL = 'Other';

/**
 * The source's Drill-downs and the period its rows are, when a Drill-down can sum its values
 * per row period: a sum whose rows are periods (the subtotals of a change, an average over the
 * rows). Null otherwise.
 */
export function periodSumDrill(
  data: Pick<ChartSource, 'drill' | 'measure'>,
): { drill: DrillTarget; period: TimeAxis } | null {
  const { drill } = data;
  if (!drill || data.measure !== 'sum') return null;
  const rows = drill.query.rows;
  return isTimeAxis(rows) ? { drill, period: rows as TimeAxis } : null;
}

/** One series of a line or stacked bar chart; `slot` is its categorical colour (0-based). */
export interface ChartSeries {
  key: string;
  label: string;
  slot: number;
}

/** One x-axis position: a value and a drill-down link per series key (null: none). */
export interface ChartPoint {
  label: string;
  values: Record<string, number | null>;
  hrefs: Record<string, string | null>;
}

export interface SeriesChart {
  series: ChartSeries[];
  points: ChartPoint[];
  /** Each series' Drill-down over the whole range, by series key (null: none). */
  totalHrefs: Record<string, string | null>;
}

function sumOrNull(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length === 0 ? null : present.reduce((sum, value) => sum + value, 0);
}

/**
 * Line and stacked bar: the rows run along the x axis (periods, usually) and each column is a
 * series. Columns past the eighth fold into one "Other" series, which drills down to every
 * column but the kept ones.
 */
export function toSeriesChart(data: ChartSource): SeriesChart {
  const isFolded = data.columns.length > MAX_SERIES;
  const kept = isFolded ? MAX_SERIES - 1 : data.columns.length;
  const keptColumns = data.columns.slice(0, kept);
  const keyOf = (slot: number) => `s${slot}`;
  /** A value per series key: each kept column's, then (when folded) "Other"'s. */
  const bySeries = <T>(keptValues: T[], otherValue: () => T): Record<string, T> =>
    Object.fromEntries([
      ...keptValues.map((value, slot) => [keyOf(slot), value] as const),
      ...(isFolded ? [[keyOf(kept), otherValue()] as const] : []),
    ]);
  const series: ChartSeries[] = [
    ...keptColumns.map((column, slot) => ({
      key: keyOf(slot),
      label: intervalLabel(column),
      slot,
    })),
    ...(isFolded ? [{ key: keyOf(kept), label: OTHER_LABEL, slot: kept }] : []),
  ];
  const totalHrefs = bySeries(
    keptColumns.map((_, c) => data.hrefs.columnTotals[c] ?? null),
    () => foldedHref(data, 'columns', keptColumns),
  );
  const points = data.rows.map((row, r) => {
    const cells = data.cells[r] ?? [];
    return {
      label: intervalLabel(row),
      values: bySeries(
        keptColumns.map((_, c) => cells[c] ?? null),
        () => sumOrNull(cells.slice(kept)),
      ),
      hrefs: bySeries(
        keptColumns.map((_, c) => data.hrefs.cells[r]?.[c] ?? null),
        () => foldedHref(data, 'columns', keptColumns, { row: cellKey(data, 'rows', row) }),
      ),
    };
  });
  return { series, points, totalHrefs };
}

/** One donut slice: sized by magnitude, labelled with the signed value. */
export interface DonutSlice {
  label: string;
  value: number;
  signedValue: number;
  href: string | null;
  slot: number;
}

/**
 * Donut: the parts of the total along one axis: the rows, or the columns when the report has
 * a single row. Empty and zero parts are left out. Past eight parts, the seven largest stay in
 * their order and the rest fold into "Other".
 */
export function toDonutSlices(data: ChartSource): DonutSlice[] {
  const byRows = data.rows.length > 1 || data.columns.length <= 1;
  const headers = byRows ? data.rows : data.columns;
  const totals = byRows ? data.rowTotals : data.columnTotals;
  const hrefs = byRows ? data.hrefs.rowTotals : data.hrefs.columnTotals;
  const parts = headers
    .map((header, index) => ({
      header,
      label: intervalLabel(header),
      signedValue: totals[index] ?? 0,
      href: hrefs[index] ?? null,
    }))
    .filter((part) => part.signedValue !== 0);

  let shown = parts;
  let rest: typeof parts = [];
  if (parts.length > MAX_SERIES) {
    const largest = new Set(
      [...parts]
        .sort((a, b) => Math.abs(b.signedValue) - Math.abs(a.signedValue))
        .slice(0, MAX_SERIES - 1),
    );
    shown = parts.filter((part) => largest.has(part));
    rest = parts.filter((part) => !largest.has(part));
  }
  const slices: DonutSlice[] = shown.map(({ label, signedValue, href }, slot) => ({
    label,
    value: Math.abs(signedValue),
    signedValue,
    href,
    slot,
  }));
  if (rest.length > 0) {
    const signedValue = rest.reduce((sum, part) => sum + part.signedValue, 0);
    slices.push({
      label: OTHER_LABEL,
      value: Math.abs(signedValue),
      signedValue,
      // Every part but the shown ones: the empty and zero parts add nothing to it.
      href: foldedHref(
        data,
        byRows ? 'rows' : 'columns',
        shown.map((part) => part.header),
      ),
      slot: slices.length,
    });
  }
  return slices;
}
