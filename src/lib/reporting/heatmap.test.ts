import { describe, expect, it } from 'vitest';
import type { ReportHeader } from '@/server/services/reporting';
import type { ChartSource, RowTree } from './chart-data';
import {
  cellText,
  compactValue,
  DEVIATION_LEVELS,
  deviationLevel,
  HEAT_LEVELS,
  heatLevel,
  partialKey,
  toHeatmap,
  toTreeHeatmap,
  UNCLASSIFIED_LEVELS,
} from './heatmap';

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

/** The usual step of DEVIATION_LEVELS: neither above nor below a row's average. */
const USUAL = 3;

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
    expect(toHeatmap(spending).columns).toEqual(
      [
        { label: 'Sep', fullLabel: 'Sep 2026', isPartial: false, isRunning: false },
        { label: 'Oct', fullLabel: 'Oct 2026', isPartial: false, isRunning: false },
        { label: 'Nov', fullLabel: 'Nov 2026 to date', isPartial: true, isRunning: true },
      ].map((column) => ({ key: expect.anything(), ...column })),
    );
  });

  it("tells a column cut short at the Period's start from the one still running", () => {
    const cut = { ...header('Dec 2025', true), isCutShort: true };
    const map = toHeatmap(source(['Rent'], [cut, header('Jan 2026', true)], [[1, 2]]));

    expect(map.columns.map(({ fullLabel, isRunning }) => [fullLabel, isRunning])).toEqual([
      ['Dec 2025 (partial)', false],
      ['Jan 2026 to date', true],
    ]);
  });

  it('adds the year to a month whose short name comes twice, so two Decembers read apart', () => {
    const months = ['Dec 2025', 'Jan 2026', 'Nov 2026', 'Dec 2026'].map((label) => header(label));

    const map = toHeatmap(source(['Rent'], months, [[1, 2, 3, 4]]));

    expect(map.columns.map((column) => column.label)).toEqual(['Dec ’25', 'Jan', 'Nov', 'Dec ’26']);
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

  it('puts dark text only on the brightest level, light text on the rest', () => {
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
    // The hyphen-minus of the amounts beside it (its Total, every figure the formatter writes).
    expect(compactValue(-2150_00, 'sum', true)).toBe('-2.2k');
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
    // With no complete column, the Average column is left out, and the key says why.
    expect(none).toMatchObject({ hasAverage: false, hasNoCompleteInterval: true });
    expect(late).toMatchObject({ hasAverage: true, hasNoCompleteInterval: false });
  });

  it('leaves out the running column while nothing is booked in it, and names it for the key', () => {
    const running = toTreeHeatmap(
      source(['Food', 'Food › Groceries'], months, [
        [-5_00, -6_00, null],
        [-5_00, -6_00, null],
      ]),
      {
        sections: [
          { label: 'Expense', groups: [{ row: 0, children: [{ row: 1, label: 'Groceries' }] }] },
        ],
      },
    );

    expect(running.columns.map((column) => column.label)).toEqual(['Sep', 'Oct']);
    // Two Decembers keep their years though the second is left out: the key still names it.
    const decembers = ['Dec 2025', 'Nov 2026', 'Dec 2026'].map((label, i) =>
      header(label, i === 2),
    );
    const twice = toTreeHeatmap(source(['Food'], decembers, [[-1, -2, null]]), {
      sections: [{ label: 'Expense', groups: [{ row: 0, children: [] }] }],
    });
    expect(twice.columns.map((column) => column.label)).toEqual(['Dec ’25', 'Nov']);
    expect(twice.emptyRunning).toMatchObject({ label: 'Dec ’26' });
    expect(running.sections[0]!.groups[0]!.subtotal.cells).toHaveLength(2);
    expect(running.sections[0]!.groups[0]!.children[0]!.cells).toHaveLength(2);
    expect(running.emptyRunning).toMatchObject({ fullLabel: 'Nov 2026 to date' });
    // Something booked today keeps it.
    expect(toTreeHeatmap(grouped, tree).columns).toHaveLength(3);
    expect(toTreeHeatmap(grouped, tree).emptyRunning).toBeNull();
  });

  it('names the Interval its columns are, for the Average: per month', () => {
    const keyed = (key: string) => ({ ...header(key), key });
    const unitOf = (keys: string[]) =>
      toTreeHeatmap(averaged(source(['Food'], keys.map(keyed), [keys.map(() => 1)])), {
        sections: [{ label: 'Expense', groups: [{ row: 0, children: [] }] }],
      }).interval;

    expect(unitOf(['2026-10', '2026-11'])).toBe('month');
    expect(unitOf(['2026-Q3', '2026-Q4'])).toBe('quarter');
    expect(unitOf(['2025', '2026'])).toBe('year');
    expect(unitOf(['Total'])).toBe('Interval');
  });
});

