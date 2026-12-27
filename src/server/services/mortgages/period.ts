import { z } from 'zod';
import { PERIOD_PRESETS, presetPeriod, readStart, type PeriodPreset } from '@/lib/analytics/period';
import { swissToday } from '@/lib/dates';
import type { Queryable } from '@/server/db/client';
import { listAccounts } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import { loadDataStart } from '../analytics/data-start';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { loadRateTable, type RateTable } from '../fx';
import { sumOrNull } from './chf';
import {
  dailyBalances,
  mortgageEffectiveRate,
  periodDays,
  trancheEffectiveRate,
  type DailyBalances,
} from './effective-rate';
import { loadIndirectAmortisation, type IndirectAmortisationRow } from './indirect';
import type { RateType } from './input';
import { loadMortgageInterest, type InterestRow } from './interest';
import { findMortgage } from './mortgage';
import { loadPledgedAccounts, type PledgedAccount } from './pledges';
import {
  loadRepayments,
  REPLACED_ON,
  type RepaymentRow,
  type TrancheBasis,
} from './tranche-balances';
import { TRANCHE_NAME } from './tranches';

/**
 * A Mortgage over a Period (GLOSSARY: Mortgage page): what happened to its Tranches between two
 * dates. Each figure keeps the Transactions it sums, so the page can link it to its Drill-down.
 */

/** The figures read over a Period, each one a Drill-down of its own. */
export const MORTGAGE_FIGURES = [
  'principalRepayments',
  'indirectAmortisation',
  'mortgageInterest',
] as const;
export type MortgageFigure = (typeof MORTGAGE_FIGURES)[number];

/** A Tranche's figure: its sum in the Tranche's own Currency and in CHF, and what it sums. */
export interface TrancheFigure {
  amountMinor: number;
  /** The sum of each Transaction in CHF at its booking date; null when one has no rate yet. */
  chfAmountMinor: number | null;
  /** The Transactions summed, newest first. */
  transactionIds: string[];
}

/** A Mortgage's figure: its Tranches' figures summed in CHF, and what they sum. */
export interface MortgageFigureTotal {
  /** Null when a Tranche's figure has no rate to CHF. */
  chfAmountMinor: number | null;
  /** The Transactions summed, newest first. */
  transactionIds: string[];
}

/** A Tranche over the Period. */
export interface TranchePeriod {
  id: string;
  /** The Account's name, with the start date when the Account holds several Tranches. */
  name: string;
  /** The loan Account holding it. */
  accountId: string;
  accountName: string;
  bankName: string;
  currency: string;
  /** The Principal repayments naming the Tranche booked in the Period, Refinancing apart. */
  principalRepayments: TrancheFigure;
  /** The Mortgage interest paid for the Tranche in the Period, a cost (positive). */
  mortgageInterest: TrancheFigure;
  rateType: RateType;
  /** The contract rate: the fixed rate, or for SARON the bank's margin, in basis points. */
  rateBasisPoints: number;
  /**
   * The Effective rate over the Period, in basis points a year (GLOSSARY: Effective rate); null
   * when the Tranche owes nothing on average over the Period.
   */
  effectiveRateBasisPoints: number | null;
}

/** A Pledged 3a over the Period. */
export interface PledgedPeriod extends PledgedAccount {
  /** The money moved into the 3a in the Period (GLOSSARY: Indirect amortisation). */
  indirectAmortisation: TrancheFigure;
}

/** A Mortgage over a Period: from the preset's start (cut to the data) to `to`, both included. */
export interface MortgagePeriod {
  id: string;
  name: string;
  preset: PeriodPreset;
  from: string;
  to: string;
  tranches: TranchePeriod[];
  /** Every Tranche's Principal repayments in the Period. */
  principalRepayments: MortgageFigureTotal;
  /** Every Tranche's Mortgage interest in the Period. */
  mortgageInterest: MortgageFigureTotal;
  /** The Pledged 3a Accounts over the Period, by Bank and name. */
  pledged: PledgedPeriod[];
  /**
   * Every Pledged 3a's Indirect amortisation in the Period: with the Principal repayments, the
   * Debt reduction, shown apart.
   */
  indirectAmortisation: MortgageFigureTotal;
  /**
   * The Mortgage's Effective rate over the Period, in basis points a year: all its interest in CHF
   * over its average daily Outstanding balance; null when that average is zero or has no rate.
   */
  effectiveRateBasisPoints: number | null;
}

