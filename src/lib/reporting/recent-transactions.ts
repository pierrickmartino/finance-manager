/*
 * Recent transactions, on Analytics and the Dashboard Story: the latest Transactions, newest
 * first, each with how long ago it was booked.
 */

/** The card's name, on Analytics and the Dashboard Story alike. */
export const RECENT_TRANSACTIONS = 'Recent transactions';

/** Which way a row's money moved: in, out, or between the user's own Accounts. */
export type Direction = 'received' | 'paid' | 'transfer';

/** What a row's direction is read from: its Transfer marker and its signed amount. */
export interface DirectionSource {
  /** Set when the Transaction is a whole Transfer side. */
  transferId: string | null;
  amountMinor: number;
}

/**
 * A row's direction, derived and never stored: a whole Transfer side is a Transfer; anything else
 * (a Split with a Transfer line and an Unclassified Transaction included) follows its sign, and
 * zero reads as paid since no money came in.
 */
export function directionOf({ transferId, amountMinor }: DirectionSource): Direction {
  if (transferId !== null) return 'transfer';
  return amountMinor > 0 ? 'received' : 'paid';
}

/** From this many days back, a booking date reads better as the date itself. */
const RELATIVE_DAY_LIMIT = 7;

/**
 * How long ago a booking date was, in words ("Today", "3 days ago"), or null when it is a week
 * or more back, or in the future: the caller shows the date instead.
 */
export function relativeDay(daysAgo: number): string | null {
  if (daysAgo < 0 || daysAgo >= RELATIVE_DAY_LIMIT) return null;
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return `${daysAgo} days ago`;
}
