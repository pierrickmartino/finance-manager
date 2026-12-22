import { datedValues, type DatedValue, type DatedValueInput } from '../dated-values';
import type { ServiceContext } from '../context';

/** What a Pension asset is worth on a date, from its certificate: CHF minor units, before tax. */
export type PensionAssetValue = DatedValue<'pensionAssetId'>;

export type PensionAssetValueInput = DatedValueInput;

/** The rules and reads every dated value shares, for Pension assets. */
export const PENSION_ASSET_VALUES = datedValues({
  noun: 'value',
  entityType: 'pension_asset_value',
  table: 'pension_asset_value',
  uniqueConstraint: 'pension_asset_value_date_unique',
  asset: {
    name: 'Pension asset',
    table: 'pension_asset',
    column: 'pension_asset_id',
    field: 'pensionAssetId',
  },
});

/** Records what the Pension asset is worth on a date: at most one value per date. */
export function recordPensionAssetValue(
  ctx: ServiceContext,
  pensionAssetId: string,
  input: PensionAssetValueInput,
): Promise<PensionAssetValue> {
  return PENSION_ASSET_VALUES.record(ctx, pensionAssetId, input);
}

/** Changes a value's date or amount: still at most one value per date. */
export function updatePensionAssetValue(
  ctx: ServiceContext,
  id: string,
  input: PensionAssetValueInput,
): Promise<PensionAssetValue> {
  return PENSION_ASSET_VALUES.update(ctx, id, input);
}

export function deletePensionAssetValue(ctx: ServiceContext, id: string): Promise<void> {
  return PENSION_ASSET_VALUES.remove(ctx, id);
}
