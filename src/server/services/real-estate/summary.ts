import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import {
  findRealEstateValue,
  onDateInput,
  type OnDateInput,
  type RealEstateValue,
} from './real-estate';
import { VALUATION_COLUMNS, type Valuation } from './valuations';

/** A Valuation with its change since the one before it; null on the first. */
export interface ValuationChange extends Valuation {
  changeMinor: number | null;
}

/** A Real Estate read on a date: its value then and every Valuation, newest first. */
export interface RealEstateDetail extends RealEstateValue {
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

export async function getRealEstate(
  ctx: ServiceContext,
  id: string,
  input: OnDateInput,
): Promise<RealEstateDetail> {
  const { date } = parseInput(onDateInput, input);
  const realEstate = await findRealEstateValue(ctx.db, id, date);
  const result = await ctx.db.query<Valuation>(
    `SELECT ${VALUATION_COLUMNS} FROM valuation WHERE real_estate_id = $1 ORDER BY date`,
    [id],
  );
  return { ...realEstate, date, valuations: withChanges(result.rows) };
}
