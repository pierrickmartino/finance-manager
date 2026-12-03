import { describe, expect, it } from 'vitest';
import type { ReportHeader } from '@/server/services/reporting';
import type { ChartSource, RowTree } from './chart-data';
import { compactValue, HEAT_LEVELS, heatLevel, toHeatmap, toTreeHeatmap } from './heatmap';

const header = (label: string, isPartial = false): ReportHeader => ({
  key: label,
  label,
  isPartial,
});

function source(
  rows: string[],
  columns: ReportHeader[],
  cells: (number | null)[][],
  measure: ChartSource['measure'] = 'sum',
): ChartSource {
  const sum = (values: (number | null)[]) => values.reduce<number>((a, v) => a + (v ?? 0), 0);
  return {
    measure,
    rows: rows.map((row) => header(row)),
    columns,
    cells,
    rowTotals: cells.map(sum),
    columnTotals: columns.map((_, c) => sum(cells.map((row) => row[c] ?? null))),
    total: sum(cells.map(sum)),
    hrefs: {
      cells: rows.map((r) => columns.map((c) => `cell:${r}/${c.label}`)),
      rowTotals: rows.map((r) => `row:${r}`),
      columnTotals: columns.map((c) => `column:${c.label}`),
      total: 'total',
    },
    drill: null,
  };
}

const months = [header('Sep 2026'), header('Oct 2026'), header('Nov 2026', true)];

const spending = source(['Groceries', 'Rent', 'Holidays'], months, [
  [-600_00, -700_00, -300_00],
  [-2150_00, -2150_00, -2150_00],
  [null, -1400_00, null],
]);

describe('toHeatmap', () => {
  it('ranks the rows by the size of their total, largest first', () => {
    const map = toHeatmap(spending);

    expect(map.rows.map((row) => row.label)).toEqual(['Rent', 'Groceries', 'Holidays']);
    expect(map.rows[0]).toMatchObject({ key: 'Rent', total: -6450_00, totalHref: 'row:Rent' });
  });

  it('shortens month labels and marks the partial period', () => {
    expect(toHeatmap(spending).columns).toEqual([
      { key: expect.anything(), label: 'Sep', fullLabel: 'Sep 2026', isPartial: false },
      { key: expect.anything(), label: 'Oct', fullLabel: 'Oct 2026', isPartial: false },
      { key: expect.anything(), label: 'Nov', fullLabel: 'Nov 2026 to date', isPartial: true },
    ]);
  });

  it('keeps labels that are not months as they are', () => {
    const map = toHeatmap(source(['Cash'], [header('Total')], [[100_00]]));

    expect(map.columns[0]).toMatchObject({ label: 'Total', fullLabel: 'Total' });
  });

  it('shades each cell by its size against the largest cell, leaving gaps empty', () => {
    const [rent, groceries, holidays] = toHeatmap(spending).rows;

    expect(rent!.cells.map((cell) => cell?.level)).toEqual([5, 5, 5]);
    expect(groceries!.cells[0]).toMatchObject({ value: -600_00, href: 'cell:Groceries/Sep 2026' });
    expect(groceries!.cells[0]!.level).toBe(heatLevel(600 / 2150));
    expect(holidays!.cells[0]).toBeNull();
  });

  it('shows a total column only when there is more than one column', () => {
    expect(toHeatmap(spending).hasTotal).toBe(true);
    expect(toHeatmap(source(['Cash'], [header('Total')], [[100_00]])).hasTotal).toBe(false);
  });

  it('drops the sign from the cells when every value shares one, and keeps it otherwise', () => {
    expect(toHeatmap(spending).isSigned).toBe(false);
    const flow = source(['Jan'], [header('In'), header('Out')], [[1000_00, -600_00]]);
    expect(toHeatmap(flow).isSigned).toBe(true);
  });

  it('does not divide by zero when every value is zero', () => {
    const zeros = toHeatmap(source(['A'], [header('X')], [[0]]));

    expect(zeros.rows[0]!.cells[0]!.level).toBe(0);
  });
});

