import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { findRealEstate, onDateInput, type OnDateInput, type RealEstateValue } from './real-estate';
import { VALUATION_COLUMNS, type Valuation } from './valuations';

/** A Valuation with its change since the one before it; null on the first. */
export interface ValuationChange extends Valuation {
  changeMinor: number | null;
}

/** A Real Estate read on a date: its value then, and every Valuation, newest first. */
export interface RealEstateSummary extends RealEstateValue {
  date: string;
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
  const latest = latestOnOrBefore(result.rows, date);
  return {
    ...realEstate,
    valueMinor: latest?.amountMinor ?? 0,
    isSold: latest?.amountMinor === 0,
    date,
    valuations: withChanges(result.rows),
  };
}
