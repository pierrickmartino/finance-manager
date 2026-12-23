/** A tile and what it grows into are one element to the eye: it settles without a bounce. */
export const GROW = { type: 'spring', stiffness: 320, damping: 36 } as const;
/** No movement, sizes included: reduced motion, and the map's first layout. */
export const STILL = { duration: 0 } as const;

/** The name a Payee's tile shares with its open detail. */
export const tileLayoutId = (payeeId: string) => `payee-tile-${payeeId}`;
/** The name a tile's bars share with the detail's chart. */
export const barsLayoutId = (payeeId: string) => `payee-bars-${payeeId}`;
/** The name the "smaller Payees" tile of a map shares with the map it opens. */
export const levelLayoutId = (level: number) => `payee-map-${level}`;
