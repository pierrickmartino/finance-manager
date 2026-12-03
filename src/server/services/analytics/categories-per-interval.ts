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
import { runReportQuery, type ReportTable } from '../reporting';
import type { ReportQuery } from '../reporting/query';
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
 * Beside each row's Total, its Average over the complete intervals; every Drill-down leads back
 * to `origin`, the page and its Period.
 */

export const CATEGORIES_PER_INTERVAL = 'Categories per interval';

/** A group's subtotal row and its Categories' rows, with each Category's own name. */
interface GroupRows {
  group: CategoryGroup;
  subtotal: IntervalRow;
  categories: { row: IntervalRow; name: string }[];
}

/** A group's subtotal then its Categories, or null when none has anything in the Period. */
function groupRows(
  reading: AnalyticsReading,
  report: ReportTable,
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
      query: report.query,
      selector: category.id,
      valueAt: (interval) => cell(category.id, interval),
    }),
  }));
  // No selector picks several Categories: the subtotal drills the query narrowed to the group.
  const groupQuery: ReportQuery = {
    ...report.query,
    filters: { ...report.query.filters, categoryGroupIds: [group.id] },
  };
  const subtotal = intervalRow(reading, {
    key: `group:${group.id}`,
    label: group.name,
    query: groupQuery,
    valueAt: (interval) => sumOf(shown.map((category) => cell(category.id, interval))),
  });
  return { group, subtotal, categories };
}

/** The groups' rows flattened in order, and their tree by row index: a section per type. */
function treeOf(groups: readonly GroupRows[]): { rows: IntervalRow[]; tree: RowTree } {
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
    groups: placed.filter((entry) => entry.type === type).map((entry) => entry.group),
  })).filter((section) => section.groups.length > 0);
  return { rows, tree: { sections } };
}

const typeRank = (group: CategoryGroup) => CATEGORY_GROUP_TYPES.indexOf(group.type);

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
  const [report, groups] = await Promise.all([
    runReportQuery(ctx, {
      filters: { categoryGroupTypes: [...CATEGORY_GROUP_TYPES] },
      dateRange: reading.range,
      rows: 'category',
      columns: reading.grain,
    }),
    listCategoryGroups(ctx),
  ]);
  const ordered = [...groups].sort((a, b) => typeRank(a) - typeRank(b));
  const shown = ordered
    .map((group) => groupRows(reading, report, group))
    .filter((entry): entry is GroupRows => entry !== null);
  const { rows, tree } = treeOf(shown);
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
