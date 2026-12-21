import type { ServiceContext } from '../context';
import { datedValues, type DatedValue, type DatedValueInput } from '../dated-values';

/** What a Real Estate is worth on a date, entered by hand, in CHF minor units. */
export type Valuation = DatedValue<'realEstateId'>;

export type ValuationInput = DatedValueInput;

/** The rules and reads every dated value shares, for Valuations. */
export const VALUATIONS = datedValues({
  noun: 'Valuation',
  entityType: 'valuation',
  table: 'valuation',
  uniqueConstraint: 'valuation_real_estate_date_unique',
  owner: {
    name: 'Real Estate',
    table: 'real_estate',
    column: 'real_estate_id',
    field: 'realEstateId',
  },
});

/** Records what the Real Estate is worth on a date: at most one Valuation per date. */
export function recordValuation(
  ctx: ServiceContext,
  realEstateId: string,
  input: ValuationInput,
): Promise<Valuation> {
  return VALUATIONS.record(ctx, realEstateId, input);
}

/** Changes a Valuation's date or amount: still at most one Valuation per date. */
export function updateValuation(
  ctx: ServiceContext,
  id: string,
  input: ValuationInput,
): Promise<Valuation> {
  return VALUATIONS.update(ctx, id, input);
}

export function deleteValuation(ctx: ServiceContext, id: string): Promise<void> {
  return VALUATIONS.remove(ctx, id);
}
