/**
 * PROTOTYPE (throwaway): data for the /categories redesign variants (`?variant=A|B|C`).
 * Every Category's net per Interval over the page's own Period, in one reporting-engine query,
 * read as the Payees page reads its Payee totals. Not tested, not for production.
 */
import { presetPeriod, type PeriodPreset } from '@/lib/analytics/period';
import { loadDataStart } from '@/server/services/analytics/data-start';
import { readingOf } from '@/server/services/analytics/reading';
import type { CategoryGroup, CategoryGroupType } from '@/server/services/categories';
import type { ServiceContext } from '@/server/services/context';
import { runReportQuery } from '@/server/services/reporting';
import { intersect, periodSpan } from '@/server/services/reporting/periods';
import { listTransactions, type TransactionListItem } from '@/server/services/transactions';

export interface ProtoInterval {
  key: string;
  label: string;
  from: string;
  to: string;
  isPartial: boolean;
}

export interface ProtoSeries {
  id: string;
  name: string;
  type: CategoryGroupType;
  /** Money in the group's direction (spent for expense/capital, earned for income), per Interval. */
  values: number[];
  total: number;
  transactionCount: number;
}

export interface ProtoGroupSeries extends ProtoSeries {
  categories: ProtoSeries[];
}

export interface ProtoData {
  intervals: ProtoInterval[];
  groups: ProtoGroupSeries[];
}

/** Spent reads positive for expense and capital, earned positive for income. */
const direction = (type: CategoryGroupType, minor: number): number =>
  type === 'income' ? minor : -minor;

export async function loadProtoData(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
  groups: CategoryGroup[],
): Promise<ProtoData> {
  const { firstTransaction } = await loadDataStart(ctx);
  const reading = readingOf(presetPeriod(preset), today, firstTransaction);
  const dates = { from: reading.from, to: reading.to };
  const report = await runReportQuery(ctx, {
    dateRange: { kind: 'fixed', ...dates },
    rows: 'category',
    columns: reading.grain,
    measure: 'sum',
    includeCapital: true,
  });
  const rowIndex = new Map(report.rows.map((row, index) => [row.key, index]));
  const columnIndex = new Map(report.columns.map((column, index) => [column.key, index]));
  const intervals = reading.intervals.map((interval): ProtoInterval => {
    const span = intersect(periodSpan(interval.key, reading.grain), dates) ?? dates;
    return {
      key: interval.key,
      label: interval.label,
      ...span,
      isPartial: interval.isPartial || interval.isToDate,
    };
  });

  const protoGroups = groups.map((group): ProtoGroupSeries => {
    const categories = group.categories.map((category): ProtoSeries => {
      const r = rowIndex.get(category.id);
      const cells = r === undefined ? [] : report.cells[r]!;
      const values = intervals.map((interval) => {
        const c = columnIndex.get(interval.key);
        return direction(group.type, (c === undefined ? null : cells[c]) ?? 0);
      });
      return {
        id: category.id,
        name: category.name,
        type: group.type,
        values,
        total: values.reduce((sum, value) => sum + value, 0),
        transactionCount: r === undefined ? 0 : report.rowCounts[r]!,
      };
    });
    const values = intervals.map((_, i) =>
      categories.reduce((sum, category) => sum + category.values[i]!, 0),
    );
    return {
      id: group.id,
      name: group.name,
      type: group.type,
      values,
      total: values.reduce((sum, value) => sum + value, 0),
      transactionCount: categories.reduce((sum, category) => sum + category.transactionCount, 0),
      categories,
    };
  });
  return { intervals, groups: protoGroups };
}

/** The latest Transactions of some Categories in the Period, newest first. */
export async function loadProtoRecent(
  ctx: ServiceContext,
  categoryIds: string[],
  dates: { from: string; to: string } | undefined,
  count: number,
): Promise<TransactionListItem[]> {
  const pages = await Promise.all(
    categoryIds.map((categoryId) =>
      listTransactions(ctx, {
        categoryId,
        pageSize: count,
        ...(dates ? { from: dates.from, to: dates.to } : {}),
      }),
    ),
  );
  const byId = new Map(
    pages.flatMap((page) => page.transactions).map((transaction) => [transaction.id, transaction]),
  );
  return [...byId.values()]
    .sort((a, b) => b.bookingDate.localeCompare(a.bookingDate))
    .slice(0, count);
}
