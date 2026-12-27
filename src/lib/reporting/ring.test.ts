import { describe, expect, it } from 'vitest';
import type { ReportHeader } from '@/server/services/reporting';
import type { ChartSource } from './chart-data';
import { RING_TONES, ringArcPath, ringSlices } from './ring';

const UNCLASSIFIED = 'Unclassified';

/** A row by its label; "Unclassified" is the "none" bucket (no Category). */
const header = (label: string): ReportHeader => ({
  key: label === UNCLASSIFIED ? null : label,
  label,
  isPartial: false,
});

/** One part per row; the values are the row totals. */
function parts(entries: [string, number][]): ChartSource {
  const values = entries.map(([, value]) => value);
  return {
    measure: 'sum',
    rows: entries.map(([label]) => header(label)),
    columns: [],
    cells: values.map((value) => [value]),
    rowTotals: values,
    columnTotals: [],
    total: values.reduce((a, b) => a + b, 0),
    hrefs: {
      cells: entries.map(([label]) => [`cell:${label}`]),
      rowTotals: entries.map(([label]) => `row:${label}`),
      columnTotals: [],
      total: 'total',
    },
    drill: null,
  };
}

const TURN = Math.PI * 2;

describe('ringSlices', () => {
  it('orders the parts largest first, each a tone darker than the next', () => {
    const slices = ringSlices(
      parts([
        ['Transport', 200],
        ['Housing', 600],
        ['Groceries', 200],
      ]),
    );

    expect(slices.map(({ label, share, tone }) => [label, share, tone])).toEqual([
      ['Housing', 0.6, 0],
      ['Transport', 0.2, 1],
      ['Groceries', 0.2, 2],
    ]);
    expect(slices[0]).toMatchObject({ value: 600, href: 'row:Housing', isOther: false });
  });

  it('runs clockwise from the top, the slices meeting end to start around one full turn', () => {
    const slices = ringSlices(
      parts([
        ['Housing', 500],
        ['Groceries', 300],
        ['Transport', 200],
      ]),
    );

    expect(slices[0]!.start).toBe(0);
    expect(slices[1]!.start).toBeCloseTo(slices[0]!.end);
    expect(slices[2]!.start).toBeCloseTo(slices[1]!.end);
    expect(slices[2]!.end).toBeCloseTo(TURN);
    expect(slices[0]!.end).toBeCloseTo(0.5 * TURN);
  });

  it('sizes a negative part by its magnitude and keeps its sign', () => {
    const slices = ringSlices(
      parts([
        ['Housing', 600],
        ['Refunds', -200],
        ['Groceries', 200],
      ]),
    );

    expect(slices.map(({ label, value, share }) => [label, value, share])).toEqual([
      ['Housing', 600, 0.6],
      ['Refunds', -200, 0.2],
      ['Groceries', 200, 0.2],
    ]);
  });

  it('marks only the parts whose sign goes against the whole', () => {
    const expenses = ringSlices(
      parts([
        ['Housing', -600],
        ['Refunds', 100],
        ['Groceries', -200],
      ]),
    );

    expect(expenses.map(({ label, isCounter }) => [label, isCounter])).toEqual([
      ['Housing', false],
      ['Groceries', false],
      ['Refunds', true],
    ]);
  });

  it('names the five largest parts, each its own step of the ramp, then folds the rest into "Other", last whatever its size', () => {
    const entries: [string, number][] = [
      ['A', 100],
      ['B', 90],
      ['C', 80],
      ['D', 70],
      ['E', 60],
      ['F', 50],
      ['G', 40],
      ['H', 300],
      ['I', 300],
    ];

    const slices = ringSlices(parts(entries));

    expect(slices.map((slice) => slice.label)).toEqual(['H', 'I', 'A', 'B', 'C', 'Other']);
    const last = slices.at(-1)!;
    expect(last).toMatchObject({ label: 'Other', isOther: true, href: null });
    expect(slices.slice(0, -1).every((slice) => !slice.isOther)).toBe(true);
    // One flat step each: the ramp has five, so no two named parts share or nearly share one.
    expect(RING_TONES).toBe(5);
    expect(slices.slice(0, -1).map((slice) => slice.tone)).toEqual([0, 1, 2, 3, 4]);
  });

  it('folds six parts too: a sixth would need a step the ramp does not have', () => {
    const entries = 'ABCDEF'.split('').map((label, i): [string, number] => [label, 60 - i]);

    const slices = ringSlices(parts(entries));

    expect(slices.map((slice) => slice.label)).toEqual(['A', 'B', 'C', 'D', 'E', 'Other']);
  });

  it('keeps what "Other" folds, largest first by magnitude, on "Other" alone', () => {
    const slices = ringSlices(
      parts([
        ['F', -5],
        ['A', -100],
        ['B', -90],
        ['G', 10],
        ['C', -80],
        ['D', -70],
        ['E', -60],
        ['H', -20],
      ]),
    );

    expect(slices.at(-1)).toMatchObject({
      isOther: true,
      value: -15,
      folded: [
        { label: 'H', value: -20 },
        { label: 'G', value: 10 },
        { label: 'F', value: -5 },
      ],
    });
    expect(slices.slice(0, -1).every((slice) => slice.folded === undefined)).toBe(true);
  });

  it('ranks a part merely named "Other" by its size, as any part, when nothing is folded', () => {
    const slices = ringSlices(
      parts([
        ['Other', 100],
        ['Housing', 300],
        ['Groceries', 50],
      ]),
    );

    expect(slices.map(({ label, isOther, tone }) => [label, isOther, tone])).toEqual([
      ['Housing', false, 0],
      ['Other', false, 1],
      ['Groceries', false, 2],
    ]);
  });

  describe('with Unclassified', () => {
    it('draws it last, after "Other", whatever its size, its share out of a whole that counts it', () => {
      const entries: [string, number][] = [
        ['Unclassified', -280],
        ...'ABCDEFGHI'.split('').map((label): [string, number] => [label, -80]),
      ];

      const slices = ringSlices(parts(entries), { includeUnclassified: true });

      expect(
        slices.map(({ label, share, isOther, isUnclassified }) => [
          label,
          share,
          isOther,
          isUnclassified,
        ]),
      ).toEqual([
        ['A', 0.08, false, false],
        ['B', 0.08, false, false],
        ['C', 0.08, false, false],
        ['D', 0.08, false, false],
        ['E', 0.08, false, false],
        ['Other', 0.32, true, false],
        ['Unclassified', 0.28, false, true],
      ]);
      expect(slices.at(-1)).toMatchObject({
        value: -280,
        href: 'row:Unclassified',
        isCounter: false,
      });
      expect(slices.at(-1)!.end).toBeCloseTo(TURN);
    });

    it('marks a positive Unclassified among expenses as a counter part', () => {
      const slices = ringSlices(
        parts([
          ['Housing', -600],
          ['Unclassified', 200],
        ]),
        { includeUnclassified: true },
      );

      expect(
        slices.map(({ label, share, isCounter, isUnclassified }) => [
          label,
          share,
          isCounter,
          isUnclassified,
        ]),
      ).toEqual([
        ['Housing', 0.75, false, false],
        ['Unclassified', 0.25, true, true],
      ]);
    });

    it('draws no part for an Unclassified netting to zero', () => {
      const slices = ringSlices(
        parts([
          ['Housing', -600],
          ['Unclassified', 0],
        ]),
        { includeUnclassified: true },
      );

      expect(slices.map((slice) => slice.label)).toEqual(['Housing']);
    });
  });

  it('is empty when every part is zero', () => {
    expect(ringSlices(parts([['Housing', 0]]))).toEqual([]);
  });
});

describe('ringArcPath', () => {
  const ring = { size: 160, outer: 78, inner: 52 };

  it('draws a quarter turn from the top as an outer arc, then back along the inner one', () => {
    expect(ringArcPath(0, TURN / 4, ring)).toBe(
      'M80.00,2.00 A78,78 0 0 1 158.00,80.00 L132.00,80.00 A52,52 0 0 0 80.00,28.00 Z',
    );
  });

  it('flags arcs over half a turn as large', () => {
    expect(ringArcPath(0, TURN * 0.75, ring)).toContain('A78,78 0 1 1');
  });

  it('prints fixed decimals, so the server and the browser draw the same path', () => {
    const path = ringArcPath(0.1, 1.3, ring);

    for (const number of path.match(/\d+\.\d+/g) ?? []) {
      expect(number.split('.')[1]).toHaveLength(2);
    }
  });
});
