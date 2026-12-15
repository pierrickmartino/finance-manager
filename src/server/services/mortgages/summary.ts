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
import { REPLACED_ON, trancheBalancesOn, type TrancheBasis } from './tranche-balances';
import { TRANCHE_COLUMNS, TRANCHE_NAME, type TrancheTerms } from './tranches';

/** A Tranche on a date: its terms, its loan Account and its balance then. */
export interface TrancheSummary extends TrancheTerms {
  /** The Account's name, with the start date when the Account holds several Tranches. */
  name: string;
  accountName: string;
  bankName: string;
  currency: string;
  /** The balance at the end of the date, in the Tranche's own Currency (negative: owed). */
  balanceMinor: number;
  /** That balance in CHF at the date's rate; null when no rate is known by then. */
  chfBalanceMinor: number | null;
  /** Whole months from the date to the Maturity date, 0 once under a month; null without one. */
  monthsLeft: number | null;
  /**
   * Repaid to zero by the date, after a full repayment or a Refinancing: shown as closed, still
   * listed in the Mortgage's history. A Tranche that has not started yet is not closed.
   */
  isClosed: boolean;
}

/**
 * What a loan Account owes beyond its Tranches on a date (ADR-0043): its balance less theirs,
 * a repayment that names no Tranche, say. Shown so the Outstanding balance still matches the bank.
 */
export interface NotInTranche {
  accountId: string;
  accountName: string;
  bankName: string;
  currency: string;
  /** In the Account's own Currency: negative when the Account owes more than its Tranches. */
  balanceMinor: number;
  /** That difference in CHF at the date's rate; null when no rate is known by then. */
  chfBalanceMinor: number | null;
}

/** A Pledged 3a on a date: its Account and its balance then. */
export interface PledgedSummary extends PledgedAccount {
  /** The balance at the end of the date, in the 3a's own Currency. */
  balanceMinor: number;
  /** That balance in CHF at the date's rate; null when no rate is known by then. */
  chfBalanceMinor: number | null;
}

/** The Real Estate a Mortgage is secured on, as its page names and links it. */
export interface SecuringRealEstate {
  id: string;
  name: string;
}