describe('heatLevel', () => {
  it('splits sizes into the heat levels, the largest on the darkest', () => {
    expect(heatLevel(0)).toBe(0);
    expect(heatLevel(0.1)).toBe(0);
    expect(heatLevel(0.5)).toBe(2);
    expect(heatLevel(0.99)).toBe(HEAT_LEVELS.length - 1);
    expect(heatLevel(1)).toBe(HEAT_LEVELS.length - 1);
  });

  it('puts navy text only on the brightest level, light text on the rest', () => {
    expect(HEAT_LEVELS.map((level) => level.text)).toEqual([
      'ink',
      'ink',
      'ink',
      'ink',
      'ink',
      'paper',
    ]);
  });
});

describe('compactValue', () => {
  it('writes francs in thousands from 1000, rounded to one decimal', () => {
    expect(compactValue(2150_00, 'sum', false)).toBe('2.2k');
    expect(compactValue(612_40, 'sum', false)).toBe('612');
  });

  it('drops the sign unless asked to keep it', () => {
    expect(compactValue(-2150_00, 'sum', false)).toBe('2.2k');
    expect(compactValue(-2150_00, 'sum', true)).toBe('−2.2k');
  });

  it('counts Transactions, not minor units', () => {
    expect(compactValue(42, 'count', false)).toBe('42');
    expect(compactValue(1500, 'count', false)).toBe('1.5k');
  });
});

/**
 * Categories per interval's tree: Income (Salary, Side gigs) then Expense (Housing: Rent; Food:
 * Groceries), each group's subtotal row before its Categories, whatever their sizes.
 */
const grouped = source(
  [
    'Income',
    'Income › Salary',
    'Income › Side gigs',
    'Housing',
    'Housing › Rent',
    'Food',
    'Food › Groceries',
  ],
  months,
  [
    [8400_00, 8400_00, 8300_00],
    [8000_00, 8000_00, 8000_00],
    [400_00, 400_00, 300_00],
    [-2000_00, -2000_00, -2000_00],
    [-2000_00, -2000_00, -2000_00],
    [-600_00, null, -300_00],
    [-600_00, null, -300_00],
  ],
);
const tree: RowTree = {
  sections: [
    {
      label: 'Income',
      groups: [
        {
          row: 0,
          children: [
            { row: 1, label: 'Salary' },
            { row: 2, label: 'Side gigs' },
          ],
        },
      ],
    },
    {
      label: 'Expense',
      groups: [
        { row: 3, children: [{ row: 4, label: 'Rent' }] },
        { row: 5, children: [{ row: 6, label: 'Groceries' }] },
      ],
    },
  ],
};

