import type { ServiceContext } from '../context';
import { onDateInput, type DatedValueChange, type OnDateInput } from '../dated-values';
import { parseInput } from '../errors';
import { findRealEstateValue, type RealEstateValue } from './real-estate';
import { VALUATIONS, type Valuation } from './valuations';

/** A Valuation with its change since the one before it; null on the first. */
export type ValuationChange = DatedValueChange<Valuation>;

/** A Real Estate read on a date: its value then and every Valuation, newest first. */
export interface RealEstateDetail extends RealEstateValue {
  date: string;
  valuations: ValuationChange[];
}

export async function getRealEstate(
  ctx: ServiceContext,
  id: string,
  input: OnDateInput,
): Promise<RealEstateDetail> {
  const { date } = parseInput(onDateInput, input);
  const realEstate = await findRealEstateValue(ctx.db, id, date);
  return { ...realEstate, date, valuations: await VALUATIONS.listChanges(ctx.db, id) };
}
