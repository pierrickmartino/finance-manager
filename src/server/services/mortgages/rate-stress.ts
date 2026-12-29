import { periodStart, presetPeriod } from '@/lib/analytics/period';
import { daysBetween } from '@/lib/dates';
import { owedOf } from '@/lib/mortgages/owed';
import type {
  RateStress,
  RateStressBasis,
  RateStressYear,
  WithheldReason,
} from '@/lib/mortgages/rate-stress';
import { byGroupType, cellCount, typeTotal } from '../analytics/by-group-type';
import { loadDataStart } from '../analytics/data-start';
import { flowFigures } from '../analytics/flow-figures';
import { MIN_FLOWS_COVERAGE } from '../analytics/key-figure-change';
import type { ServiceContext } from '../context';
import { loadRateTable } from '../fx';
import { runReportQuery } from '../reporting';
import type { CellRef } from '../reporting/cell-ref';
import type { DateSpan } from '../reporting/periods';
import { type ReportQuery, reportQueryInput } from '../reporting/query';
import { sumOrNull } from './chf';
import { averageOutstanding, effectiveRateOf } from './effective-rate';
import { loadMortgageInterest } from './interest';
import type { MortgageOverview, MortgagesOverview } from './overview';
import { loanAccountDailyBalances } from './period';

/**
 * What the Rate stress test (GLOSSARY) starts from: what every Mortgage owes on the overview's
 * date, and the 12 months up to it, whose Mortgage interest a Simulated rate replaces.
 */

/** How far above its average over the 12 months the debt may stand: a tenth. */
const MAX_DEBT_GROWTH = 1.1;

/** The Profit's Transactions in a report by Category group type: Income and Expense. */
export const PROFIT_CELL: CellRef = { row: { except: ['capital', null] } };

interface TrancheAccount {
  trancheId: string;
  mortgageId: string;
  accountId: string;
  currency: string;
}

async function loadTrancheAccounts(ctx: ServiceContext): Promise<TrancheAccount[]> {
  const result = await ctx.db.query<TrancheAccount>(
    `SELECT tr.id AS "trancheId", tr.mortgage_id AS "mortgageId", a.id AS "accountId", a.currency
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id`,
  );
  return result.rows;
}

/** Whether the Transactions, from `first` on, cover nearly all of the range (ADR-0032). */
function isCovered(range: { from: string; to: string }, first: string | null): boolean {
  if (first === null) return false;
  if (first <= range.from) return true;
  const days = daysBetween(range.from, range.to) + 1;
  return (daysBetween(first, range.to) + 1) / days >= MIN_FLOWS_COVERAGE;
}

interface WithheldFacts {
  isCovered: boolean;
  owedMinor: number;
  /** The average debt over the 12 months; null when a day's has no FX rate. */
  averageOwedMinor: number | null;
  interestMinor: number | null;
  /** Whether the Profit counts every Income and Expense: none left out for want of an FX rate. */
  isProfitComplete: boolean;
  /** The Mortgages owing something with no interest booked, by name. */
  withoutInterest: string[];
}

function withheldReason(facts: WithheldFacts): WithheldReason | null {
  if (!facts.isCovered) return { kind: 'shortData' };
  if (facts.interestMinor === null || facts.averageOwedMinor === null || !facts.isProfitComplete) {
    return { kind: 'noFxRate' };
  }
  if (facts.owedMinor > facts.averageOwedMinor * MAX_DEBT_GROWTH) return { kind: 'debtGrew' };
  if (facts.withoutInterest.length > 0) {
    return { kind: 'noInterest', mortgages: facts.withoutInterest };
  }
  return null;
}

/** The 12 months up to `today` the test compares a rate with. */
export const rateStressDates = (today: string): DateSpan => ({
  from: periodStart(presetPeriod('rolling-12-months'), today),
  to: today,
});

/** The report whose Income and Expense make those 12 months' Profit. */
export const rateStressProfitQuery = (dates: DateSpan): ReportQuery =>
  reportQueryInput.parse(byGroupType({ kind: 'fixed', ...dates }));