describe('toTreeHeatmap', () => {
  it('keeps the tree’s order instead of ranking the rows, each Category under its group', () => {
    const map = toTreeHeatmap(grouped, tree);

    expect(
      map.sections.map((section) => [
        section.label,
        section.groups.map((group) => [
          group.subtotal.label,
          group.children.map((child) => child.name),
        ]),
      ]),
    ).toEqual([
      ['Income', [['Income', ['Salary', 'Side gigs']]]],
      [
        'Expense',
        [
          ['Housing', ['Rent']],
          ['Food', ['Groceries']],
        ],
      ],
    ]);
    // A Category keeps its whole label (for its accessible name) and its own links.
    expect(map.sections[0]!.groups[0]!.children[0]).toMatchObject({
      label: 'Income › Salary',
      total: 24000_00,
      totalHref: 'row:Income › Salary',
    });
    expect(map.sections[0]!.groups[0]!.subtotal.cells[0]).toMatchObject({
      value: 8400_00,
      href: 'cell:Income/Sep 2026',
    });
  });

  it('shades each Category against the largest Category cell of its own section, never the subtotals', () => {
    const map = toTreeHeatmap(grouped, tree);
    const levels = (section: number, group: number, child: number) =>
      map.sections[section]!.groups[group]!.children[child]!.cells.map(
        (cell) => cell?.level ?? null,
      );

    // Income: Salary is its largest, Side gigs a twentieth of it.
    expect(levels(0, 0, 0)).toEqual([5, 5, 5]);
    expect(levels(0, 0, 1)).toEqual([0, 0, 0]);
    // Expense is shaded on its own: Rent is darkest though smaller than Salary.
    expect(levels(1, 0, 0)).toEqual([5, 5, 5]);
    expect(levels(1, 1, 0)).toEqual([1, null, 0]);
  });

  it('totals each section from its group subtotals', () => {
    const map = toTreeHeatmap(grouped, tree);

    expect(map.sections.map((section) => section.total)).toEqual([25100_00, -6900_00]);
    expect(map.hasTotal).toBe(true);
    expect(map.isSigned).toBe(true);
  });

  it('draws no Average column unless the source links one', () => {
    const map = toTreeHeatmap(grouped, tree);

    expect(map.hasAverage).toBe(false);
    expect(map.sections[0]!.average).toBeNull();
  });

  it('averages each row over its complete columns only, a gap counting as zero', () => {
    const map = toTreeHeatmap(averaged(grouped), tree);
    const [income, expense] = map.sections;

    expect(map.hasAverage).toBe(true);
    // Sep and Oct are complete; Nov is to date and left out.
    expect(income!.groups[0]!.subtotal).toMatchObject({
      average: 8400_00,
      averageHref: 'average:Income',
    });
    expect(income!.groups[0]!.children.map((child) => child.average)).toEqual([8000_00, 400_00]);
    // Food: -600.00 in Sep, nothing in Oct: -300.00 a month.
    expect(expense!.groups[1]!.children[0]).toMatchObject({
      average: -300_00,
      averageHref: 'average:Food › Groceries',
    });
    expect(map.sections.map((section) => section.average)).toEqual([8400_00, -2300_00]);
  });

  it('rounds an average half away from zero, as the engine does', () => {
    const odd = averaged(
      source(
        ['Food', 'Food › Groceries'],
        [header('Sep 2026'), header('Oct 2026')],
        [
          [-1, -2],
          [-1, -2],
        ],
      ),
    );
    const map = toTreeHeatmap(odd, {
      sections: [
        { label: 'Expense', groups: [{ row: 0, children: [{ row: 1, label: 'Groceries' }] }] },
      ],
    });

    expect(map.sections[0]!.groups[0]!.subtotal.average).toBe(-2);
  });

  it('has no average where no column is complete, or nothing falls in the complete ones', () => {
    const partial = averaged(
      source(['Food', 'Food › Groceries'], [header('Nov 2026', true)], [[-300_00], [-300_00]]),
    );
    const none = toTreeHeatmap(partial, {
      sections: [
        { label: 'Expense', groups: [{ row: 0, children: [{ row: 1, label: 'Groceries' }] }] },
      ],
    });
    const late = toTreeHeatmap(
      averaged(
        source(['Food', 'Food › Groceries'], months, [
          [null, null, -5_00],
          [null, null, -5_00],
        ]),
      ),
      {
        sections: [
          { label: 'Expense', groups: [{ row: 0, children: [{ row: 1, label: 'Groceries' }] }] },
        ],
      },
    );

    expect(none.sections[0]!.groups[0]!.subtotal.average).toBeNull();
    expect(none.sections[0]!.average).toBeNull();
    expect(late.sections[0]!.groups[0]!.children[0]!.average).toBeNull();
  });
});

/** A source that links an Average per row, as Categories per interval's page does. */
function averaged(data: ChartSource): ChartSource {
  return { ...data, rowAverageHrefs: data.rows.map((row) => `average:${row.label}`) };
}
