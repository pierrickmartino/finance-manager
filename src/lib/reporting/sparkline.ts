/** A sparkline: a Key figure's values over its Period, as a line and the area under it. */

/** A sparkline drawn in a 100 × 100 box (x across, y down from the top). */
export interface Sparkline {
  line: string;
  /** The line closed down to the box's bottom, to fill under it. */
  area: string;
  /** Where each value sits, in order. */
  spots: { x: number; y: number }[];
}

/** Room left above the highest point and below the lowest, in percent of the box. */
const PAD = 10;

/**
 * The line through `values`, evenly spaced across, fitted between their own low and high (not
 * zero) so a short span still shows its shape; a flat line runs across the middle.
 */
export function sparkline(values: readonly number[]): Sparkline | null {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const x = (i: number) => (i * 100) / (values.length - 1);
  const y = (value: number) =>
    span === 0 ? 50 : PAD + ((low + span - value) / span) * (100 - 2 * PAD);
  const spots = values.map((value, i) => ({ x: x(i), y: y(value) }));
  const line = `M${spots.map((spot) => `${spot.x},${spot.y}`).join(' L')}`;
  return { line, area: `${line} L100,100 L0,100 Z`, spots };
}
