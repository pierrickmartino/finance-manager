/** A run of pages left out of the page numbers. */
export type PageGap = 'gap';

/** Pages either side of the current one that are always listed. */
const NEIGHBOURS = 1;

/**
 * The page numbers to offer: the first, the last and the current with its neighbours, a gap
 * for each run left out. A run of one page is listed instead, a gap would take its place.
 * Nothing for a single page.
 */
export function pageNumbers(current: number, count: number): (number | PageGap)[] {
  if (count <= 1) return [];
  const isListed = (page: number) =>
    page === 1 || page === count || Math.abs(page - current) <= NEIGHBOURS;
  const listed = Array.from({ length: count }, (_, i) => i + 1).filter(
    (page) => isListed(page) || (isListed(page - 1) && isListed(page + 1)),
  );
  return listed.flatMap((page, i) =>
    i > 0 && page - listed[i - 1]! > 1 ? (['gap', page] as const) : [page],
  );
}
