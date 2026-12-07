/** Pure helpers for the Accounts page: its links, the selected Account, grouping and totals. */

import { isAccountKind, matchesKinds, type AccountKind } from '@/server/services/accounts/input';

/** The fields of an Account balance these helpers read (an `AccountBalance` fits). */
export interface BalanceRow {
  account: { id: string; bankName: string; archivedAt: Date | null; openingDate: string | null };
  /** The day whose end the balance is for. */
  date: string;
  /** Set when a Balance snapshot gives the balance: that snapshot's date. */
  snapshotDate: string | null;
  chf: { amountMinor: number } | null;
}

/** `?account=new` shows the New Account form in the detail pane. */
export const NEW_ACCOUNT = 'new';

export { accountsHref } from '@/lib/accounts/links';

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

export type Selection<T> = { type: 'new' } | { type: 'account'; row: T };

/**
 * What the detail pane shows: the Account the URL names, else the first one listed; the New
 * Account form when asked for, or when there is no Account yet.
 */
export function selectAccount<T extends BalanceRow>(
  rows: readonly T[],
  accountParam: string | undefined,
): Selection<T> {
  if (accountParam === NEW_ACCOUNT) return { type: 'new' };
  const row = rows.find((candidate) => candidate.account.id === accountParam) ?? rows[0];
  return row ? { type: 'account', row } : { type: 'new' };
}

/** The rows grouped by Bank, Banks and rows in the order they are listed. */
export function groupByBank<T extends BalanceRow>(
  rows: readonly T[],
): { bankName: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    groups.set(row.account.bankName, [...(groups.get(row.account.bankName) ?? []), row]);
  }
  return [...groups].map(([bankName, bankRows]) => ({ bankName, rows: bankRows }));
}

/**
 * Whether the Account existed on the row's date: from its opening date on (that day included),
 * or earlier when a Balance snapshot already gives its balance. Before then its balance is not
 * zero but nothing at all: it is shown as not open, never as an amount or a change.
 */
export function isOpenOn(row: Pick<BalanceRow, 'account' | 'date' | 'snapshotDate'>): boolean {
  const { openingDate } = row.account;
  return row.snapshotDate !== null || !openingDate || openingDate <= row.date;
}

/**
 * The CHF total of the active Accounts open on the date. Accounts without an FX rate cannot be
 * summed: they are left out and counted, so the page can say so. `counted` is how many Accounts
 * the total sums; with none, there is no total to show (never a CHF 0.00 that means nothing).
 */
export function totalChfMinor(rows: readonly BalanceRow[]): {
  amountMinor: number;
  missingRates: number;
  counted: number;
} {
  const summable = rows.filter((row) => !row.account.archivedAt && isOpenOn(row));
  const rated = summable.filter((row) => row.chf !== null);
  return {
    amountMinor: rated.reduce((sum, row) => sum + row.chf!.amountMinor, 0),
    missingRates: summable.length - rated.length,
    counted: rated.length,
  };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether `date` is a real calendar date (YYYY-MM-DD) after `today`. */
export function isFutureDate(date: string, today: string): boolean {
  if (!ISO_DATE.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  const isRealDate = !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
  return isRealDate && date > today;
}

const MS_PER_DAY = 86_400_000;

function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** The earlier dates the detail pane compares the balance with, oldest first. */
export function balanceDates(date: string): { label: string; date: string }[] {
  return [
    { label: 'End of last year', date: `${Number(date.slice(0, 4)) - 1}-12-31` },
    { label: '90 days earlier', date: daysBefore(date, 90) },
    { label: '30 days earlier', date: daysBefore(date, 30) },
  ];
}
