import type { TotalInterval } from '@/server/services/analytics/interval-totals';
import { moneyOutScale, intervalName } from './interval-scale';

/**
 * The Payee and Tag detail panes' bars (docs/design-system/charts.md, "Charts"): one per Interval, its net
 * in neutral ink over a zero line, money out drawn up and an Interval with a positive net below.
 * Positions are % of the plot's height, from its top. Amounts in minor units.
 */

/** An Interval to draw, with where its bar leads. */
export interface LinkedInterval extends TotalInterval {
  /** The Transactions behind the Interval's net. */
  href: string;
}

export interface IntervalBar {
  key: string;
  /** The Interval's name, a partial one set apart: "Mar 2026", "Dec 2025 (partial)", "Dec 2026 to date". */
  name: string;
  valueMinor: number;
  /** Where the bar starts and how tall it is, in % of the plot. */
  top: number;
  height: number;
  /** Money out: drawn up from the zero line; a positive net hangs below it. */
  isAboveZero: boolean;
  /** Cut short by the Period, or still running ("to date"): hatched, as a partial Interval. */
  isPartial: boolean;
  /** The Transactions behind the Interval's net. */
  href: string;
}

export interface IntervalBarsPlot {
  /** Where the zero line sits, in % of the plot from its top. */
  zeroTop: number;
  /** The largest Interval of money out, in minor units: what the plot's top stands for. */
  topMinor: number;
  bars: IntervalBar[];
}

/** The bars of some Intervals, oldest first, on one scale spanning every Interval and zero. */
export function intervalBars(intervals: readonly LinkedInterval[]): IntervalBarsPlot {
  // Money out goes up: a bar's height is the Interval's net, sign flipped.
  const plotted = intervals.map((interval) => -interval.valueMinor);
  const { out, span } = moneyOutScale(intervals.map((interval) => interval.valueMinor));
  const range = Math.max(1, span);
  // With nothing either side, the zero line sits at the foot, as under money out.
  const zeroTop = span === 0 ? 100 : (out / range) * 100;

  const bars = intervals.map((interval, i): IntervalBar => {
    const value = plotted[i]!;
    const height = (Math.abs(value) / range) * 100;
    const isAboveZero = value >= 0;
    return {
      key: interval.key,
      name: intervalName(interval),
      valueMinor: interval.valueMinor,
      top: isAboveZero ? zeroTop - height : zeroTop,
      height,
      isAboveZero,
      isPartial: interval.isPartial,
      href: interval.href,
    };
  });
  return { zeroTop, topMinor: out, bars };
}

/** The most Interval labels that fit under the plot side by side: the quarters of two years. */
const MAX_LABELS_SIDE_BY_SIDE = 8;

/**
 * Whether the Interval at `index` of `count` is labelled under the plot: every one when they fit,
 * else every other one, counting back from the latest, which is always labelled.
 */
export function isIntervalLabelled(index: number, count: number): boolean {
  const step = count <= MAX_LABELS_SIDE_BY_SIDE ? 1 : 2;
  return (count - 1 - index) % step === 0;
}
