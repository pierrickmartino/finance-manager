import { CHART_PALETTE } from '@/components/chart-palette';
import type { CategoryGroupType, CategoryTotalInterval } from '@/server/services/categories';

/**
 * The Categories page's chart (docs/design-system/charts.md, "Charts"): one bar per Interval of the
 * Period, stacked by the group's Categories in their order, each in its series colour. Drawn in the
 * group's own direction (GLOSSARY, Category total): money out up for Expense and Capital, money in
 * up for Income; what runs the other way (a refund) hangs below the zero line, stacking down.
 * Positions are % of the plot's height, from its top. Amounts in CHF minor units.
 */

/** A net in the group's direction: positive is drawn up. */
export function upward(type: CategoryGroupType, valueMinor: number): number {
  return type === 'income' ? valueMinor : -valueMinor;
}

/** How many Categories get a hue of their own; the rest share the muted "Other" tone. */
const SERIES_HUES = CHART_PALETTE.series.length;

/** The colour of the Category at `index` in its group, assigned in order. */
export function seriesColor(index: number): string {
  return index < SERIES_HUES ? CHART_PALETTE.series[index]! : 'var(--color-muted)';
}

/** One Category's part of an Interval's bar. */
export interface StackedSegment {
  id: string;
  top: number;
  height: number;
  /** The Category's net in the Interval, signed as booked. */
  valueMinor: number;
}

export interface StackedBar {
  interval: CategoryTotalInterval;
  /** The Categories with something in the Interval, in their order. */
  segments: StackedSegment[];
  /** The net of every Category in the Interval, signed as booked. */
  totalMinor: number;
}

export interface StackedBarsPlot {
  /** Where the zero line sits, in % of the plot from its top. */
  zeroTop: number;
  /** The tallest stack in the group's direction, in minor units: what the plot's top stands for. */
  topMinor: number;
  bars: StackedBar[];
}

export interface StackedSeries {
  id: string;
  /** The same Intervals for every series, oldest first. */
  intervals: readonly CategoryTotalInterval[];
}

/** Each Interval's bar, on one scale spanning the tallest stack up and the deepest down. */
export function stackedBars(
  type: CategoryGroupType,
  series: readonly StackedSeries[],
): StackedBarsPlot {
  const intervals = series[0]?.intervals ?? [];
  const sums = intervals.map((_, i) => {
    const values = series.map((s) => upward(type, s.intervals[i]!.valueMinor));
    return {
      up: values.reduce((sum, value) => sum + Math.max(0, value), 0),
      down: values.reduce((sum, value) => sum + Math.max(0, -value), 0),
    };
  });
  const up = Math.max(0, ...sums.map((sum) => sum.up));
  const down = Math.max(0, ...sums.map((sum) => sum.down));
  const range = up + down;
  // With nothing either side, the zero line sits at the foot.
  const zeroTop = range === 0 ? 100 : (up / range) * 100;
  const scale = (minor: number) => (range === 0 ? 0 : (minor / range) * 100);

  const bars = intervals.map((interval, i): StackedBar => {
    let above = zeroTop;
    let below = zeroTop;
    const segments = series.flatMap((s): StackedSegment[] => {
      const valueMinor = s.intervals[i]!.valueMinor;
      const value = upward(type, valueMinor);
      if (value === 0) return [];
      const height = scale(Math.abs(value));
      if (value > 0) {
        above -= height;
        return [{ id: s.id, top: above, height, valueMinor }];
      }
      const top = below;
      below += height;
      return [{ id: s.id, top, height, valueMinor }];
    });
    const totalMinor = series.reduce((sum, s) => sum + s.intervals[i]!.valueMinor, 0);
    return { interval, segments, totalMinor };
  });
  return { zeroTop, topMinor: up, bars };
}
