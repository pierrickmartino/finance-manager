import {
  datedValues,
  type AssetValues,
  type DatedValue,
  type DatedValueInput,
} from '../dated-values';
import type { Queryable } from '@/server/db/client';
import type { ServiceContext } from '../context';

/** A Life policy's surrender value on a date, never its insured sum: CHF minor units, before tax. */
export type LifePolicyValue = DatedValue<'lifePolicyId'>;

export type LifePolicyValueInput = DatedValueInput;

/** The rules and reads every dated value shares, for Life policies. */
export const LIFE_POLICY_VALUES = datedValues({
  noun: 'surrender value',
  entityType: 'life_policy_value',
  table: 'life_policy_value',
  uniqueConstraint: 'life_policy_value_date_unique',
  asset: {
    name: 'Life policy',
    table: 'life_policy',
    column: 'life_policy_id',
    field: 'lifePolicyId',
  },
});

/** Records the Life policy's surrender value on a date: at most one per date. */
export function recordLifePolicyValue(
  ctx: ServiceContext,
  lifePolicyId: string,
  input: LifePolicyValueInput,
): Promise<LifePolicyValue> {
  return LIFE_POLICY_VALUES.record(ctx, lifePolicyId, input);
}

/** Changes a value's date or amount: still at most one per date. */
export function updateLifePolicyValue(
  ctx: ServiceContext,
  id: string,
  input: LifePolicyValueInput,
): Promise<LifePolicyValue> {
  return LIFE_POLICY_VALUES.update(ctx, id, input);
}

export function deleteLifePolicyValue(ctx: ServiceContext, id: string): Promise<void> {
  return LIFE_POLICY_VALUES.remove(ctx, id);
}

/**
 * The surrender value of every Life policy together on each of `dates`, in the order asked: what
 * Life policies add to Net worth on each date (ADR-0048).
 */
export function lifePolicyTotalsOn(db: Queryable, dates: readonly string[]): Promise<number[]> {
  return LIFE_POLICY_VALUES.totalsOn(db, dates);
}

/** Every Life policy, by name, with its surrender value on each of `dates`; null before its first. */
export function lifePolicyValuesOn(
  db: Queryable,
  dates: readonly string[],
): Promise<AssetValues[]> {
  return LIFE_POLICY_VALUES.valuesOn(db, dates);
}

/** The ids of every Life policy with a surrender value above zero at some time from `from` to `to`. */
export function lifePoliciesValuedBetween(
  db: Queryable,
  from: string,
  to: string,
): Promise<string[]> {
  return LIFE_POLICY_VALUES.valuedBetween(db, from, to);
}
