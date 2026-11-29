/*
 * Recent transactions, on Analytics and the Dashboard Story: the latest Transactions, newest
 * first, each with how long ago it was booked.
 */

/** The card's name, on Analytics and the Dashboard Story alike. */
export const RECENT_TRANSACTIONS = 'Recent transactions';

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