/** A Mortgage on a date: its Tranches, its Pledged 3a Accounts, its Outstanding balance and Net debt. */
export interface MortgageSummary {
  id: string;
  name: string;
  /** The Real Estate it is secured on; null for a Mortgage created before it named one. */
  realEstate: SecuringRealEstate | null;
  date: string;
  tranches: TrancheSummary[];
  /** Each of its loan Accounts whose balance its Tranches' balances do not add up to. */
  notInTranche: NotInTranche[];
  /**
   * What the Mortgage owes at the end of the date, as the bank says: the sum of its loan
   * Accounts' balances in CHF (negative); null when a balance has no rate to CHF.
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

/** The Real Estate the Mortgage is secured on, if it names one. */
async function loadSecuringRealEstate(
  db: Queryable,
  mortgageId: string,
): Promise<SecuringRealEstate | null> {
  const result = await db.query<SecuringRealEstate>(
    `SELECT r.id, r.name FROM mortgage m JOIN real_estate r ON r.id = m.real_estate_id
      WHERE m.id = $1`,
    [mortgageId],
  );
  return result.rows[0] ?? null;
}

/** Whole months from `from` until `to`, never below 0. */
function monthsUntil(from: string, to: string): number {
  const dayShort = dateParts(to).day < dateParts(from).day ? 1 : 0;
  return Math.max(0, monthIndex(to) - monthIndex(from) - dayShort);
}

const summaryInput = z.object({
  date: z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' }).optional(),
});

/** A Tranche's terms, its name and its basis for a balance. */
type TrancheRow = TrancheTerms & TrancheBasis & { name: string };

/** The Mortgage's Tranches, by start date, then as added. */
async function loadTrancheRows(db: Queryable, mortgageId: string): Promise<TrancheRow[]> {
  const result = await db.query<TrancheRow>(
    `SELECT ${TRANCHE_COLUMNS}, ${REPLACED_ON} AS "replacedOn", ${TRANCHE_NAME} AS name
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id
      WHERE tr.mortgage_id = $1 ORDER BY tr.start_date, tr.created_at, lower(a.name), a.id`,
    [mortgageId],
  );
  return result.rows;
}

/** Whether a Tranche at `balanceMinor` on `date` is closed: at zero once it owed. */
function isClosedOn(row: TrancheRow, balanceMinor: number, date: string): boolean {
  if (balanceMinor !== 0 || date < row.startDate) return false;
  return row.amountBorrowedMinor > 0 || (row.replacedOn !== null && date >= row.replacedOn);
}

/** Each Tranche on `date`, from its balance then. */
async function summarizeTranches(
  ctx: ServiceContext,
  rows: readonly TrancheRow[],
  accountById: ReadonlyMap<string, Account>,
  rates: RateTable,
  date: string,
): Promise<TrancheSummary[]> {
  const balances = await trancheBalancesOn(ctx.db, rows, date);
  return rows.map((row, index): TrancheSummary => {
    const { replacedOn: _replacedOn, ...terms } = row;
    const account = accountById.get(row.accountId)!;
    const balanceMinor = balances[index]!;
    return {
      ...terms,
      accountName: account.name,
      bankName: account.bankName,
      currency: account.currency,
      balanceMinor,
      chfBalanceMinor: balanceInChf(rates, balanceMinor, account.currency, date),
      monthsLeft: row.maturityDate === null ? null : monthsUntil(date, row.maturityDate),
      isClosed: isClosedOn(row, balanceMinor, date),
    };
  });
}

/** The loan Accounts holding the Tranches, each once, in the Tranches' order. */
function loanAccountsOf(
  tranches: readonly TrancheSummary[],
  accountById: ReadonlyMap<string, Account>,
): Account[] {
  return [...new Set(tranches.map((tranche) => tranche.accountId))].map((id) =>
    accountById.get(id)!,
  );
}

/** Each loan Account's balance on `date`, and what of it no Tranche accounts for. */
async function summarizeLoanAccounts(
  ctx: ServiceContext,
  accounts: readonly Account[],
  tranches: readonly TrancheSummary[],
  rates: RateTable,
  date: string,
): Promise<{ chfBalances: (number | null)[]; notInTranche: NotInTranche[] }> {
  const balances = await nativeBalancesAt(
    ctx.db,
    accounts.map((account) => ({ account, date })),
  );
  const chfBalances = accounts.map((account, index) =>
    balanceInChf(rates, balances[index]!, account.currency, date),
  );
  const notInTranche = accounts.flatMap((account, index): NotInTranche[] => {
    const inTranches = tranches
      .filter((tranche) => tranche.accountId === account.id)
      .reduce((sum, tranche) => sum + tranche.balanceMinor, 0);
    const balanceMinor = balances[index]! - inTranches;
    if (balanceMinor === 0) return [];
    return [
      {
        accountId: account.id,
        accountName: account.name,
        bankName: account.bankName,
        currency: account.currency,
        balanceMinor,
        chfBalanceMinor: balanceInChf(rates, balanceMinor, account.currency, date),
      },
    ];
  });
  return { chfBalances, notInTranche };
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
  const [realEstate, rows, pledgedAccounts, accounts, rates] = await Promise.all([
    loadSecuringRealEstate(ctx.db, id),
    loadTrancheRows(ctx.db, id),
    loadPledgedAccounts(ctx.db, id),
    listAccounts(ctx),
    loadRateTable(ctx, { from: date, to: date }),
  ]);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const [tranches, pledged] = await Promise.all([
    summarizeTranches(ctx, rows, accountById, rates, date),
    summarizePledged(
      ctx,
      pledgedAccounts.map((row) => ({ pledged: row, account: accountById.get(row.accountId)! })),
      rates,
      date,
    ),
  ]);
  const { chfBalances, notInTranche } = await summarizeLoanAccounts(
    ctx,
    loanAccountsOf(tranches, accountById),
    tranches,
    rates,
    date,
  );
  const outstandingBalanceMinor = sumOrNull(chfBalances);
  const netDebtMinor = sumOrNull([
    outstandingBalanceMinor,
    ...pledged.map((account) => account.chfBalanceMinor),
  ]);
  return {
    ...mortgage,
    realEstate,
    date,
    tranches,
    notInTranche,
    outstandingBalanceMinor,
    pledged,
    netDebtMinor,
  };
}
