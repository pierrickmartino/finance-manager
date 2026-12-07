import type { RowTree } from '@/lib/reporting/chart-data';
import type { DrillOrigin } from '@/lib/reporting/drill-origin';
import { toTreeHeatmap, type TreeHeatmap } from '@/lib/reporting/heatmap';
import {
  CATEGORY_GROUP_TYPE_LABELS,
  CATEGORY_GROUP_TYPES,
  listCategoryGroups,
  type CategoryGroup,
} from '../categories';
import type { ServiceContext } from '../context';
import {
  MONEY_DIRECTION_LABELS,
  MONEY_DIRECTIONS,
  runReportQuery,
  UNCLASSIFIED_LABEL,
  type ReportTable,
} from '../reporting';
import type {
  MoneyDirection,
  ReportFilters,
  ReportQuery,
  ReportQueryInput,
} from '../reporting/query';
import {
  cellOf,
  intervalRow,
  intervalRowAverageHrefs,
  intervalRowsSource,
  statusOf,
  sumOf,
  type IntervalRow,
  type SectionStatus,
} from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Categories per interval (GLOSSARY), a page of its own drawn as a heatmap: each Category group
 * of the three types (Income groups first, then Expense, then Capital) as a subtotal row, then
 * its Categories ("Group › Category"), per interval of the Period and in Total. The rows carry
 * their tree (a section per type, each group over its Categories), so the card draws them
 * indented under their group instead of ranked by size. Categories with
 * nothing booked in the Period are hidden, and so is a group left with none. Signed CHF
 * amounts, as booked: a refund nets within its Category, Split lines count by their own
 * Category and Transfers are left out (the reporting engine's base rows).
 * Then, last and set apart, what is still Unclassified: money in and money out each a row, by
 * each amount's own sign (a Split line's), so a charge and a refund never cancel out; a row with
 * nothing in the Period is hidden. Beside each row's Total, its Average over the complete
 * intervals; every Drill-down leads back to `origin`, the page and its Period.
 */

export const CATEGORIES_PER_INTERVAL = 'Categories per interval';

/** A row under a heading, with its own name to show beneath it. */
interface NamedRow {
  row: IntervalRow;
  name: string;
}

/** An Unclassified row: one direction of what is still Unclassified. */
interface UnclassifiedRow extends NamedRow {
  direction: MoneyDirection;
}

/** A group's subtotal row and its Categories' rows, with each Category's own name. */
interface GroupRows {
  group: CategoryGroup;
  subtotal: IntervalRow;
  categories: NamedRow[];
}

/** The Categories of every type: what the classified rows report and drill. */
const CLASSIFIED: ReportFilters = { categoryGroupTypes: [...CATEGORY_GROUP_TYPES] };

/** A group's subtotal then its Categories, or null when none has anything in the Period. */
function groupRows(
  reading: AnalyticsReading,
  report: ReportTable,
  query: ReportQuery,
  group: CategoryGroup,
): GroupRows | null {
  const cell = cellOf(report);
  const booked = new Set(report.rows.map((row) => row.key));
  const shown = group.categories.filter((category) => booked.has(category.id));
  if (shown.length === 0) return null;
  const categories = shown.map((category) => ({
    name: category.name,
    row: intervalRow(reading, {
      key: category.id,
      label: `${group.name} › ${category.name}`,
      query,
      selector: category.id,
      valueAt: (interval) => cell(category.id, interval),
    }),
  }));
  // No selector picks several Categories: the subtotal drills the query narrowed to the group.
  const groupQuery: ReportQuery = {
    ...query,
    filters: { ...query.filters, categoryGroupIds: [group.id] },
  };
  const subtotal = intervalRow(reading, {
    key: `group:${group.id}`,
    label: group.name,
    query: groupQuery,
    valueAt: (interval) => sumOf(shown.map((category) => cell(category.id, interval))),
  });
  return { group, subtotal, categories };
}

