/**
 * Where a reader was in a scrolling table when they opened a figure's Drill-down: its scroll and
 * the link they opened, kept per page (path and query, so each Period keeps its own) until they
 * come back, so the table opens where they left it.
 */
export interface ReturnPlace {
  left: number;
  top: number;
  /** The opened link's `href`, focused again on the way back; null for none. */
  href: string | null;
  /** When it was left, in milliseconds since the epoch. */
  at: number;
}

/** How long a place is kept: a reader back after longer starts the table afresh. */
export const RETURN_PLACE_TTL_MS = 30 * 60 * 1000;

/** The storage key of a page's place: its path and query. */
export const placeKey = (pathname: string, search: string): string =>
  `return-place:${pathname}${search}`;

export const serializePlace = (place: ReturnPlace): string => JSON.stringify(place);

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A stored place, or null when there is none, it is not one, or it was left too long ago. */
export function parsePlace(raw: string | null, now: number): ReturnPlace | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { left, top, href, at } = value as Record<string, unknown>;
  if (!isNumber(left) || !isNumber(top) || !isNumber(at)) return null;
  if (href !== null && typeof href !== 'string') return null;
  if (now - at > RETURN_PLACE_TTL_MS) return null;
  return { left, top, href, at };
}
