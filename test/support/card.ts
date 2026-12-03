import type { ReportAxis, ReportHeader } from '@/server/services/reporting';
import type { ChartSource } from '@/lib/reporting/chart-data';
import { cellFromParams, DEFAULT_REPORT_QUERY } from '@/lib/reporting/report-params';

/** Fixtures for the reporting tests: chart sources whose links name what they point at. */

export const header = (label: string, isPartial = false): ReportHeader => ({
  key: label,
  label,
  isPartial,
});

/** A source from a grid of cells, totals computed, links naming what they point at. */
export function source(
  rows: string[],
  columns: string[],
  cells: (number | null)[][],
  { lastIsPartial = false } = {},
): ChartSource {
  const sum = (values: (number | null)[]) => values.reduce<number>((a, v) => a + (v ?? 0), 0);
  const rowTotals = cells.map(sum);
  const columnTotals = columns.map((_, c) => sum(cells.map((row) => row[c] ?? null)));
  return {
    measure: 'sum',
    rows: rows.map((row, r) => header(row, lastIsPartial && r === rows.length - 1)),
    columns: columns.map((column) => header(column)),
    cells,
    rowTotals,
    columnTotals,
    total: sum(rowTotals),
    hrefs: {
      cells: rows.map((r) => columns.map((c) => `cell:${r}/${c}`)),
      rowTotals: rows.map((r) => `row:${r}`),
      columnTotals: columns.map((c) => `column:${c}`),
      total: 'total',
    },
    drill: null,
  };
}

/** The same source, its Drill-downs those of a query with these axes. */
export function drillable(data: ChartSource, rows: ReportAxis, columns: ReportAxis): ChartSource {
  return {
    ...data,
    drill: {
      query: { ...DEFAULT_REPORT_QUERY, rows, columns },
      origin: { kind: 'recurringPayment' },
    },
  };
}

/** The cell a Drill-down link opens, and the measure it opens it with. */
export function drillOf(href: string | null | undefined) {
  const params = new URL(href!, 'http://localhost').searchParams;
  const grouped: Record<string, string | string[]> = {};
  for (const name of new Set(params.keys())) {
    grouped[name] = name.endsWith('Not') ? params.getAll(name) : params.get(name)!;
  }
  return {
    cell: cellFromParams(grouped),
    measure: params.get('measure'),
    per: params.get('per'),
    origin: params.get('origin'),
  };
}