/** An Unclassified row: one direction's amounts per interval, null with nothing in the Period. */
function unclassifiedRow(
  reading: AnalyticsReading,
  report: ReportTable,
  direction: MoneyDirection,
): UnclassifiedRow | null {
  const name = MONEY_DIRECTION_LABELS[direction];
  if (report.total === null) return null;
  const totals = new Map(report.columns.map((column, c) => [column.key, report.columnTotals[c]]));
  return {
    name,
    direction,
    row: intervalRow(reading, {
      key: `unclassified:${name}`,
      label: `${UNCLASSIFIED_LABEL} › ${name}`,
      query: report.query,
      valueAt: (interval) => totals.get(interval) ?? null,
    }),
  };
}

/**
 * The groups' rows flattened in order, then Unclassified's, and their tree by row index: a
 * section per type, Unclassified set apart.
 */
function treeOf(
  groups: readonly GroupRows[],
  unclassified: readonly UnclassifiedRow[],
): { rows: IntervalRow[]; tree: RowTree } {
  const rows: IntervalRow[] = [];
  const add = (row: IntervalRow) => rows.push(row) - 1;
  const placed = groups.map((entry) => ({
    type: entry.group.type,
    group: {
      row: add(entry.subtotal),
      children: entry.categories.map(({ row, name }) => ({ row: add(row), label: name })),
    },
  }));
  const sections = CATEGORY_GROUP_TYPES.map((type) => ({
    label: CATEGORY_GROUP_TYPE_LABELS[type],
    // Expense is only spending: it reads positive, as the Profit and loss's does (ADR-0033).
    isSpending: type === 'expense',
    groups: placed.filter((entry) => entry.type === type).map((entry) => entry.group),
  })).filter((section) => section.groups.length > 0);
  const unclassifiedChildren = unclassified.map(({ row, name, direction }) => ({
    row: add(row),
    label: name,
    isSpending: direction === 'out',
  }));
  return { rows, tree: { sections, unclassified: unclassifiedChildren } };
}

const typeRank = (group: CategoryGroup) => CATEGORY_GROUP_TYPES.indexOf(group.type);

/** The Period by its Intervals, as every report of the page reads it. */
type IntervalSpan = Pick<ReportQueryInput, 'dateRange' | 'columns'>;

/** Unclassified's rows, money in then money out, each paired with its own report. */
async function unclassifiedRows(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  byInterval: IntervalSpan,
): Promise<UnclassifiedRow[]> {
  const rows = await Promise.all(
    MONEY_DIRECTIONS.map(async (direction) => {
      const filters = { includeUnclassified: true, direction };
      const report = await runReportQuery(ctx, { ...byInterval, filters });
      return unclassifiedRow(reading, report, direction);
    }),
  );
  return rows.filter((entry) => entry !== null);
}

/** Categories per interval's table: its tree heatmap, and what its figures leave out. */
export interface CategoriesPerIntervalTable extends SectionStatus {
  name: string;
  heatmap: TreeHeatmap;
}

export async function categoriesPerInterval(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  origin: DrillOrigin,
): Promise<CategoriesPerIntervalTable> {
  const byInterval: IntervalSpan = { dateRange: reading.range, columns: reading.grain };
  // Unclassified too, so the page's status (empty, left out) counts it, each Transaction once.
  const [report, groups, unclassified] = await Promise.all([
    runReportQuery(ctx, {
      ...byInterval,
      filters: { ...CLASSIFIED, includeUnclassified: true },
      rows: 'category',
    }),
    listCategoryGroups(ctx),
    unclassifiedRows(ctx, reading, byInterval),
  ]);
  const classified: ReportQuery = { ...report.query, filters: CLASSIFIED };
  const ordered = [...groups].sort((a, b) => typeRank(a) - typeRank(b));
  const shown = ordered
    .map((group) => groupRows(reading, report, classified, group))
    .filter((entry): entry is GroupRows => entry !== null);
  const { rows, tree } = treeOf(shown, unclassified);
  const data = {
    ...intervalRowsSource(reading, rows, report, origin),
    rowAverageHrefs: intervalRowAverageHrefs(reading, rows, origin),
  };
  return {
    name: CATEGORIES_PER_INTERVAL,
    ...statusOf(report),
    heatmap: toTreeHeatmap(data, tree),
  };
}
