import {
  isExcept,
  isThrough,
  type AxisSelector,
  type CellRef,
} from '@/server/services/reporting/cell-ref';
import type { MoneyDirection } from '@/lib/reporting/axes';
import type {
  ReportFilters,
  ReportQuery,
  ReportQueryInput,
} from '@/server/services/reporting/query';

/**
 * A report query as URL parameters, so every report
 * cell can link to its drill-down. Values are passed through as typed; the reporting service
 * validates them.
 *
 * `range=fixed&from&to` | `range=last&count&unit[&current=1]` | `range=yearToDate[&current=1]`,
 * `rows`, `columns` (empty = none), `measure`, `per`, `capital=1`, and repeated filter
 * parameters `account`, `group`, `category`, `payee`, `tag`, `type`, `currency`, with
 * `unclassified=1` for what is still Unclassified and `direction=in|out`. A balances
 * query reads only `account`, `bank` and `kind` (account kind).
 */

export type UrlParams = Record<string, string | string[] | undefined>;

/** The default report query: spending by Category, month by month, last 12 months. */
export const DEFAULT_REPORT_QUERY: ReportQuery = {
  filters: {},
  dateRange: { kind: 'last', count: 12, unit: 'month', includeCurrent: false },
  rows: 'month',
  columns: 'category',
  measure: 'sum',
  averagePer: 'month',
  includeCapital: false,
};

const FILTER_PARAMS = [
  ['account', 'accountIds'],
  ['group', 'categoryGroupIds'],
  ['category', 'categoryIds'],
  ['payee', 'payeeIds'],
  ['tag', 'tagIds'],
  ['type', 'categoryGroupTypes'],
  ['currency', 'currencies'],
] as const satisfies ReadonlyArray<readonly [string, keyof ReportFilters]>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function all(value: string | string[] | undefined): string[] {
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return values.map((item) => item.trim()).filter(Boolean);
}

function readRange(params: UrlParams): ReportQueryInput['dateRange'] {
  const includeCurrent = first(params.current) === '1';
  switch (first(params.range)) {
    case 'fixed': {
      const except = { from: first(params.exceptFrom), to: first(params.exceptTo) };
      return {
        kind: 'fixed',
        from: first(params.from),
        to: first(params.to),
        ...(except.from || except.to ? { except } : {}),
      };
    }
    case 'yearToDate':
      return { kind: 'yearToDate', includeCurrent };
    default:
      return {
        kind: 'last',
        count: Number(first(params.count)),
        unit: first(params.unit) as 'month',
        includeCurrent,
      };
  }
}

function readFilters(
  params: UrlParams,
  names: ReadonlyArray<readonly [string, keyof ReportFilters]>,
): ReportFilters {
  const filters: Record<string, string[]> = {};
  for (const [param, field] of names) {
    const values = all(params[param]);
    if (values.length) filters[field] = values;
  }
  return filters as ReportFilters;
}

/** The report filters that take one value: Unclassified (whole, or one direction of it), and money in or out. */
function readSingleFilters(
  params: UrlParams,
): Pick<ReportFilters, 'includeUnclassified' | 'unclassifiedDirection' | 'direction'> {
  const direction = first(params.direction);
  const unclassifiedDirection = first(params.unclassifiedDirection);
  return {
    ...(first(params.unclassified) === '1' ? { includeUnclassified: true } : {}),
    ...(unclassifiedDirection
      ? { unclassifiedDirection: unclassifiedDirection as MoneyDirection }
      : {}),
    ...(direction ? { direction: direction as MoneyDirection } : {}),
  };
}

/** Reads a report query from URL parameters; with no `range`, the default query. */
export function queryFromParams(params: UrlParams): ReportQueryInput {
  if (!first(params.range)) return DEFAULT_REPORT_QUERY;
  return {
    filters: { ...readFilters(params, FILTER_PARAMS), ...readSingleFilters(params) },
    dateRange: readRange(params),
    rows: (first(params.rows) || null) as ReportQuery['rows'],
    columns: (first(params.columns) || null) as ReportQuery['columns'],
    measure: (first(params.measure) || 'sum') as ReportQuery['measure'],
    averagePer: (first(params.per) || 'month') as ReportQuery['averagePer'],
    includeCapital: first(params.capital) === '1',
  };
}

/** Writes a report query as URL parameters (the inverse of `queryFromParams`). */
export function queryToParams(query: ReportQueryInput): URLSearchParams {
  const params = new URLSearchParams();
  const range = query.dateRange;
  params.set('range', range.kind);
  if (range.kind === 'fixed') {
    params.set('from', range.from);
    params.set('to', range.to);
    if (range.except) {
      params.set('exceptFrom', range.except.from);
      params.set('exceptTo', range.except.to);
    }
  } else {
    if (range.kind === 'last') {
      params.set('count', String(range.count));
      params.set('unit', range.unit);
    }
    if (range.includeCurrent) params.set('current', '1');
  }
  params.set('rows', query.rows ?? '');
  params.set('columns', query.columns ?? '');
  params.set('measure', query.measure ?? 'sum');
  params.set('per', query.averagePer ?? 'month');
  if (query.includeCapital) params.set('capital', '1');
  for (const [param, field] of FILTER_PARAMS) {
    for (const value of query.filters?.[field] ?? []) params.append(param, value);
  }
  if (query.filters?.includeUnclassified) params.set('unclassified', '1');
  if (query.filters?.unclassifiedDirection) {
    params.set('unclassifiedDirection', query.filters.unclassifiedDirection);
  }
  if (query.filters?.direction) params.set('direction', query.filters.direction);
  return params;
}

/** URL value of the "none" bucket (no Category, no Payee, no Tag). */
const NONE = 'none';

const CELL_AXES = ['row', 'column'] as const;

/**
 * Drill-down cell parameters: `row`, `column` (absent = the whole axis), or repeated `rowNot`,
 * `columnNot` for every key but those, or `rowThrough`, `columnThrough` for every time key up
 * to one; `subtotals=1`, `page`.
 */
export function cellToParams(cell: CellRef): URLSearchParams {
  const params = new URLSearchParams();
  for (const axis of CELL_AXES) {
    const selector = cell[axis];
    if (selector === undefined) continue;
    if (isExcept(selector)) {
      for (const key of selector.except) params.append(`${axis}Not`, key ?? NONE);
    } else if (isThrough(selector)) {
      params.set(`${axis}Through`, selector.through);
    } else {
      params.set(axis, selector ?? NONE);
    }
  }
  if (cell.withPeriodSubtotals) params.set('subtotals', '1');
  if (cell.page !== undefined && cell.page > 1) params.set('page', String(cell.page));
  return params;
}

export function cellFromParams(params: UrlParams): CellRef {
  const keyOf = (value: string): string | null => (value === NONE ? null : value);
  const selector = (axis: (typeof CELL_AXES)[number]): AxisSelector | undefined => {
    if (params[axis] !== undefined) return keyOf(first(params[axis]));
    const through = params[`${axis}Through`];
    if (through !== undefined) return { through: first(through) };
    const except = all(params[`${axis}Not`]).map(keyOf);
    return except.length > 0 ? { except } : undefined;
  };
  const axes = CELL_AXES.flatMap((axis) => {
    const value = selector(axis);
    return value === undefined ? [] : [[axis, value] as const];
  });
  const page = Number(first(params.page));
  return {
    ...(Object.fromEntries(axes) as Pick<CellRef, 'row' | 'column'>),
    ...(first(params.subtotals) === '1' ? { withPeriodSubtotals: true } : {}),
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  };
}
