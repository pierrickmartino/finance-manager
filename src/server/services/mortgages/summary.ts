import { z } from 'zod';
import { dateParts, monthIndex, swissToday } from '@/lib/dates';
import { listAccounts, type Account } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import type { Queryable } from '@/server/db/client';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { loadRateTable, type RateTable } from '../fx';
import { balanceInChf, sumOrNull } from './chf';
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

/**
 * The Accounts among `accountIds` that owed something by the end of `date`: a negative opening
 * balance opened by then, or a negative balance at the end of a day of their Transactions.
 */
async function owedBy(
  db: Queryable,
  accountIds: readonly string[],
  date: string,
): Promise<Set<string>> {
  const result = await db.query<{ accountId: string }>(
    `SELECT a.id AS "accountId" FROM account a
     WHERE a.id = ANY($1::uuid[])
       AND ((a.opening_balance_minor < 0 AND (a.opening_date IS NULL OR a.opening_date <= $2))
         OR EXISTS (
              SELECT 1 FROM (
                SELECT t.booking_date,
                       sum(sum(t.amount_minor)) OVER (ORDER BY t.booking_date) AS running
                  FROM "transaction" t
                 WHERE t.account_id = a.id AND t.booking_date <= $2
                 GROUP BY t.booking_date) day
               WHERE day.running
                     + CASE WHEN a.opening_date IS NULL OR a.opening_date <= day.booking_date
                            THEN a.opening_balance_minor ELSE 0 END < 0))`,
    [accountIds, date],
  );
  return new Set(result.rows.map((row) => row.accountId));
}

const summaryInput = z.object({
  date: z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' }).optional(),
});

interface DatedTranche {
  terms: TrancheTerms;
  account: Account;
}

/** The Mortgage's Tranche terms, by start date, then as added. */
async function loadTrancheTerms(db: Queryable, mortgageId: string): Promise<TrancheTerms[]> {
  const result = await db.query<TrancheTerms>(
    `SELECT ${TRANCHE_COLUMNS} FROM tranche tr
     JOIN account a ON a.id = tr.account_id
     WHERE tr.mortgage_id = $1 ORDER BY tr.start_date, tr.created_at, lower(a.name), a.id`,
    [mortgageId],
  );
  return result.rows;
}

/** Each Tranche on `date`, from its balance then and whether it owed anything by then. */
async function summarizeTranches(
  ctx: ServiceContext,
  dated: readonly DatedTranche[],
  rates: RateTable,
  date: string,
): Promise<TrancheSummary[]> {
  const [balances, owed] = await Promise.all([
    nativeBalancesAt(
      ctx.db,
      dated.map(({ account }) => ({ account, date })),
    ),
    owedBy(
      ctx.db,
      dated.map(({ account }) => account.id),
      date,
    ),
  ]);
  return dated.map(({ terms, account }, index): TrancheSummary => {
    const balanceMinor = balances[index]!;
    return {
      ...terms,
      accountName: account.name,
      bankName: account.bankName,
      currency: account.currency,
      openingBalanceMinor: account.openingBalanceMinor,
      openingDate: account.openingDate,
      balanceMinor,
      chfBalanceMinor: balanceInChf(rates, balanceMinor, account.currency, date),
      monthsLeft: terms.maturityDate === null ? null : monthsUntil(date, terms.maturityDate),
      // At zero after it owed: repaid in full or Refinanced. Never owed: it has not borrowed yet.
      isClosed: balanceMinor === 0 && owed.has(account.id),
    };
  });
}

/** Each Pledged 3a on `date`, with its balance then. */
async function summarizePledged(
  ctx: ServiceContext,
  pledged: readonly { pledged: PledgedAccount; account: Account }[],
  rates: RateTable,
  date: string,
): Promise<PledgedSummary[]> {
  const balances = await nativeBalancesAt(
    ctx.db,
    pledged.map(({ account }) => ({ account, date })),
  );
  return pledged.map(({ pledged: row }, index): PledgedSummary => {
    const balanceMinor = balances[index]!;
    return {
      ...row,
      balanceMinor,
      chfBalanceMinor: balanceInChf(rates, balanceMinor, row.currency, date),
    };
  });
}

/** A Mortgage on `date` (default: today in Switzerland), its Tranches by start date, then as added. */
export async function getMortgageSummary(
  ctx: ServiceContext,
  id: string,
  options: { date?: string } = {},
): Promise<MortgageSummary> {
  const date = parseInput(summaryInput, options).date ?? swissToday();
  const mortgage = await findMortgage(ctx.db, id);
  const [terms, pledgedAccounts, accounts, rates] = await Promise.all([
    loadTrancheTerms(ctx.db, id),
    loadPledgedAccounts(ctx.db, id),
    listAccounts(ctx),
    loadRateTable(ctx, { from: date, to: date }),
  ]);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const [tranches, pledged] = await Promise.all([
    summarizeTranches(
      ctx,
      terms.map((row) => ({ terms: row, account: accountById.get(row.accountId)! })),
      rates,
      date,
    ),
    summarizePledged(
      ctx,
      pledgedAccounts.map((row) => ({ pledged: row, account: accountById.get(row.accountId)! })),
      rates,
      date,
    ),
  ]);
  const outstandingBalanceMinor = sumOrNull(tranches.map((tranche) => tranche.chfBalanceMinor));
  const netDebtMinor = sumOrNull([
    outstandingBalanceMinor,
    ...pledged.map((account) => account.chfBalanceMinor),
  ]);
  return { ...mortgage, date, tranches, outstandingBalanceMinor, pledged, netDebtMinor };
}
