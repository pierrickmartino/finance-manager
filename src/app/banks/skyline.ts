/** The Banks page's skyline (ADR-0054): each Bank's Accounts as blocks around a zero line. */
import type { AccountKind } from '@/lib/accounts/kinds';
import { isOpenOn, type BankBalanceRow } from './view';

/** The fields of an Account balance the skyline reads (an `AccountBalance` fits). */
export interface SkylineRow extends BankBalanceRow {
  account: BankBalanceRow['account'] & { kind: AccountKind };
}

/** One Account's block, in percent of the plot's height. */
export interface SkylineBlock {
  accountId: string;
  top: number;
  height: number;
  /** Hangs below the zero line. */
  isOwed: boolean;
  /** Its place among the Bank's blocks on its side, the largest first. */
  rank: number;
}

export interface Skyline {
  /** Where the zero line stands, in percent of the plot's height. */
  zero: number;
  /** Per Bank, in the order given. */
  columns: SkylineBlock[][];
}

interface Valued {
  accountId: string;
  kind: AccountKind;
  chfMinor: number;
}

const sizeOf = ({ chfMinor }: Valued) => Math.abs(chfMinor);
const totalSize = (values: readonly Valued[]) =>
  values.reduce((total, value) => total + sizeOf(value), 0);

/** What a Bank's total counts: its active Accounts open on the date, with a CHF value. */
function countedOf(rows: readonly SkylineRow[]): Valued[] {
  return rows.flatMap((row) => {
    const { account, balanceMinor, chf } = row;
    if (account.archivedAt || !isOpenOn(row) || balanceMinor === 0 || !chf) return [];
    return [{ accountId: account.id, kind: account.kind, chfMinor: chf.amountMinor }];
  });
}

/** What the Accounts hold together in CHF, what is owed left aside. */
export function heldMinor(rows: readonly SkylineRow[]): number {
  return totalSize(countedOf(rows).filter(({ chfMinor }) => chfMinor > 0));
}

/** The loan Accounts' total in CHF (negative); 0 without any. */
export function loansMinor(rows: readonly SkylineRow[]): number {
  return countedOf(rows)
    .filter(({ kind }) => kind === 'loan')
    .reduce((total, { chfMinor }) => total + chfMinor, 0);
}

/** One side of a Bank's column, stacked away from the zero line, the largest block against it. */
function stack(values: readonly Valued[], zero: number, scale: number, isOwed: boolean) {
  const sorted = [...values].sort((a, b) => sizeOf(b) - sizeOf(a));
  return sorted.map((value, rank): SkylineBlock => {
    const before = totalSize(sorted.slice(0, rank)) * scale;
    const height = sizeOf(value) * scale;
    const top = isOwed ? zero + before : zero - before - height;
    return { accountId: value.accountId, top, height, isOwed, rank };
  });
}

/**
 * Every Bank's blocks at one scale, which fills the plot: what is held above the zero line, what is
 * owed below it. Loan Accounts are drawn only when asked for, as one dwarfs every other Account.
 */
export function skylineOf(
  banks: readonly (readonly SkylineRow[])[],
  { hasLoans }: { hasLoans: boolean },
): Skyline {
  const sides = banks.map((rows) => {
    const drawn = countedOf(rows).filter(({ kind }) => hasLoans || kind !== 'loan');
    return {
      held: drawn.filter(({ chfMinor }) => chfMinor > 0),
      owed: drawn.filter(({ chfMinor }) => chfMinor < 0),
    };
  });
  const mostHeld = Math.max(0, ...sides.map(({ held }) => totalSize(held)));
  const mostOwed = Math.max(0, ...sides.map(({ owed }) => totalSize(owed)));
  const range = mostHeld + mostOwed;
  if (range === 0) return { zero: 100, columns: banks.map(() => []) };

  const scale = 100 / range;
  const zero = mostHeld * scale;
  return {
    zero,
    columns: sides.map(({ held, owed }) => [
      ...stack(held, zero, scale, false),
      ...stack(owed, zero, scale, true),
    ]),
  };
}
