import { describe, expect, it } from 'vitest';
import type { CellRef, ReportAxis, ReportHeader } from '@/server/services/reporting';
import { toDonutSlices, type ChartSource } from './chart-data';
import { cellFromParams, DEFAULT_REPORT_QUERY } from './report-params';

const header = (key: string | null, label: string): ReportHeader => ({
  key,
  label,
  isPartial: false,
});
const TOTAL = header(null, 'Total');

/** A source whose links name their cell, so the mapping of each link can be checked. */
function source(
  rows: ReportHeader[],
  columns: ReportHeader[],
  cells: (number | null)[][],
  rowTotals: (number | null)[],
  columnTotals: (number | null)[],
  total: number | null,
): ChartSource {
  return {
    measure: 'sum',
    rows,
    columns,
    cells,
    rowTotals,
    columnTotals,
    total,
    hrefs: {
      cells: rows.map((r) => columns.map((c) => `cell:${r.label}/${c.label}`)),
      rowTotals: rows.map((r) => `row:${r.label}`),
      columnTotals: columns.map((c) => `column:${c.label}`),
      total: 'total',
    },
    drill: null,
  };
}

/** The same source, its Drill-downs those of a query with these axes. */
function drillable(
  data: ChartSource,
  rows: ReportAxis | null,
  columns: ReportAxis | null,
): ChartSource {
  return {
    ...data,
    drill: {
      query: { ...DEFAULT_REPORT_QUERY, rows, columns },
      origin: { kind: 'recurringPayment' },
    },
  };
}

/** The cell a Drill-down link opens. */
function cellOf(href: string | null | undefined): CellRef {
  const params = new URL(href!, 'http://localhost').searchParams;
  const grouped: Record<string, string | string[]> = {};
  for (const name of new Set(params.keys())) {
    const values = params.getAll(name);
    grouped[name] = name.endsWith('Not') ? values : values[0]!;
  }
  return cellFromParams(grouped);
}

