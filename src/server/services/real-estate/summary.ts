import type { Queryable } from '@/server/db/client';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { sumOrNull } from '../mortgages/chf';
import { getMortgageSummary } from '../mortgages/summary';
import { findRealEstate, onDateInput, type OnDateInput, type RealEstateValue } from './real-estate';
import { VALUATION_COLUMNS, type Valuation } from './valuations';

/** A Valuation with its change since the one before it; null on the first. */
export interface ValuationChange extends Valuation {
  changeMinor: number | null;
}

/** A Mortgage secured on a Real Estate, with its Outstanding balance on the date. */
export interface SecuredMortgage {
  id: string;
  name: string;
  /** What it owes at the end of the date in CHF (negative); null when a balance has no rate. */
  outstandingBalanceMinor: number | null;
}

/**
 * A Real Estate read on a date: its value then, the Mortgages secured on it with their
 * Outstanding balances, its Equity and Loan-to-value, and every Valuation, newest first.
 */
export interface RealEstateSummary extends RealEstateValue {
  date: string;
  /** The Mortgages naming it, by name. */
  mortgages: SecuredMortgage[];
  /** Its value less its Mortgages' Outstanding balances; null when one of them is unknown. */
  equityMinor: number | null;
  /**
   * Its Mortgages' Outstanding balance as a share of its value (0.75: 75%); null with no value
   * on the date, or when an Outstanding balance is unknown.
   */
  loanToValue: number | null;
  valuations: ValuationChange[];
}

/** Each Valuation with its change since the one before, oldest first in, newest first out. */
function withChanges(oldestFirst: readonly Valuation[]): ValuationChange[] {
  return oldestFirst
    .map((valuation, index) => {
      const previous = oldestFirst[index - 1];
      const changeMinor = previous ? valuation.amountMinor - previous.amountMinor : null;
      return { ...valuation, changeMinor };
    })
    .reverse();
}

/** The latest Valuation on or before `date`, if any. */
function latestOnOrBefore(oldestFirst: readonly Valuation[], date: string): Valuation | undefined {
  return oldestFirst.findLast((valuation) => valuation.date <= date);
}

/** The Mortgages naming the Real Estate, by name, each with its Outstanding balance on `date`. */
async function loadSecuredMortgages(
  ctx: ServiceContext,
  db: Queryable,
  realEstateId: string,
  date: string,
): Promise<SecuredMortgage[]> {
  const result = await db.query<{ id: string }>(
    'SELECT id FROM mortgage WHERE real_estate_id = $1 ORDER BY lower(name), name, id',
    [realEstateId],
  );
  return Promise.all(
    result.rows.map(async ({ id }) => {
      const { name, outstandingBalanceMinor } = await getMortgageSummary(ctx, id, { date });
      return { id, name, outstandingBalanceMinor };
    }),
  );
}

/** Equity and Loan-to-value from the value and the Mortgages' Outstanding balances (negative). */
function equityAndLoanToValue(
  valueMinor: number,
  mortgages: readonly SecuredMortgage[],
): Pick<RealEstateSummary, 'equityMinor' | 'loanToValue'> {
  const owedMinor = sumOrNull(mortgages.map((mortgage) => mortgage.outstandingBalanceMinor));
  if (owedMinor === null) return { equityMinor: null, loanToValue: null };
  return {
    equityMinor: valueMinor + owedMinor,
    // 0 - owed, not -owed: no Mortgage reads as 0, never -0.
    loanToValue: valueMinor === 0 ? null : (0 - owedMinor) / valueMinor,
  };
}

export async function getRealEstate(
  ctx: ServiceContext,
  id: string,
  input: OnDateInput,
): Promise<RealEstateSummary> {
  const { date } = parseInput(onDateInput, input);
  const realEstate = await findRealEstate(ctx.db, id);
  const result = await ctx.db.query<Valuation>(
    `SELECT ${VALUATION_COLUMNS} FROM valuation WHERE real_estate_id = $1 ORDER BY date`,
    [id],
  );
  const mortgages = await loadSecuredMortgages(ctx, ctx.db, id, date);
  const latest = latestOnOrBefore(result.rows, date);
  const valueMinor = latest?.amountMinor ?? 0;
  return {
    ...realEstate,
    valueMinor,
    isSold: latest?.amountMinor === 0,
    date,
    mortgages,
    ...equityAndLoanToValue(valueMinor, mortgages),
    valuations: withChanges(result.rows),
  };
}
