import { describe, expect, it } from 'vitest';
import type { Heatmap, HeatmapColumn, HeatmapRow } from './heatmap';
import { intervalFacts } from './interval-facts';

const column = (key: string, label: string, isPartial = false): HeatmapColumn => ({
  key,
  label: label.split(' ')[0]!,
  fullLabel: label,
  isPartial,
  isRunning: isPartial,
});

const row = (key: string, values: (number | null)[]): HeatmapRow => ({
  key,
  label: key,
  cells: values.map((value, c) =>
    value === null ? null : { value, href: `cell:${key}/${c}`, level: 0 },
  ),
  total: values.reduce<number>((sum, value) => sum + (value ?? 0), 0),
  totalHref: `row:${key}`,
});

const MONTHS = [
  column('2026-01', 'Jan 2026'),
  column('2026-02', 'Feb 2026'),
  column('2026-03', 'Mar 2026'),
  column('2026-04', 'Apr 2026', true),
];

const heatmap = (columns: HeatmapColumn[], rows: HeatmapRow[]): Heatmap => ({
  columns,
  rows,
  hasTotal: columns.length > 1,
  isSigned: true,
});

describe('intervalFacts', () => {
  it("gives the row's best and weakest complete Interval, then their average, each named in full", () => {
    // Arrange
    const map = heatmap(MONTHS, [
      row('income', [900_00, 900_00, 900_00, 900_00]),
      row('profit', [300_00, -100_00, 500_01, 9_000_00]),
    ]);

    // Act
    const facts = intervalFacts(map, 'profit');

    // Assert
    expect(facts).toEqual([
      { label: 'Best month: Mar 2026', value: 500_01, href: 'cell:profit/2', leftOut: 0 },
      { label: 'Weakest month: Feb 2026', value: -100_00, href: 'cell:profit/1', leftOut: 0 },
      { label: 'Monthly average', value: 233_34, href: null, leftOut: 0 },
    ]);
  });

  it('leaves out the running Interval, whose figure is still to date', () => {
    const map = heatmap(MONTHS, [row('profit', [100_00, 200_00, 300_00, -5_000_00])]);

    const weakest = intervalFacts(map, 'profit')[1];

    expect(weakest).toEqual({
      label: 'Weakest month: Jan 2026',
      value: 100_00,
      href: 'cell:profit/0',
      leftOut: 0,
    });
  });

  it('counts a complete Interval with no Transaction as zero, with nothing to open', () => {
    const map = heatmap(MONTHS.slice(0, 2), [row('profit', [400_00, null])]);

    expect(intervalFacts(map, 'profit')).toEqual([
      { label: 'Best month: Jan 2026', value: 400_00, href: 'cell:profit/0', leftOut: 0 },
      { label: 'Weakest month: Feb 2026', value: 0, href: null, leftOut: 0 },
      { label: 'Monthly average', value: 200_00, href: null, leftOut: 0 },
    ]);
  });

  it('says what a ranked Interval leaves out, as classifying it could change the ranking', () => {
    const map = heatmap(MONTHS, [
      row('profit', [100_00, 400_00, 200_00, 0]),
      row('unclassified', [null, -2_450_00, null, null]),
    ]);

    const [best, weakest, average] = intervalFacts(map, 'profit', 'unclassified');

    expect(best).toMatchObject({ label: 'Best month: Feb 2026', leftOut: -2_450_00 });
    expect(weakest?.leftOut).toBe(0);
    expect(average?.leftOut).toBe(0);
  });

  it('speaks of the grain the columns are in', () => {
    const quarters = [column('2025-Q4', 'Q4 2025'), column('2026-Q1', 'Q1 2026')];
    const map = heatmap(quarters, [row('profit', [1_00, 2_00])]);

    expect(intervalFacts(map, 'profit').map((fact) => fact.label)).toEqual([
      'Best quarter: Q1 2026',
      'Weakest quarter: Q4 2025',
      'Quarterly average',
    ]);
  });

  it('gives only the average with one complete Interval: it is both best and weakest', () => {
    const map = heatmap(MONTHS.slice(2), [row('profit', [50_00, 10_00])]);

    expect(intervalFacts(map, 'profit')).toEqual([
      { label: 'Monthly average', value: 50_00, href: null, leftOut: 0 },
    ]);
  });

  it('gives nothing with no complete Interval, or without the row', () => {
    expect(intervalFacts(heatmap(MONTHS.slice(3), [row('profit', [7_00])]), 'profit')).toEqual([]);
    expect(intervalFacts(heatmap(MONTHS, [row('income', [1, 2, 3, 4])]), 'profit')).toEqual([]);
  });
});
