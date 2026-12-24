/**
 * A chart's plot geometry, shared by every line chart and plate (docs/design-system/charts.md,
 * "Charts"): where `count` evenly spaced points and their values sit in a 100 × 100 box (in
 * percent: x across from the left, y down from the top), and which side of a point a label
 * hangs from so it stays inside the box.
 */

/** Maps money and point index into the box. */
export interface Scale {
  x: (index: number) => number;
  y: (value: number) => number;
}

/** The scale fitting `count` points and every value (and zero) into the box. */
export function scaleOf(count: number, values: readonly number[]): Scale {
  const low = Math.min(0, ...values);
  const span = Math.max(0, ...values) - low || 1;
  return {
    x: (i) => (count > 1 ? (i * 100) / (count - 1) : 50),
    y: (value) => 100 - ((value - low) / span) * 100,
  };
}

/** Which side of its point a value label hangs from, so it stays inside the plot's width. */
export type LabelSide = 'start' | 'center' | 'end';

/**
 * A label past the middle ends at its point, one before it starts there, and one in the
 * middle (a lone point) is centred on it.
 */
export function labelSide(x: number): LabelSide {
  if (x > 50) return 'end';
  return x < 50 ? 'start' : 'center';
}
