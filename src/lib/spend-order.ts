/**
 * The order of a list whose rows carry a total over the Period (the Payees and Tags lists): A-Z
 * (the default), or largest spend first.
 */
export type ListOrder = 'name' | 'spend';

/** The order a `?sort=` value names: "spend", else A-Z. */
export function parseListOrder(value: unknown): ListOrder {
  return value === 'spend' ? 'spend' : 'name';
}

/** An item's total over the Period: null when it has nothing in it. */
interface SpendTotal {
  totalMinor: number | null;
}

/**
 * The items by money out over the Period, largest first: the most negative total at the top, then
 * those with a zero or positive total, then those with nothing in the Period. Items that spent the
 * same keep their A-Z order. `items` must come A-Z; `totals` goes by item id.
 */
export function orderBySpend<Item extends { id: string }>(
  items: readonly Item[],
  totals: ReadonlyMap<string, SpendTotal>,
): Item[] {
  // Spenders by their (negative) total, then every other active item at 0, then the empty at 1.
  const rankOf = (item: Item): number => {
    const totalMinor = totals.get(item.id)?.totalMinor ?? null;
    if (totalMinor === null) return 1;
    return Math.min(totalMinor, 0);
  };
  // A stable sort: equal ranks keep the A-Z order.
  return [...items].sort((a, b) => rankOf(a) - rankOf(b));
}
