import { z } from 'zod';
import { dateParts, monthIndex, swissToday } from '@/lib/dates';
import { listAccounts } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import type { Queryable } from '@/server/db/client';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { loadRateTable } from '../fx';
import { findMortgage } from './mortgage';
import { loadPledgedAccounts, type PledgedAccount } from './pledges';
import { TRANCHE_COLUMNS, type TrancheTerms } from './tranches';

/** A Tranche on a date: its terms, its Account and its balance then. */
export interface TrancheSummary extends TrancheTerms {
  accountName: string;
  bankName: string;
  currency: string;
  openingBalanceMinor: number;
  openingDate: string | null;
  /** The balance at the end of the date, in the Tranche's own Currency (negative: owed). */
  balanceMinor: number;
  /** That balance in CHF at the date's rate; null when no rate is known by then. */
  chfBalanceMinor: number | null;
  /** Whole months from the date to the Maturity date, 0 once under a month; null without one. */
  monthsLeft: number | null;
  /**
   * Repaid to zero by the date, after a full repayment or a Refinancing: shown as closed, still
   * listed in the Mortgage's history. A Tranche that has not borrowed yet is not closed.
   */
  isClosed: boolean;
}

/** A Pledged 3a on a date: its Account and its balance then. */
export interface PledgedSummary extends PledgedAccount {
  /** The balance at the end of the date, in the 3a's own Currency. */
  balanceMinor: number;
  /** That balance in CHF at the date's rate; null when no rate is known by then. */
  chfBalanceMinor: number | null;
}

/** A Mortgage on a date: its Tranches, its Pledged 3a Accounts, its Outstanding balance and Net debt. */
export interface MortgageSummary {
  id: string;
  name: string;
  date: string;
  tranches: TrancheSummary[];
  /**
   * What the Tranches owe at the end of the date, the sum of their balances in CHF (negative);
   * null when a Tranche's balance has no rate to CHF.
   */
  outstandingBalanceMinor: number | null;
  /** The 3a Accounts pledged to the Mortgage, by Bank and name. */
  pledged: PledgedSummary[];
  /**
   * The Outstanding balance plus the Pledged 3a balances, in CHF at the date's rate (negative
   * while the 3a do not cover the debt); null when a balance has no rate to CHF.
   */
  netDebtMinor: number | null;
}

/** Whole months from `from` until `to`, never below 0. */
function monthsUntil(from: string, to: string): number {
  const dayShort = dateParts(to).day < dateParts(from).day ? 1 : 0;
  return Math.max(0, monthIndex(to) - monthIndex(from) - dayShort);
}

function sumOrNull(values: readonly (number | null)[]): number | null {
  return values.reduce<number | null>(
    (total, value) => (total === null || value === null ? null : total + value),
    0,
  );
}

/** The Accounts among `accountIds` with a Transaction booked on or before `date`. */
async function withTransactionsBy(
  db: Queryable,
  accountIds: readonly string[],
  date: string,
): Promise<Set<string>> {
  const result = await db.query<{ accountId: string }>(
    `SELECT DISTINCT account_id AS "accountId" FROM "transaction"
     WHERE account_id = ANY($1::uuid[]) AND booking_date <= $2`,
    [accountIds, date],
  );
  return new Set(result.rows.map((row) => row.accountId));
}

const summaryInput = z.object({
  date: z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' }).optional(),
});

/** A Mortgage on `date` (default: today in Switzerland), its Tranches by start date, then as added. */
export async function getMortgageSummary(
  ctx: ServiceContext,
  id: string,
  options: { date?: string } = {},
): Promise<MortgageSummary> {
  const date = parseInput(summaryInput, options).date ?? swissToday();
  const mortgage = await findMortgage(ctx.db, id);
  const [terms, pledgedAccounts, accounts] = await Promise.all([
    ctx.db.query<TrancheTerms>(
      `SELECT ${TRANCHE_COLUMNS} FROM tranche tr
       JOIN account a ON a.id = tr.account_id
       WHERE tr.mortgage_id = $1 ORDER BY tr.start_date, tr.created_at, lower(a.name), a.id`,
      [id],
    ),
    loadPledgedAccounts(ctx.db, id),
    listAccounts(ctx),
  ]);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const dated = terms.rows.map((row) => ({ terms: row, account: accountById.get(row.accountId)! }));
  const pledgedDated = pledgedAccounts.map((pledged) => ({
    pledged,
    account: accountById.get(pledged.accountId)!,
  }));
  const [balances, pledgedBalances, rates, moved] = await Promise.all([
    nativeBalancesAt(
      ctx.db,
      dated.map(({ account }) => ({ account, date })),
    ),
    nativeBalancesAt(
      ctx.db,
      pledgedDated.map(({ account }) => ({ account, date })),
    ),
    loadRateTable(ctx, { from: date, to: date }),
    withTransactionsBy(
      ctx.db,
      dated.map(({ account }) => account.id),
      date,
    ),
  ]);
  // A zero balance (repaid, or not yet opened) is zero in any Currency: it needs no rate.
  const toChf = (balanceMinor: number, currency: string): number | null =>
    balanceMinor === 0 ? 0 : (rates.toChf(balanceMinor, currency, date)?.amountMinor ?? null);
  const tranches = dated.map(({ terms: row, account }, index): TrancheSummary => {
    const balanceMinor = balances[index]!;
    return {
      ...row,
      accountName: account.name,
      bankName: account.bankName,
      currency: account.currency,
      openingBalanceMinor: account.openingBalanceMinor,
      openingDate: account.openingDate,
      balanceMinor,
      chfBalanceMinor: toChf(balanceMinor, account.currency),
      monthsLeft: row.maturityDate === null ? null : monthsUntil(date, row.maturityDate),
      // At zero with a Transaction by then, the Tranche was repaid: no Transaction, it has not borrowed.
      isClosed: balanceMinor === 0 && moved.has(account.id),
    };
  });
  const pledged = pledgedDated.map(({ pledged: row }, index): PledgedSummary => {
    const balanceMinor = pledgedBalances[index]!;
    return { ...row, balanceMinor, chfBalanceMinor: toChf(balanceMinor, row.currency) };
  });
  const outstandingBalanceMinor = sumOrNull(tranches.map((tranche) => tranche.chfBalanceMinor));
  const netDebtMinor = sumOrNull([
    outstandingBalanceMinor,
    ...pledged.map((account) => account.chfBalanceMinor),
  ]);
  return { ...mortgage, date, tranches, outstandingBalanceMinor, pledged, netDebtMinor };
}