const periodInput = z.object({
  preset: z.enum(PERIOD_PRESETS as [PeriodPreset, ...PeriodPreset[]], {
    error: 'Choose a Period',
  }),
  today: z.iso.date({ error: 'Today must be a date (YYYY-MM-DD)' }).optional(),
});

export type MortgagePeriodInput = z.input<typeof periodInput>;

type TrancheRow = Omit<
  TranchePeriod,
  'principalRepayments' | 'mortgageInterest' | 'effectiveRateBasisPoints'
> &
  TrancheBasis;

/** A Transaction's amount for one Tranche or Pledged 3a. */
interface DatedAmount {
  id: string;
  bookingDate: string;
  amountMinor: number;
}

/** The Mortgage's Tranches, as its summary orders them: by start date, then as added. */
async function loadTranches(db: Queryable, mortgageId: string): Promise<TrancheRow[]> {
  const result = await db.query<TrancheRow>(
    `SELECT tr.id, ${TRANCHE_NAME} AS name, a.id AS "accountId", a.name AS "accountName",
            b.name AS "bankName", a.currency, tr.rate_type AS "rateType",
            tr.rate_basis_points AS "rateBasisPoints", tr.start_date AS "startDate",
            tr.amount_borrowed_minor AS "amountBorrowedMinor", ${REPLACED_ON} AS "replacedOn"
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id
       JOIN bank b ON b.id = a.bank_id
      WHERE tr.mortgage_id = $1
      ORDER BY tr.start_date, tr.created_at, lower(a.name), a.id`,
    [mortgageId],
  );
  return result.rows;
}

/** A figure from the Transactions it sums, in `currency`: their sum, in CHF too, and their ids. */
function figureOf(own: readonly DatedAmount[], currency: string, rates: RateTable): TrancheFigure {
  return {
    amountMinor: own.reduce((sum, movement) => sum + movement.amountMinor, 0),
    chfAmountMinor: sumOrNull(
      own.map(
        (movement) =>
          rates.toChf(movement.amountMinor, currency, movement.bookingDate)?.amountMinor ?? null,
      ),
    ),
    transactionIds: [...new Set(own.map((movement) => movement.id))],
  };
}

/** The Tranches' figures summed, in CHF; a Transaction for several Tranches listed once. */
function totalOf(figures: readonly TrancheFigure[], movements: readonly { id: string }[]) {
  return {
    chfAmountMinor: sumOrNull(figures.map((figure) => figure.chfAmountMinor)),
    transactionIds: [...new Set(movements.map((movement) => movement.id))],
  };
}

/** What the Period reads, for all of the Mortgage's Tranches and Pledged 3a at once. */
interface PeriodReads {
  tranches: TrancheRow[];
  /** The Principal repayments in the Period: Refinancing at another Account left out. */
  repayments: RepaymentRow[];
  interest: InterestRow[];
  pledgedAccounts: PledgedAccount[];
  indirect: IndirectAmortisationRow[];
  rates: RateTable;
  /** Each Tranche's balance on every day of the Period, in the Tranches' order. */
  daily: DailyBalances[];
  /** Each loan Account's balance on every day of the Period: the Outstanding balance's parts. */
  accountDaily: { currency: string; balances: number[] }[];
}

/**
 * Each loan Account holding a Tranche, with its balance at the end of every day of the Period,
 * as the Account's balance is computed everywhere else (GLOSSARY: Outstanding balance).
 */
export async function loanAccountDailyBalances(
  ctx: ServiceContext,
  tranches: readonly { accountId: string }[],
  range: { from: string; to: string },
): Promise<PeriodReads['accountDaily']> {
  if (tranches.length === 0) return [];
  const ids = new Set(tranches.map((tranche) => tranche.accountId));
  const accounts = (await listAccounts(ctx)).filter((account) => ids.has(account.id));
  const days = periodDays(range);
  const dated = accounts.flatMap((account) => days.map((date) => ({ account, date })));
  const balances = await nativeBalancesAt(ctx.db, dated);
  return accounts.map((account, index) => ({
    currency: account.currency,
    balances: balances.slice(index * days.length, (index + 1) * days.length),
  }));
}