/**
 * The tree above plus what is still Unclassified: money in (a refund of 50.00 in October) and
 * money out (charges of 12.00 in September and 3.00 in November), each a row of its own.
 */
const withUnclassified = source(
  [...grouped.rows.map((row) => row.label), 'Unclassified › Money in', 'Unclassified › Money out'],
  months,
  [...grouped.cells, [null, 50_00, null], [-12_00, null, -3_00]],
);
const unclassifiedTree: RowTree = {
  ...tree,
  unclassified: [
    { row: 7, label: 'Money in' },
    { row: 8, label: 'Money out' },
  ],
};

describe('deviationLevel', () => {
  it('is the usual step within a tenth of the average, whatever the sign', () => {
    expect(DEVIATION_LEVELS[USUAL]!.meaning).toBe('usual');
    expect(deviationLevel(-100_00, -100_00)).toBe(USUAL);
    expect(deviationLevel(-109_00, -100_00)).toBe(USUAL);
    expect(deviationLevel(-90_01, -100_00)).toBe(USUAL);
    expect(deviationLevel(8500_00, 8000_00)).toBe(USUAL);
  });

  it('steps up past a tenth, three tenths and six tenths above it', () => {
    expect(deviationLevel(-90_00, -100_00)).toBe(USUAL - 1);
    expect(deviationLevel(-110_00, -100_00)).toBe(USUAL + 1);
    expect(deviationLevel(-130_00, -100_00)).toBe(USUAL + 2);
    expect(deviationLevel(-160_00, -100_00)).toBe(USUAL + 3);
    expect(deviationLevel(-500_00, -100_00)).toBe(USUAL + 3);
    expect(deviationLevel(8800_00, 8000_00)).toBe(USUAL + 1);
  });

  it('steps down the same way, a refund against a row of spending the furthest below', () => {
    expect(deviationLevel(-70_00, -100_00)).toBe(USUAL - 2);
    expect(deviationLevel(-40_00, -100_00)).toBe(USUAL - 3);
    expect(deviationLevel(20_00, -100_00)).toBe(0);
    expect(deviationLevel(-1_00, 8000_00)).toBe(0);
  });

  it('runs from far below to far above, said in words for assistive technology', () => {
    expect(DEVIATION_LEVELS.map((level) => level.meaning)).toEqual([
      'far below usual',
      'below usual',
      'a little below usual',
      'usual',
      'a little above usual',
      'above usual',
      'far above usual',
    ]);
  });
});

describe('toTreeHeatmap with Averages', () => {
  it('shades each Category against its own average, leaving partial columns uncompared', () => {
    const map = toTreeHeatmap(averaged(grouped), tree);
    const levels = (section: number, group: number, child: number) =>
      map.sections[section]!.groups[group]!.children[child]!.cells.map((cell) =>
        cell === null ? 'empty' : cell.level,
      );

    expect(map.shading).toBe('deviation');
    // Salary, Side gigs and Rent book the same each complete month: usual. Nov is to date.
    expect(levels(0, 0, 0)).toEqual([USUAL, USUAL, null]);
    expect(levels(0, 0, 1)).toEqual([USUAL, USUAL, null]);
    expect(levels(1, 0, 0)).toEqual([USUAL, USUAL, null]);
    // Groceries averages -300.00: -600.00 in Sep is twice that, far above.
    expect(levels(1, 1, 0)).toEqual([USUAL + 3, 'empty', null]);
  });

  it('leaves a row uncompared when it has no average, its money only in partial columns', () => {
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

    expect(late.sections[0]!.groups[0]!.children[0]!.cells[2]!.level).toBeNull();
  });

  it('keeps shading by size when there is no average to compare with', () => {
    expect(toTreeHeatmap(grouped, tree).shading).toBe('size');
    const partial = averaged(
      source(['Food', 'Food › Groceries'], [header('Nov 2026', true)], [[-1], [-1]]),
    );
    const none = toTreeHeatmap(partial, {
      sections: [
        { label: 'Expense', groups: [{ row: 0, children: [{ row: 1, label: 'Groceries' }] }] },
      ],
    });
    expect(none.shading).toBe('size');
    expect(none.sections[0]!.groups[0]!.children[0]!.cells[0]!.level).toBe(heatLevel(1));
  });

  it('keeps shading Unclassified by size, on its own scale', () => {
    const map = toTreeHeatmap(averaged(withUnclassified), unclassifiedTree);
    expect(map.unclassified!.rows[0]!.cells[1]!.level).toBe(5);
  });
});