/** The 12 months up to `today`: the interest and the Profit booked, and if they can be compared. */
async function readYear(
  ctx: ServiceContext,
  mortgages: readonly MortgageOverview[],
  owedMinor: number,
  today: string,
): Promise<RateStressYear> {
  const range = rateStressDates(today);
  const tranches = await loadTrancheAccounts(ctx);
  const [interest, daily, rates, report, { firstTransaction }] = await Promise.all([
    loadMortgageInterest(
      ctx.db,
      mortgages.map(({ id }) => id),
      range,
    ),
    loanAccountDailyBalances(ctx, tranches, range),
    loadRateTable(ctx, range),
    runReportQuery(ctx, rateStressProfitQuery(range)),
    loadDataStart(ctx),
  ]);
  const { unconverted } = await cellCount(ctx, report, PROFIT_CELL);
  const byTranche = new Map(tranches.map((tranche) => [tranche.trancheId, tranche]));
  const interestMinor = sumOrNull(
    interest.map(
      ({ trancheId, amountMinor, bookingDate }) =>
        rates.toChf(amountMinor, byTranche.get(trancheId)!.currency, bookingDate)?.amountMinor ??
        null,
    ),
  );
  const paid = new Set(interest.map(({ trancheId }) => byTranche.get(trancheId)!.mortgageId));
  const average = averageOutstanding(daily, range, rates);
  return {
    ...range,
    interestMinor,
    profitMinor: flowFigures(typeTotal(report, 'income'), typeTotal(report, 'expense')).profit,
    unclassifiedMinor: typeTotal(report, null),
    effectiveRateBasisPoints: effectiveRateOf(interestMinor, average, range),
    withheld: withheldReason({
      isCovered: isCovered(range, firstTransaction),
      owedMinor,
      averageOwedMinor: average === null ? null : owedOf(average),
      interestMinor,
      isProfitComplete: unconverted === 0,
      withoutInterest: mortgages
        .filter(({ id, outstandingBalanceMinor }) => outstandingBalanceMinor! < 0 && !paid.has(id))
        .map(({ name }) => name),
    }),
  };
}

/** Today's debt by what its rate does: SARON, in no Tranche, and the next fixed one to mature. */
function exposureOf(
  mortgages: readonly MortgageOverview[],
  today: string,
): Pick<RateStressBasis, 'saronMinor' | 'notInTrancheMinor' | 'nextFixed'> {
  // Every balance has a rate to CHF here, or the Outstanding balance would have none.
  const owed = (minor: number | null) => owedOf(minor ?? 0);
  const open = mortgages.flatMap(({ tranches }) => tranches);
  const [next] = open
    .flatMap(({ rateType, maturityDate, chfBalanceMinor }) =>
      rateType === 'fixed' && maturityDate !== null && maturityDate > today
        ? [{ owedMinor: owed(chfBalanceMinor), maturityDate }]
        : [],
    )
    .sort((a, b) => (a.maturityDate < b.maturityDate ? -1 : 1));
  return {
    saronMinor: open
      .filter(({ rateType }) => rateType === 'saron')
      .reduce((total, { chfBalanceMinor }) => total + owed(chfBalanceMinor), 0),
    notInTrancheMinor: mortgages.reduce(
      (total, { notInTrancheMinor }) => total + owed(notInTrancheMinor),
      0,
    ),
    nextFixed: next ?? null,
  };
}

/** The Rate stress test's basis on the overview's date, over every Mortgage it lists. */
export async function readRateStress(
  ctx: ServiceContext,
  { date, realEstate, unsecured, totals }: MortgagesOverview,
): Promise<RateStress> {
  if (totals.outstandingBalanceMinor === null) return { kind: 'noFxRate' };
  const owedMinor = owedOf(totals.outstandingBalanceMinor);
  if (owedMinor <= 0) return { kind: 'noDebt' };
  const mortgages = [...realEstate.flatMap((item) => item.mortgages), ...unsecured];
  return {
    kind: 'ready',
    owedMinor,
    ...exposureOf(mortgages, date),
    year: await readYear(ctx, mortgages, owedMinor, date),
  };
}
