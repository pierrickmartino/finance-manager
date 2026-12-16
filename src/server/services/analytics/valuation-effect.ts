import type { ServiceContext } from '../context';
import { realEstateTotalsOn, realEstateValuedBetween } from '../real-estate';

/**
 * The Valuation effect (GLOSSARY: Valuation effect; ADR-0045), measured rather than taken as a
 * remainder, as the FX effect is (ADR-0041): what Valuations did to Net worth. Per stretch, each
 * Real Estate's value at its end less its value at its start, summed; a value being the latest
 * Valuation on or before the date, nothing before the first. Real Estate is CHF only, so no FX
 * rate enters it and the FX effect never counts it.
 */

export interface ValuationEffect {
  /** Per stretch between consecutive dates asked, CHF minor units. */
  steps: number[];
  /** The Real Estate with a value above zero at some time from the first date to the last, sorted. */
  valued: string[];
}

/** The Valuation effect over each stretch between consecutive `dates`, in order. */
export async function measureValuationEffect(
  ctx: ServiceContext,
  dates: readonly string[],
): Promise<ValuationEffect> {
  const first = dates[0];
  const last = dates.at(-1);
  if (first === undefined || last === undefined) return { steps: [], valued: [] };
  const [totals, valued] = await Promise.all([
    realEstateTotalsOn(ctx.db, dates),
    realEstateValuedBetween(ctx.db, first, last),
  ]);
  const steps = totals.slice(1).map((total, index) => total - totals[index]!);
  return { steps, valued };
}