describe('toDonutSlices', () => {
  it('slices the rows by their totals, sized by magnitude, keeping the signed value', () => {
    const data = source(
      [header('g', 'Groceries'), header('r', 'Restaurants'), header('x', 'Refunds')],
      [TOTAL],
      [[-20_000], [-8_000], [null]],
      [-20_000, -8_000, null],
      [-28_000],
      -28_000,
    );

    expect(toDonutSlices(data)).toEqual([
      {
        label: 'Groceries',
        value: 20_000,
        signedValue: -20_000,
        href: 'row:Groceries',
        slot: 0,
        isOther: false,
        isUnclassified: false,
      },
      {
        label: 'Restaurants',
        value: 8_000,
        signedValue: -8_000,
        href: 'row:Restaurants',
        slot: 1,
        isOther: false,
        isUnclassified: false,
      },
    ]);
  });

  it('slices the columns when the report has a single row', () => {
    const data = source(
      [TOTAL],
      [header('g', 'Groceries'), header('r', 'Restaurants')],
      [[-20_000, -8_000]],
      [-28_000],
      [-20_000, -8_000],
      -28_000,
    );

    expect(toDonutSlices(data).map((slice) => [slice.label, slice.href])).toEqual([
      ['Groceries', 'column:Groceries'],
      ['Restaurants', 'column:Restaurants'],
    ]);
  });

  it('keeps the seven largest slices in order and folds the rest into "Other"', () => {
    const rows = Array.from({ length: 9 }, (_, i) => header(`k${i}`, `K${i}`));
    // K0 and K4 are the smallest.
    const totals = [-1, -50, -60, -70, -2, -80, -90, -100, -110];
    const data = drillable(
      source(
        rows,
        [TOTAL],
        totals.map((v) => [v]),
        totals,
        [-563],
        -563,
      ),
      'category',
      null,
    );

    const slices = toDonutSlices(data);

    expect(slices.map((slice) => slice.label)).toEqual([
      'K1',
      'K2',
      'K3',
      'K5',
      'K6',
      'K7',
      'K8',
      'Other',
    ]);
    expect(slices[7]).toMatchObject({
      label: 'Other',
      value: 3,
      signedValue: -3,
      slot: 7,
      isOther: true,
    });
    expect(cellOf(slices[7]!.href)).toEqual({
      row: { except: ['k1', 'k2', 'k3', 'k5', 'k6', 'k7', 'k8'] },
      page: 1,
    });
  });

  describe('with Unclassified set apart', () => {
    const UNCLASSIFIED = header(null, 'Unclassified');

    it('keeps Unclassified out of "Other", last whatever its size, in one of the 8 places', () => {
      // Nine Categories and a small Unclassified: six Categories, Other, then Unclassified.
      const rows = [UNCLASSIFIED, ...Array.from({ length: 9 }, (_, i) => header(`k${i}`, `K${i}`))];
      const totals = [-1, -5, -50, -60, -70, -2, -80, -90, -100, -110];
      const data = drillable(
        source(
          rows,
          [TOTAL],
          totals.map((v) => [v]),
          totals,
          [-568],
          -568,
        ),
        'category',
        null,
      );

      const slices = toDonutSlices(data, { includeUnclassified: true });

      expect(
        slices.map(({ label, signedValue, isUnclassified }) => [
          label,
          signedValue,
          isUnclassified,
        ]),
      ).toEqual([
        ['K2', -60, false],
        ['K3', -70, false],
        ['K5', -80, false],
        ['K6', -90, false],
        ['K7', -100, false],
        ['K8', -110, false],
        ['Other', -57, false],
        ['Unclassified', -1, true],
      ]);
      expect(slices[7]).toMatchObject({ href: 'row:Unclassified', slot: 7 });
      // Other folds every Category but the six shown: never Unclassified.
      expect(cellOf(slices[6]!.href)).toEqual({
        row: { except: ['k2', 'k3', 'k5', 'k6', 'k7', 'k8', null] },
        page: 1,
      });
    });

    it('folds nothing while the Categories and Unclassified fit in 8 places', () => {
      const rows = [UNCLASSIFIED, ...Array.from({ length: 7 }, (_, i) => header(`k${i}`, `K${i}`))];
      const totals = [-500, -1, -2, -3, -4, -5, -6, -7];
      const data = source(
        rows,
        [TOTAL],
        totals.map((v) => [v]),
        totals,
        [-528],
        -528,
      );

      const slices = toDonutSlices(data, { includeUnclassified: true });

      expect(slices.map((slice) => slice.label)).toEqual([
        'K0',
        'K1',
        'K2',
        'K3',
        'K4',
        'K5',
        'K6',
        'Unclassified',
      ]);
      expect(slices.at(-1)).toMatchObject({ isUnclassified: true, slot: 7 });
    });

    it('leaves out an Unclassified netting to zero', () => {
      const data = source(
        [header('g', 'Groceries'), UNCLASSIFIED],
        [TOTAL],
        [[-20_000], [0]],
        [-20_000, 0],
        [-20_000],
        -20_000,
      );

      expect(
        toDonutSlices(data, { includeUnclassified: true }).map((slice) => slice.label),
      ).toEqual(['Groceries']);
    });
  });

  it('folds the columns of a single-row report into "Other" by the columns', () => {
    const columns = Array.from({ length: 9 }, (_, i) => header(`k${i}`, `K${i}`));
    const totals = [-1, -50, -60, -70, -2, -80, -90, -100, -110];
    const data = drillable(source([TOTAL], columns, [totals], [-563], totals, -563), null, 'payee');

    expect(cellOf(toDonutSlices(data)[7]!.href)).toEqual({
      column: { except: ['k1', 'k2', 'k3', 'k5', 'k6', 'k7', 'k8'] },
      page: 1,
    });
  });
});
