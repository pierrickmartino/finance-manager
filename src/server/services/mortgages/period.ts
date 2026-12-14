import { z } from 'zod';
import { PERIOD_PRESETS, presetPeriod, readStart, type PeriodPreset } from '@/lib/analytics/period';
import { swissToday } from '@/lib/dates';
import type { Queryable } from '@/server/db/client';
import { loadDataStart } from '../analytics/data-start';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { loadRateTable, type RateTable } from '../fx';
import { sumOrNull } from './chf';
import {
  loadDailyBalances,
  mortgageEffectiveRate,
  trancheEffectiveRate,
  type DailyBalances,
} from './effective-rate';
import { loadIndirectAmortisation } from './indirect';
import type { RateType } from './input';
import { loadMortgageInterest } from './interest';
import { findMortgage } from './mortgage';
import { loadPledgedAccounts, type PledgedAccount } from './pledges';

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
  accountId: string;
  accountName: string;
  bankName: string;
  currency: string;
  /** The Principal repayments to the Tranche booked in the Period. */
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

interface TrancheRow {
  accountId: string;
  accountName: string;
  bankName: string;
  currency: string;
  rateType: RateType;
  rateBasisPoints: number;
}

interface MovementRow {
  id: string;
  accountId: string;
  bookingDate: string;
  amountMinor: number;
}

/** The Mortgage's Tranches, as its summary orders them: by start date, then as added. */
async function loadTranches(db: Queryable, mortgageId: string): Promise<TrancheRow[]> {
  const result = await db.query<TrancheRow>(
    `SELECT a.id AS "accountId", a.name AS "accountName", b.name AS "bankName", a.currency,
            tr.rate_type AS "rateType", tr.rate_basis_points AS "rateBasisPoints"
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id
       JOIN bank b ON b.id = a.bank_id
      WHERE tr.mortgage_id = $1
      ORDER BY tr.start_date, tr.created_at, lower(a.name), a.id`,
    [mortgageId],
  );
  return result.rows;
}

/**
 * The Principal repayments to the Mortgage's Tranches booked from `from` to `to`, newest first:
 * each Transfer side on a Tranche that pays into it (ADR-0042), whether its other side is a whole
 * Transaction or a Split line. Money taken out of a Tranche is no repayment, nor is a Transfer
 * from another Tranche of the Mortgage: a Refinancing moves the debt, it does not reduce it.
 */
async function loadPrincipalRepayments(
  db: Queryable,
  mortgageId: string,
  range: { from: string; to: string },
): Promise<MovementRow[]> {
  const result = await db.query<MovementRow>(
    `SELECT t.id, t.account_id AS "accountId", to_char(t.booking_date, 'YYYY-MM-DD') AS "bookingDate",
            t.amount_minor AS "amountMinor"
       FROM "transaction" t
       JOIN tranche tr ON tr.account_id = t.account_id
      WHERE tr.mortgage_id = $1
        AND t.transfer_id IS NOT NULL
        AND t.amount_minor > 0
        AND t.booking_date BETWEEN $2 AND $3
        AND NOT EXISTS (
              SELECT 1 FROM "transaction" o
                JOIN tranche otr ON otr.account_id = o.account_id
               WHERE o.transfer_id = t.transfer_id AND o.id <> t.id AND otr.mortgage_id = $1
              UNION ALL
              SELECT 1 FROM split_line sl
                JOIN "transaction" o ON o.id = sl.transaction_id
                JOIN tranche otr ON otr.account_id = o.account_id
               WHERE sl.transfer_id = t.transfer_id AND otr.mortgage_id = $1)
      ORDER BY t.booking_date DESC, t.created_at DESC, t.id DESC`,
    [mortgageId, range.from, range.to],
  );
  return result.rows;
}

/** One Tranche's figure from the movements of all Tranches. */
function trancheFigure(
  tranche: Pick<TrancheRow, 'accountId' | 'currency'>,
  movements: readonly MovementRow[],
  rates: RateTable,
): TrancheFigure {
  const own = movements.filter((movement) => movement.accountId === tranche.accountId);
  return {
    amountMinor: own.reduce((sum, movement) => sum + movement.amountMinor, 0),
    chfAmountMinor: sumOrNull(
      own.map(
        (movement) =>
          rates.toChf(movement.amountMinor, tranche.currency, movement.bookingDate)?.amountMinor ??
          null,
      ),
    ),
    transactionIds: own.map((movement) => movement.id),
  };
}

/** The Tranches' figures summed, in CHF; a Transaction for several Tranches listed once. */
function totalOf(figures: readonly TrancheFigure[], movements: readonly MovementRow[]) {
  return {
    chfAmountMinor: sumOrNull(figures.map((figure) => figure.chfAmountMinor)),
    transactionIds: [...new Set(movements.map((movement) => movement.id))],
  };
}

/** What the Period reads, for all of the Mortgage's Tranches and Pledged 3a at once. */
interface PeriodReads {
  tranches: TrancheRow[];
  repayments: MovementRow[];
  interest: MovementRow[];
  pledgedAccounts: PledgedAccount[];
  indirect: MovementRow[];
  rates: RateTable;
  daily: DailyBalances[];
}

async function readPeriod(
  ctx: ServiceContext,
  id: string,
  range: { from: string; to: string },
): Promise<PeriodReads> {
  const [tranches, repayments, interest, pledgedAccounts, indirect, rates] = await Promise.all([
    loadTranches(ctx.db, id),
    loadPrincipalRepayments(ctx.db, id, range),
    loadMortgageInterest(ctx.db, id, range),
    loadPledgedAccounts(ctx.db, id),
    loadIndirectAmortisation(ctx.db, id, range),
    loadRateTable(ctx, range),
  ]);
  const daily = await loadDailyBalances(ctx, tranches, range);
  return { tranches, repayments, interest, pledgedAccounts, indirect, rates, daily };
}

/** Each Tranche over the Period: its figures and its Effective rate. */
function tranchePeriods(reads: PeriodReads): TranchePeriod[] {
  const { tranches, repayments, interest, rates, daily } = reads;
  return tranches.map((tranche, index): TranchePeriod => {
    // Paid in the Tranche's Currency: naming a Tranche from another one is refused.
    const mortgageInterest = trancheFigure(tranche, interest, rates);
    return {
      ...tranche,
      principalRepayments: trancheFigure(tranche, repayments, rates),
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
    indirectAmortisation: trancheFigure(account, reads.indirect, reads.rates),
  }));
  return {
    ...mortgage,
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
      reads.daily,
      range,
      reads.rates,
    ),
  };
}
