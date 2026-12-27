import type { CellRef } from '@/server/services/reporting/cell-ref';
import type { ReportHeader } from '@/server/services/reporting/headers';
import { isTimeAxis, type Measure, type TimeAxis } from '@/lib/reporting/axes';
import { drillUrl, type DrillTarget } from './drill-link';
import { intervalLabel } from './interval-label';

/**
 * The data mapping behind the chart visualisations (spec 104). Every chart is a pure renderer
 * over the reporting engine's result table: these functions turn that table (with a drill-down
 * link per value) into what a chart draws, and the chart components only draw it.
 */

/** A Bank as a row of Account balances by Bank draws it: its logo and how many Accounts it holds. */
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
  /** What is still Unclassified, set apart after the sections: its rows, each named on its own. */
  unclassified?: RowTreeChild[];
}

export interface RowTreeSection {
  label: string;
  /** Only spending (Expense): read positive, a refund negative (ADR-0033). */
  isSpending?: boolean;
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
  /** Only spending (Unclassified money out): read positive (ADR-0033). */
  isSpending?: boolean;
}

type Axis = 'rows' | 'columns';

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

/** One part folded into "Other", its value signed. */
export interface FoldedPart {
  label: string;
  value: number;
}

/** One donut slice: sized by magnitude, labelled with the signed value. */
export interface DonutSlice {
  label: string;
  value: number;
  signedValue: number;
  href: string | null;
  slot: number;
  /** The fold of the smaller parts past `MAX_SERIES`, labelled `OTHER_LABEL`. */
  isOther: boolean;
  /** What is still Unclassified (GLOSSARY), set apart from the Categories. */
  isUnclassified: boolean;
  /** On "Other" alone: the parts it folds, largest first by magnitude. */
  folded?: FoldedPart[];
}

export interface DonutOptions {
  /**
   * The "none" bucket (key null) is what is still Unclassified: it never folds into "Other",
   * comes last whatever its size and takes one of the `MAX_SERIES` places.
   */
  includeUnclassified?: boolean;
  /**
   * How many parts are named at most, the rest folding into "Other" (Unclassified apart): by
   * default as many as `MAX_SERIES` allows. The ring names five, one per step of the ramp.
   */
  namedParts?: number;
}

/** The largest parts by magnitude, in their order, and the rest. */
function largestOf<T extends { signedValue: number }>(parts: T[], count: number): [T[], T[]] {
  const largest = new Set(
    [...parts].sort((a, b) => Math.abs(b.signedValue) - Math.abs(a.signedValue)).slice(0, count),
  );
  return [parts.filter((part) => largest.has(part)), parts.filter((part) => !largest.has(part))];
}

/**
 * Donut: the parts of the total along one axis: the rows, or the columns when the report has
 * a single row. Empty and zero parts are left out. Past eight parts, the largest stay in their
 * order and the rest fold into "Other": seven, or six when Unclassified is set apart, which
 * comes last, after "Other". With `namedParts`, past that many the largest stay and the rest fold.
 */
export function toDonutSlices(data: ChartSource, options: DonutOptions = {}): DonutSlice[] {
  const byRows = data.rows.length > 1 || data.columns.length <= 1;
  const headers = byRows ? data.rows : data.columns;
  const totals = byRows ? data.rowTotals : data.columnTotals;
  const hrefs = byRows ? data.hrefs.rowTotals : data.hrefs.columnTotals;
  const all = headers
    .map((header, index) => ({
      header,
      label: intervalLabel(header),
      signedValue: totals[index] ?? 0,
      href: hrefs[index] ?? null,
      isUnclassified: options.includeUnclassified === true && header.key === null,
    }))
    .filter((part) => part.signedValue !== 0);
  const unclassifiedParts = all.filter((part) => part.isUnclassified);
  const parts = all.filter((part) => !part.isUnclassified);

  // By default every place but Unclassified's may hold a part, "Other" taking the last when it
  // is needed; with `namedParts`, no more than that many are ever named.
  const places = MAX_SERIES - unclassifiedParts.length;
  const named = options.namedParts ?? places - 1;
  const fitsWithoutOther = parts.length <= (options.namedParts ?? places);
  const [shown, rest] = fitsWithoutOther ? [parts, [] as typeof parts] : largestOf(parts, named);
  const slice = (
    { label, signedValue, href, isUnclassified }: Omit<DonutSlice, 'value' | 'slot' | 'isOther'>,
    slot: number,
    isOther = false,
  ): DonutSlice => ({
    label,
    value: Math.abs(signedValue),
    signedValue,
    href,
    slot,
    isOther,
    isUnclassified,
  });
  const slices = shown.map((part, slot) => slice(part, slot));
  if (rest.length > 0) {
    const signedValue = rest.reduce((sum, part) => sum + part.signedValue, 0);
    // Every part but the kept ones: the empty and zero parts add nothing to it.
    const kept = [...shown, ...unclassifiedParts].map((part) => part.header);
    const href = foldedHref(data, byRows ? 'rows' : 'columns', kept);
    const other = { label: OTHER_LABEL, signedValue, href, isUnclassified: false };
    const folded = rest
      .map(({ label, signedValue: value }) => ({ label, value }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    slices.push({ ...slice(other, slices.length, true), folded });
  }
  return [...slices, ...unclassifiedParts.map((part, i) => slice(part, slices.length + i))];
}
