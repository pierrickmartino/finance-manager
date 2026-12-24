/**
 * Reading a line chart's plot point by point (docs/design-system/charts.md, "Charts"): which point the
 * pointer is nearest, and where a key steps to. The plot's points sit evenly across its width,
 * the first at its left edge and the last at its right. Shared by every line chart's pointer
 * (`overview/use-plot-pointer.ts`).
 */

/**
 * How far across a plot `width` wide a pointer `offset` from its left edge is: 0 at the left,
 * 1 within a pixel of the right. The browser gives the pointer in whole pixels, so on a plot whose
 * points are less than a pixel apart the right edge itself is out of reach: reading the last
 * pixel as the end keeps the last point (today) pickable however narrow the plot.
 */
export function alongPlot(offset: number, width: number): number {
  const span = width - 1;
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, offset / span));
}

/** The point nearest `along`, how far across the plot the pointer is (0 its left, 1 its right). */
export function nearestIndex(along: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.round(along * (count - 1))));
}

/** Where `key` moves the picked point: a step either way or to either end; null for other keys. */
export function steppedIndex(key: string, index: number, count: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return Math.max(0, index - 1);
    case 'ArrowRight':
      return Math.min(count - 1, index + 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
