/**
 * Reading a line chart's plot point by point (docs/design-system.md, "Charts"): which point the
 * pointer is nearest, and where a key steps to. The plot's points sit evenly across its width,
 * the first at its left edge and the last at its right. Shared by every line chart's pointer
 * (`overview/use-plot-pointer.ts`).
 */

/** The point nearest `along`, how far across the plot the pointer is (0 its left, 1 its right). */
export function nearestIndex(along: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.round(along * (count - 1))));
}

/** Where `key` moves the picked point: a step either way, or to either end; null for any other key. */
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
