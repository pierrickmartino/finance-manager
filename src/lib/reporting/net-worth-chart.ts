import type { AccountKind } from '@/server/services/accounts/input';
import type { NetWorthBand } from './net-worth-card';
import type { PeriodValue } from './period-values';
import type { Scale } from './plot-scale';

/**
 * The Net worth card's geometry: where its bands, line and markers sit in a 100 × 100 box (in
 * percent: x across, y down from the top), drawn by `overview/net-worth-mark.tsx`.
 */

/** Where a band sits at one point: from `low` to `high`, in money. */
export interface Span {
  low: number;
  high: number;
}

/** A spot in the box. */
export interface Spot {
  x: number;
  y: number;
}

interface Stack {
  spans: Span[][];
  /** The top of the positive bands so far at each point, and the bottom of the negative ones. */
  above: number[];
  below: number[];
}

/** Each band's span per point, in band order: positive values stack up from zero, negative ones down. */
export function stackBands(bands: readonly NetWorthBand[]): Span[][] {
  const zeros = (bands[0]?.points ?? []).map(() => 0);
  const empty: Stack = { spans: [], above: zeros, below: zeros };
  return bands.reduce<Stack>((stack, band) => {
    const values = band.points.map((point) => point.value);
    const spans = values.map((value, i) => {
      const base = value >= 0 ? stack.above[i]! : stack.below[i]!;
      return { low: Math.min(base, base + value), high: Math.max(base, base + value) };
    });
    return {
      spans: [...stack.spans, spans],
      above: stack.above.map((top, i) => top + Math.max(0, values[i] ?? 0)),
      below: stack.below.map((bottom, i) => bottom + Math.min(0, values[i] ?? 0)),
    };
  }, empty).spans;
}

/** A band's outline: along its top edge, then back along its bottom; a stepped band steps. */
export function bandPath(spans: readonly Span[], isStepped: boolean, scale: Scale): string {
  const edge = (pick: (span: Span) => number) =>
    spans.flatMap((span, i) => {
      const at = `${scale.x(i)},${scale.y(pick(span))}`;
      return isStepped && i > 0 ? [`${scale.x(i)},${scale.y(pick(spans[i - 1]!))}`, at] : [at];
    });
  const top = edge((span) => span.high);
  const bottom = edge((span) => span.low).reverse();
  return `M${[...top, ...bottom].join(' L')} Z`;
}

/** A band's kind and its span at one point. */
export interface KindSpan {
  key: AccountKind;
  span: Span;
}

/**
 * Which band is under the pointer at `height` down the box (0 at its top, 100 at its foot),
 * among the bands' `spans` at one point: the kind whose span holds it, or none.
 */
export function bandUnder(
  height: number,
  spans: readonly KindSpan[],
  scale: Scale,
): AccountKind | null {
  // A kind with no balance at the point spans nothing, so it holds no height, not even its edge.
  const hit = spans.find(
    ({ span }) =>
      span.low < span.high && scale.y(span.high) <= height && height <= scale.y(span.low),
  );
  return hit?.key ?? null;
}

/** Where a marker `at` points along the line sits: between the two points either side of it. */
export function alongLine(points: readonly PeriodValue[], at: number, scale: Scale): Spot {
  const before = Math.min(Math.floor(at), points.length - 1);
  const after = Math.min(before + 1, points.length - 1);
  const through = at - before;
  const value = points[before]!.value + (points[after]!.value - points[before]!.value) * through;
  return { x: scale.x(before) + (scale.x(after) - scale.x(before)) * through, y: scale.y(value) };
}
