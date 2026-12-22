import type { Queryable } from '@/server/db/client';
import type { ServiceContext } from '../context';
import { lifePoliciesValuedBetween, lifePolicyTotalsOn } from '../pension';
import { realEstateTotalsOn, realEstateValuedBetween } from '../real-estate';

/**
 * The Valuation effect (GLOSSARY: Valuation effect; ADR-0045, ADR-0048), measured rather than taken
 * as a remainder, as the FX effect is (ADR-0041): what the values of Real Estate and Life policies
 * did to Net worth. Per stretch, each one's value at its end less its value at its start, summed; a
 * value being the latest on or before the date, nothing before the first. Both are CHF only, so no
 * FX rate enters it and the FX effect never counts it. Pension assets never count in it.
 */

/** What one kind, Real Estate or Life policies, adds to the Valuation effect. */
export interface ValuationMoves {
  /** Per stretch between consecutive dates asked, CHF minor units. */
  steps: number[];
  /** Those with a value above zero at some time from the first date to the last, sorted. */
  valued: string[];
}

export interface ValuationEffect {
  realEstate: ValuationMoves;
  lifePolicies: ValuationMoves;
}

interface ValuationReads {
  totalsOn: (db: Queryable, dates: readonly string[]) => Promise<number[]>;
  valuedBetween: (db: Queryable, from: string, to: string) => Promise<string[]>;
}

async function measureMoves(
  { db }: ServiceContext,
  dates: readonly string[],
  { totalsOn, valuedBetween }: ValuationReads,
): Promise<ValuationMoves> {
  const first = dates[0];
  const last = dates.at(-1);
  if (first === undefined || last === undefined) return { steps: [], valued: [] };
  const [totals, valued] = await Promise.all([totalsOn(db, dates), valuedBetween(db, first, last)]);
  const steps = totals.slice(1).map((total, index) => total - totals[index]!);
  return { steps, valued };
}

/** The Valuation effect over each stretch between consecutive `dates`, in order, by kind. */
export async function measureValuationEffect(
  ctx: ServiceContext,
  dates: readonly string[],
): Promise<ValuationEffect> {
  const [realEstate, lifePolicies] = await Promise.all([
    measureMoves(ctx, dates, {
      totalsOn: realEstateTotalsOn,
      valuedBetween: realEstateValuedBetween,
    }),
    measureMoves(ctx, dates, {
      totalsOn: lifePolicyTotalsOn,
      valuedBetween: lifePoliciesValuedBetween,
    }),
  ]);
  return { realEstate, lifePolicies };
}
