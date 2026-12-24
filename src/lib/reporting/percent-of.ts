/**
 * What a change's % is a share of: the earlier value when it is above zero (`positive`), or its
 * size whatever its sign (`size`), for Profit, so that a loss shrinking reads as a % up.
 */
export type PercentBase = 'positive' | 'size';

/** Past ten times the earlier value (1000%), the base is too small for a % to say anything. */
const MAX_PERCENT = 10;

/** A change as a share of the earlier value; null where a % says nothing. */
export function percentOf(
  amount: number,
  earlier: number,
  base: PercentBase = 'positive',
): number | null {
  if (earlier === 0 || (base === 'positive' && earlier < 0)) return null;
  // From a gain to a loss, or back: no share of the one is the other.
  if (Math.sign(earlier + amount) === -Math.sign(earlier)) return null;
  const percent = amount / Math.abs(earlier);
  return Math.abs(percent) > MAX_PERCENT ? null : percent;
}
