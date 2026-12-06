import { divideRounded } from './average';
import type { Heatmap } from './heatmap';
import { periodWords } from './period-words';

/** A figure stated in words under a table: what it is, its amount, and its Drill-down. */
export interface IntervalFact {
  label: string;
  /** CHF minor units. */
  value: number;
  /** Null where nothing opens it: an average, or an Interval with no Transaction. */
  href: string | null;
}

/**
 * One row of a heatmap read across its complete Intervals: the best and the weakest of them, each
 * named in full and opening its cell, then their average, rounded as the engine rounds. A partial
 * Interval (cut short at the Period's start, or still running "to date") is left out of all three,
 * so a month six days old is never ranked and never drags the average down. A complete Interval
 * with no Transaction counts as zero. With one complete Interval only its average is given; with
 * none, or no such row, nothing.
 */
export function intervalFacts(map: Heatmap, rowKey: string): IntervalFact[] {
  const row = map.rows.find((candidate) => candidate.key === rowKey);
  if (!row) return [];
  const complete = map.columns.flatMap((column, c) => {
    if (column.isPartial) return [];
    const cell = row.cells[c] ?? null;
    return [{ label: column.fullLabel, value: cell?.value ?? 0, href: cell?.href ?? null }];
  });
  if (complete.length === 0) return [];
  const { noun, adjective } = periodWords({ rows: map.columns });
  const total = complete.reduce((sum, interval) => sum + interval.value, 0);
  const average: IntervalFact = {
    label: `${adjective} average`,
    value: divideRounded(total, complete.length),
    href: null,
  };
  if (complete.length === 1) return [average];
  const best = complete.reduce((a, b) => (b.value > a.value ? b : a));
  const weakest = complete.reduce((a, b) => (b.value < a.value ? b : a));
  return [
    { ...best, label: `Best ${noun}: ${best.label}` },
    { ...weakest, label: `Weakest ${noun}: ${weakest.label}` },
    average,
  ];
}
