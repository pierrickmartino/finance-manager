/*
 * How a Card lays out from its own width (docs/design-system/foundations.md, "Breakpoints"), shared
 * by the loaded Card and its placeholder so one edit changes both. Plain values, not a client
 * module, so the server-rendered placeholder can read them too.
 */

/**
 * The rings' geometry, in SVG units: the box (and viewBox) they share, and each one's outer and
 * inner radii. The Comparison period's stands inside the Period's, thinner.
 */
export const RING = { size: 160, outer: 78, inner: 60 } as const;
export const EARLIER_RING = { size: RING.size, outer: 56, inner: 49 } as const;

/**
 * The rings' box: two fifths of the Card's width beside the list from `@lg`, which leaves its
 * columns of amounts room; below, as wide as a phone allows. The SVG scales with it.
 */
export const RING_SIZE_CLASS = 'aspect-square w-full max-w-64 @lg:w-2/5 @lg:max-w-none';

/** The rings and their list: the list below them under `@lg`, beside them from `@lg`. */
export const RING_LAYOUT_CLASS = 'flex flex-col items-center gap-6 @lg:flex-row';

/** A ring's list: the Card's width below the ring, the rest of the row beside it. */
export const RING_LIST_CLASS = 'w-full @lg:w-auto @lg:min-w-0 @lg:flex-1';