/** The fixture's tree with its Expense section read as spending, as Categories per interval does. */
const spendingTree: RowTree = {
  ...tree,
  sections: tree.sections.map((section) =>
    section.label === 'Expense' ? { ...section, isSpending: true } : section,
  ),
};

describe('toTreeHeatmap reading spending positive (ADR-0033)', () => {
  it('reads a spending section positive: its cells, subtotals, Totals, Averages and heading', () => {
    const map = toTreeHeatmap(averaged(grouped), spendingTree);
    const expense = map.sections[1]!;
    const groceries = expense.groups[1]!.children[0]!;

    expect(groceries.cells.map((cell) => cell?.value ?? null)).toEqual([600_00, null, 300_00]);
    expect(groceries).toMatchObject({ total: 900_00, average: 300_00 });
    expect(expense.groups[0]!.subtotal.cells[0]!.value).toBe(2000_00);
    expect(expense).toMatchObject({ total: 6900_00, average: 2300_00 });
    // Its links still open what was booked; Income is left as it is.
    expect(groceries.cells[0]!.href).toBe('cell:Food › Groceries/Sep 2026');
    expect(map.sections[0]!.total).toBe(25100_00);
  });

  it('shades a spending row the same way: more spent is above usual', () => {
    const map = toTreeHeatmap(averaged(grouped), spendingTree);
    expect(map.sections[1]!.groups[1]!.children[0]!.cells[0]!.level).toBe(USUAL + 3);
  });

  it('reads a refund in a spending row negative, and says the table is signed', () => {
    const refunded = source(['Food', 'Food › Groceries'], months, [
      [-100_00, 20_00, -100_00],
      [-100_00, 20_00, -100_00],
    ]);
    const map = toTreeHeatmap(refunded, {
      sections: [
        {
          label: 'Expense',
          isSpending: true,
          groups: [{ row: 0, children: [{ row: 1, label: 'Groceries' }] }],
        },
      ],
    });

    expect(map.sections[0]!.groups[0]!.children[0]!.cells[1]!.value).toBe(-20_00);
    expect(map.isSigned).toBe(true);
  });

  it('reads Unclassified money out positive when the tree says it is spending', () => {
    const map = toTreeHeatmap(withUnclassified, {
      ...unclassifiedTree,
      unclassified: [
        { row: 7, label: 'Money in' },
        { row: 8, label: 'Money out', isSpending: true },
      ],
    });
    expect(map.unclassified!.rows[1]).toMatchObject({ total: 15_00 });
    expect(map.unclassified!.rows[0]).toMatchObject({ total: 50_00 });
  });
});

describe('toTreeHeatmap cell units', () => {
  it('writes every cell in whole francs while each fits in five digits', () => {
    expect(toTreeHeatmap(grouped, tree).unit).toBe('whole');
  });

  it('writes every cell in thousands once any cell, a subtotal’s included, reaches 100’000', () => {
    const large = source(['Income', 'Income › Salary'], months, [
      [100_000_00, 10_00, null],
      [99_000_00, 10_00, null],
    ]);
    const map = toTreeHeatmap(large, {
      sections: [
        { label: 'Income', groups: [{ row: 0, children: [{ row: 1, label: 'Salary' }] }] },
      ],
    });
    expect(map.unit).toBe('thousands');
  });
});

