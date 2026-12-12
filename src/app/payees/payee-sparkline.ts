import type { Formatter } from '@/lib/format';
import { pathThrough } from '@/lib/reporting/smooth-path';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { intervalName, intervalNoun, moneyOutScale } from './interval-scale';

/**
 * A Payee's sparkline (spec #352, ticket #355): its net per Interval over the Payee total's Period,
 * in a 100 × 100 box (x across, y down from the top). Money out goes up, so a rising cost
 * climbs; the scale is the Payee's own, its largest Interval reaching the edge. Partial Intervals are
 * set apart as on Analytics' Key figures (ADR-0016): the segment into the Interval to date dashed,
 * ending in a hollow point, and the segment out of a first Interval cut short dashed.
 */

export interface PayeeSparklineInterval {
  /** The Payee's net in the Interval, in CHF minor units: below zero is money out. */
  valueMinor: number;
  /** Cut short by the Period, or still running. */
  isPartial: boolean;
  /** The current Interval, still running. */
  isToDate: boolean;
}

export interface PayeeSparklineShape {
  /** Where each Interval sits, oldest first. */
  spots: { x: number; y: number }[];
  /** Where zero sits, for the zero line. */
  zeroY: number;
  /** The line through the complete Intervals; empty when there are none. */
  solid: string;
  /** The segments into partial Intervals, first and last; null when none is partial. */
  partial: string | null;
  /** The latest Interval, where its point sits: hollow while it runs. */
  last: { x: number; y: number; isToDate: boolean };
}

/** Room left above the highest point and below the lowest, in percent of the box. */
const PAD = 10;

/**
 * Where each Interval's net sits: the largest Interval of money out at the top, the largest of money
 * in at the foot, zero between them (at the foot for a Payee that only costs).
 */
function spotsOf(values: readonly number[]): Pick<PayeeSparklineShape, 'spots' | 'zeroY'> {
  const { out, span } = moneyOutScale(values);
  const y = (value: number) =>
    span === 0 ? 100 - PAD : PAD + ((out + value) / span) * (100 - 2 * PAD);
  const x = (i: number) => (i * 100) / (values.length - 1);
  return { spots: values.map((value, i) => ({ x: x(i), y: y(value) })), zeroY: y(0) };
}

/** The sparkline's shape; null from fewer than two Intervals, which draw no line. */
export function payeeSparkline(
  intervals: readonly PayeeSparklineInterval[],
): PayeeSparklineShape | null {
  if (intervals.length < 2) return null;
  const { spots, zeroY } = spotsOf(intervals.map((interval) => interval.valueMinor));
  const lastIndex = spots.length - 1;
  const isFirstPartial = intervals[0]!.isPartial;
  const lastMonth = intervals[lastIndex]!;
  const isLastPartial = lastMonth.isPartial;
  // With two Intervals only, the first segment and the last are the same one.
  const partials = [
    isFirstPartial ? pathThrough(spots, 0, 1) : null,
    isLastPartial && !(isFirstPartial && lastIndex === 1)
      ? pathThrough(spots, lastIndex - 1, lastIndex)
      : null,
  ].filter((path) => path !== null);
  return {
    spots,
    zeroY,
    solid: pathThrough(spots, isFirstPartial ? 1 : 0, isLastPartial ? lastIndex - 1 : lastIndex),
    partial: partials.length === 0 ? null : partials.join(' '),
    last: { ...spots[lastIndex]!, isToDate: lastMonth.isToDate },
  };
}

/**
 * The sparkline's text equivalent, for assistive technology: each Interval's net in CHF, oldest
 * first, the partial Intervals set apart as every chart label sets them ("to date", "(partial)").
 */
export function payeeSparklineText(
  intervals: readonly (PayeeSparklineInterval & { key: string; label: string })[],
  fmt: Formatter,
): string {
  const amounts = intervals.map(
    (interval) =>
      `${intervalName(interval)} ${fmt.amount(interval.valueMinor, { currency: BASE_CURRENCY })}`,
  );
  return `By ${intervalNoun(intervals)}: ${amounts.join(', ')}`;
}
