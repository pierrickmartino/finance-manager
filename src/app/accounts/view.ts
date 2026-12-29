/** Pure helpers for the Accounts page: its links, its dates and its words. */

import {
  ACCOUNT_KIND_LABELS,
  isAccountKind,
  matchesKinds,
  type AccountKind,
} from '@/lib/accounts/kinds';

import { LIST_ITEM_CLASS } from '@/components/surface';
import type { DrillOrigin } from '@/lib/reporting/drill-origin';
import { accountsHref } from '@/lib/accounts/links';
import { listed } from '@/lib/text';

export { accountsHref };

/** The `?kind=` the list is narrowed to, or null for every kind (also for one it doesn't know). */
export function accountKindOf(param: string | undefined): AccountKind | null {
  return isAccountKind(param) ? param : null;
}

/** The rows of Accounts of `kind`; every row when there is none. */
export function filterByKind<T extends { account: { kind: AccountKind } }>(
  rows: readonly T[],
  kind: AccountKind | null,
): T[] {
  return rows.filter((row) => matchesKinds(row.account.kind, kind && [kind]));
}

/** The page total over every kind (GLOSSARY). */
export const NET_WORTH = 'Net worth';

/** What the page total is: Net worth over every kind, else the total of the kind shown. */
export function totalLabel(kind: AccountKind | null): string {
  return kind ? `Total of ${ACCOUNT_KIND_LABELS[kind].toLowerCase()} Accounts` : NET_WORTH;
}

/** What Net worth sums, under its total: the Accounts, and what is valued by hand beside them. */
export function netWorthNote(
  realEstate: readonly unknown[],
  lifePolicies: readonly unknown[],
): string {
  const counted = [
    'Account',
    ...(realEstate.length > 0 ? ['Real Estate'] : []),
    ...(lifePolicies.length > 0 ? ['Life policy'] : []),
  ];
  return `Every ${listed(counted)} in CHF; a loan counts against it.`;
}

const MAX_QUOTED_LENGTH = 20;

/** The message for a `?date=` that is no date: it quotes it (shortened) and says what is shown. */
export function invalidDateMessage(value: string): string {
  const quoted = value.length > MAX_QUOTED_LENGTH ? `${value.slice(0, MAX_QUOTED_LENGTH)}…` : value;
  return `“${quoted}” isn't a date, so these are today's balances.`;
}

/** Leaves room for the year before a date, which the page always reads too. */
const EARLIEST_DATE = '0010-01-01';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether `date` is a real calendar date (YYYY-MM-DD). */
function isCalendarDate(date: string): boolean {
  if (!ISO_DATE.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

/** Whether `date` is a real calendar date after `today`. */
export function isFutureDate(date: string, today: string): boolean {
  return isCalendarDate(date) && date > today;
}

/** Whether `date` is a real calendar date up to `latest`, that day included. */
function isPastDate(date: string, latest: string): boolean {
  return isCalendarDate(date) && date >= EARLIEST_DATE && date <= latest;
}

/** The page's date: the requested one, or today for one that is no date or is still to come. */
export function shownDate(requested: string, today: string): string {
  return isPastDate(requested, today) ? requested : today;
}

/** The compared date `?since=` names; null for none, or for one after the date shown. */
export function pickedSince(requested: string | undefined, date: string): string | null {
  return requested && isPastDate(requested, date) ? requested : null;
}

/**
 * Where the date and kind filters lead: the date left out when it is today (or none), the kind
 * left out when it is every kind, the way back to the page whose figure opened the list kept.
 */
export function filtersHref(
  values: { date: string; since: string; kind: string; origin?: DrillOrigin | null },
  today: string,
): string {
  return accountsHref({
    date: values.date && values.date !== today ? values.date : undefined,
    since: values.since || undefined,
    kind: accountKindOf(values.kind) ?? undefined,
    origin: values.origin ?? undefined,
  });
}

/** The id of an Account's row in the list, which takes focus once it is created. */
export const accountRowId = (accountId: string): string => `account-${accountId}`;

/**
 * An Account row's look in the list: a master list's row (`LIST_ITEM_CLASS`), an archived one in
 * `muted` until selected. Rows stack, so on a touch screen each grows its own padding to 44px
 * (ADR-0034) rather than an overlapping hit area.
 */
export function rowClass(isSelected: boolean, isArchived: boolean): string {
  const state = isSelected
    ? LIST_ITEM_CLASS.selected
    : `${LIST_ITEM_CLASS.idle} ${isArchived ? 'text-muted' : ''}`;
  return `items-center justify-between gap-3 rounded-md px-2 py-2 text-sm pointer-coarse:py-3 ${state}`;
}
