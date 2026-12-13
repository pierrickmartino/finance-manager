/**
 * Where an arrow key takes the focus along a row of bars (ADR-0034's one Tab stop, in one
 * dimension): Left and Right step, stopping at the ends, Home and End go to them. Null for any
 * other key, which the bars leave to the page.
 */
export function nextBar(key: string, index: number, count: number): number | null {
  if (key === 'ArrowLeft') return Math.max(0, index - 1);
  if (key === 'ArrowRight') return Math.min(count - 1, index + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