describe('cellText', () => {
  it('writes whole francs with the formatter’s grouping, or thousands to one decimal', () => {
    const group = (minor: number) => String(minor / 100);
    expect(cellText(7850_00, 'whole', group)).toBe('7850');
    expect(cellText(7850_00, 'thousands', group)).toBe('7.9k');
    expect(cellText(-75_00, 'thousands', group)).toBe('-0.1k');
    expect(cellText(-14_400_00, 'thousands', group)).toBe('-14.4k');
  });
});

describe('toTreeHeatmap with Unclassified', () => {
  it('sets Unclassified apart after the sections, money in then money out, each named in full', () => {
    const map = toTreeHeatmap(withUnclassified, unclassifiedTree);

    expect(map.sections.map((section) => section.label)).toEqual(['Income', 'Expense']);
    expect(map.unclassified!.label).toBe('Unclassified');
    expect(
      map.unclassified!.rows.map((row) => [row.label, row.name, row.total, row.totalHref]),
    ).toEqual([
      ['Unclassified › Money in', 'Money in', 50_00, 'row:Unclassified › Money in'],
      ['Unclassified › Money out', 'Money out', -15_00, 'row:Unclassified › Money out'],
    ]);
    expect(map.unclassified!.rows[1]!.cells[0]).toMatchObject({
      value: -12_00,
      href: 'cell:Unclassified › Money out/Sep 2026',
    });
  });

  it('heads Unclassified with its label alone, no total and no average', () => {
    const map = toTreeHeatmap(averaged(withUnclassified), unclassifiedTree);

    // Its two rows carry the figures: a sum of money in and money out would net them again.
    expect(map.unclassified).toStrictEqual({ label: 'Unclassified', rows: expect.any(Array) });
  });

  it('shades its rows against their own largest cell, not the Categories', () => {
    const map = toTreeHeatmap(withUnclassified, unclassifiedTree);
    const levels = map.unclassified!.rows.map((row) =>
      row.cells.map((cell) => cell?.level ?? null),
    );

    // 50.00 is its largest: 12.00 is under a quarter of it, 3.00 a little over a twentieth.
    expect(levels).toEqual([
      [null, 5, null],
      [1, null, 0],
    ]);
    // The Categories keep their shades: Unclassified does not change their largest.
    expect(map.sections[0]!.groups[0]!.children[0]!.cells[0]!.level).toBe(5);
  });

  it('averages each of its rows over the complete columns', () => {
    const map = toTreeHeatmap(averaged(withUnclassified), unclassifiedTree);
    const [moneyIn, moneyOut] = map.unclassified!.rows;

    // Sep and Oct are complete: 50.00 and -12.00 over two months.
    expect(moneyIn).toMatchObject({
      average: 25_00,
      averageHref: 'average:Unclassified › Money in',
    });
    expect(moneyOut!.average).toBe(-6_00);
  });

  it('has no Unclassified section when the tree holds none', () => {
    expect(toTreeHeatmap(grouped, tree).unclassified).toBeNull();
    expect(toTreeHeatmap(grouped, { ...tree, unclassified: [] }).unclassified).toBeNull();
  });

  it('has as many warning steps as heat steps, quietest first', () => {
    expect(UNCLASSIFIED_LEVELS).toHaveLength(HEAT_LEVELS.length);
    const mixes = UNCLASSIFIED_LEVELS.map((level) => level.mix);
    expect(mixes).toEqual([...mixes].sort((a, b) => a - b));
  });
});

describe('partialKey', () => {
  const column = (isPartial: boolean, isRunning: boolean) => ({
    key: null,
    label: '',
    fullLabel: '',
    isPartial,
    isRunning,
  });

  it('says what the partial columns’ marks mean: cut short, still running, or both', () => {
    const cut = column(true, false);
    const running = column(true, true);
    const whole = column(false, false);

    expect(partialKey([whole, whole])).toBeNull();
    expect(partialKey([whole, running])).toBe('to date: still running');
    expect(partialKey([cut, whole])).toBe("partial: cut short by the Period's start");
    expect(partialKey([cut, whole, running])).toBe(
      "partial: cut short by the Period's start · to date: still running",
    );
  });
});

/** A source that links an Average per row, as Categories per interval's page does. */
function averaged(data: ChartSource): ChartSource {
  return { ...data, rowAverageHrefs: data.rows.map((row) => `average:${row.label}`) };
}