async function readPeriod(
  ctx: ServiceContext,
  id: string,
  range: { from: string; to: string },
): Promise<PeriodReads> {
  const tranches = await loadTranches(ctx.db, id);
  const [paidIn, interest, pledgedAccounts, indirect, rates, accountDaily] = await Promise.all([
    loadRepayments(
      ctx.db,
      tranches.map((tranche) => tranche.id),
      { from: null, to: range.to },
    ),
    loadMortgageInterest(ctx.db, [id], range),
    loadPledgedAccounts(ctx.db, id),
    loadIndirectAmortisation(ctx.db, id, range),
    loadRateTable(ctx, range),
    loanAccountDailyBalances(ctx, tranches, range),
  ]);
  const daily = dailyBalances(tranches, paidIn, range);
  // A Refinancing at another Account closes the old Tranche without reducing the debt.
  const repayments = paidIn.filter((row) => !row.isRefinancing && row.bookingDate >= range.from);
  return { tranches, repayments, interest, pledgedAccounts, indirect, rates, daily, accountDaily };
}

/** Each Tranche over the Period: its figures and its Effective rate. */
function tranchePeriods(reads: PeriodReads): TranchePeriod[] {
  const { tranches, repayments, interest, rates, daily } = reads;
  return tranches.map((tranche, index): TranchePeriod => {
    const {
      startDate: _start,
      amountBorrowedMinor: _borrowed,
      replacedOn: _replaced,
      ...row
    } = tranche;
    const own = <T extends { trancheId: string }>(rows: readonly T[]) =>
      rows.filter((movement) => movement.trancheId === tranche.id);
    // Paid in the Tranche's Currency: naming a Tranche from another one is refused.
    const mortgageInterest = figureOf(own(interest), tranche.currency, rates);
    return {
      ...row,
      principalRepayments: figureOf(own(repayments), tranche.currency, rates),
      mortgageInterest,
      effectiveRateBasisPoints: trancheEffectiveRate(mortgageInterest.amountMinor, daily[index]!),
    };
  });
}

/**
 * The Mortgage over the Period `preset` names on `today` (default: today in Switzerland): from
 * the preset's start, cut to the first Transaction as Analytics does, to `today`.
 */
export async function readMortgageOverPeriod(
  ctx: ServiceContext,
  id: string,
  input: MortgagePeriodInput,
): Promise<MortgagePeriod> {
  const { preset, today = swissToday() } = parseInput(periodInput, input);
  const mortgage = await findMortgage(ctx.db, id);
  const { firstTransaction } = await loadDataStart(ctx);
  const range = { from: readStart(presetPeriod(preset), today, firstTransaction), to: today };
  const reads = await readPeriod(ctx, id, range);
  const tranches = tranchePeriods(reads);
  const mortgageInterest = totalOf(
    tranches.map((tranche) => tranche.mortgageInterest),
    reads.interest,
  );
  const pledged = reads.pledgedAccounts.map((account): PledgedPeriod => ({
    ...account,
    indirectAmortisation: figureOf(
      reads.indirect.filter((movement) => movement.accountId === account.accountId),
      account.currency,
      reads.rates,
    ),
  }));
  return {
    id: mortgage.id,
    name: mortgage.name,
    preset,
    ...range,
    tranches,
    principalRepayments: totalOf(
      tranches.map((tranche) => tranche.principalRepayments),
      reads.repayments,
    ),
    mortgageInterest,
    pledged,
    indirectAmortisation: totalOf(
      pledged.map((account) => account.indirectAmortisation),
      reads.indirect,
    ),
    effectiveRateBasisPoints: mortgageEffectiveRate(
      mortgageInterest.chfAmountMinor,
      reads.accountDaily,
      range,
      reads.rates,
    ),
  };
}
