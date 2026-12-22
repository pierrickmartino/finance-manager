/** Pure helpers for the Accounts page: its links, the selected Account, grouping and totals. */

import {
  ACCOUNT_KIND_LABELS,
  isAccountKind,
  matchesKinds,
  type AccountKind,
} from '@/lib/accounts/kinds';

/** The fields of an Account balance these helpers read (an `AccountBalance` fits). */
export interface BalanceRow {
  account: { id: string; bankName: string; archivedAt: Date | null; openingDate: string | null };
  /** The day whose end the balance is for. */
  date: string;
  /** Set when a Balance snapshot gives the balance: that snapshot's date. */
  snapshotDate: string | null;
  /** Minor units of the Account's own Currency. */
  balanceMinor: number;
  chf: { amountMinor: number } | null;
}

/** The field of a line valued by hand the total reads (a Real Estate or a Life policy fits). */
export interface ValuedLine {
  /** Its value on the page's date, in CHF minor units. */
  valueMinor: number;
}

import { LIST_ITEM_CLASS } from '@/components/surface';
import { accountsHref } from '@/lib/accounts/links';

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

/**
 * What the detail pane shows: the Account the URL names, else the one last selected (`remembered`,
 * while it is still listed), else the first one listed; nothing when none is listed.
 */
export function selectAccount<T extends BalanceRow>(
  rows: readonly T[],
  accountParam: string | undefined,
  remembered?: string,
): T | null {
  const byId = (id: string | undefined) =>
    id === undefined ? undefined : rows.find((candidate) => candidate.account.id === id);
  const row = byId(accountParam) ?? byId(remembered) ?? rows[0];
  return row ?? null;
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
 * The CHF total of the Accounts open on the date, as Net worth sums them (GLOSSARY): an archived
 * Account counts while it still holds money, and a zero balance needs no FX rate. Accounts without
 * one cannot be summed: they are left out and counted, so the page can say so. Each Real Estate and
 * Life policy listed under the Accounts (`valued`) adds its value on the date, in CHF (ADR-0045,
 * ADR-0047). `counted` is how many
 * lines the total sums; with none, there is no total to show (never a CHF 0.00 that means
 * nothing).
 */
export function totalChfMinor(
  rows: readonly BalanceRow[],
  valued: readonly ValuedLine[] = [],
): {
  amountMinor: number;
  missingRates: number;
  counted: number;
} {
  const summable = rows.filter(
    (row) => isOpenOn(row) && (!row.account.archivedAt || row.balanceMinor !== 0),
  );
  const values = summable.map((row) => row.chf?.amountMinor ?? (row.balanceMinor === 0 ? 0 : null));
  const rated = values.filter((value) => value !== null);
  const summed = [...rated, ...valued.map((line) => line.valueMinor)];
  return {
    amountMinor: summed.reduce((sum, value) => sum + value, 0),
    missingRates: values.length - rated.length,
    counted: summed.length,
  };
}

/**
 * The rows `totalChfMinor` leaves out for want of an FX rate: open on the date and holding money in
 * a Currency the date has no rate for. The page names them.
 */
export function rowsWithoutRate<T extends BalanceRow>(rows: readonly T[]): T[] {
  return rows.filter((row) => isOpenOn(row) && row.chf === null && row.balanceMinor !== 0);
}

/**
 * Whether the list folds the row away under "Archived": an archived Account that holds nothing on
 * the date. One still holding money stays among the others, as Net worth still counts it.
 */
export function isFoldedArchived(row: Pick<BalanceRow, 'account' | 'balanceMinor'>): boolean {
  return row.account.archivedAt !== null && row.balanceMinor === 0;
}

/** The cookie the Accounts page keeps the last selected Account in, its default selection. */
export const SELECTED_ACCOUNT_COOKIE = 'accounts-selected';

/** The page total over every kind (GLOSSARY). */
export const NET_WORTH = 'Net worth';

/** What the page total is: Net worth over every kind, else the total of the kind shown. */
export function totalLabel(kind: AccountKind | null): string {
  return kind ? `Total of ${ACCOUNT_KIND_LABELS[kind].toLowerCase()} Accounts` : NET_WORTH;
}

/** What Net worth sums, under its total: the Accounts, and what is valued by hand beside them. */
export function netWorthNote(
  realEstate: readonly ValuedLine[],
  lifePolicies: readonly ValuedLine[],
): string {
  const counted = [
    'Account',
    ...(realEstate.length > 0 ? ['Real Estate'] : []),
    ...(lifePolicies.length > 0 ? ['Life policy'] : []),
  ];
  const last = counted.at(-1)!;
  const listed = counted.length === 1 ? last : `${counted.slice(0, -1).join(', ')} and ${last}`;
  return `Every ${listed} in CHF; a loan counts against it.`;
}

const MAX_QUOTED_LENGTH = 20;

/** The message for a `?date=` that is no date: it quotes it (shortened) and says what is shown. */
export function invalidDateMessage(value: string): string {
  const quoted = value.length > MAX_QUOTED_LENGTH ? `${value.slice(0, MAX_QUOTED_LENGTH)}…` : value;
  return `“${quoted}” isn't a date, so these are today's balances.`;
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

/**
 * Where the date and kind filters lead: the selected Account kept, the
 * date left out when it is today (or none), the kind left out when it is every kind.
 */
export function filtersHref(
  values: { account: string | undefined; date: string; kind: string },
  today: string,
): string {
  return accountsHref({
    account: values.account,
    date: values.date && values.date !== today ? values.date : undefined,
    kind: accountKindOf(values.kind) ?? undefined,
  });
}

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

/** Quiet text in an Account row: `muted`, which reads on the selected row's `accent-tint` too. */
export const ROW_QUIET_CLASS = 'text-muted';
