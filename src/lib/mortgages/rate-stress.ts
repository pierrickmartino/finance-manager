/**
 * The Rate stress test (GLOSSARY): what the Mortgage interest and the Profit would be if every
 * Mortgage cost one Simulated rate. Tried on the page only, never saved. Amounts are CHF minor
 * units, rates basis points.
 */

export const MIN_SIMULATED_RATE = 0;
export const MAX_SIMULATED_RATE = 600;
export const SIMULATED_RATE_STEP = 5;
/** What Swiss banks commonly count a Mortgage at when they check that it can be afforded. */
export const AFFORDABILITY_RATE = 500;
/** Where the test starts with no Effective rate to start from. */
const DEFAULT_SIMULATED_RATE = 300;

const BASIS_POINTS = 10_000;
const MONTHS_PER_YEAR = 12;

/** Why the last 12 months say nothing of what another rate would change. */
export type WithheldReason =
  /** The Transactions cover too little of the 12 months. */
  | { kind: 'shortData' }
  /** An amount or a balance in the 12 months has no FX rate. */
  | { kind: 'noFxRate' }
  /** Today's debt is well above the average the booked interest was paid on. */
  | { kind: 'debtGrew' }
  /** These Mortgages owe something, with no interest booked. */
  | { kind: 'noInterest'; mortgages: string[] };

const WITHHELD_WORDS: Record<Exclude<WithheldReason['kind'], 'noInterest'>, string> = {
  shortData: 'the Transactions do not cover the last 12 months',
  noFxRate: 'an amount of the last 12 months has no FX rate to CHF',
  debtGrew: 'today’s debt is over a tenth above its average over the last 12 months',
};

/** A reason in words, to end a sentence. */
export const withheldWords = (reason: WithheldReason): string =>
  reason.kind === 'noInterest'
    ? `no Mortgage interest was booked in the last 12 months for ${reason.mortgages.join(', ')}`
    : WITHHELD_WORDS[reason.kind];

/** The last 12 months a Simulated rate is compared with. */
export interface RateStressYear {
  from: string;
  to: string;
  /** The Mortgage interest booked, a cost (positive); null when an amount has no FX rate. */
  interestMinor: number | null;
  profitMinor: number;
  /** What is still Unclassified, net: in neither the Income nor the Expense. */
  unclassifiedMinor: number;
  /** Every Mortgage's together (GLOSSARY: Effective rate); null when unknown. */
  effectiveRateBasisPoints: number | null;
  /** Why nothing is compared with it; null when it can be. */
  withheld: WithheldReason | null;
}

export interface RateStressBasis {
  /** What every Mortgage owes today, above zero. */
  owedMinor: number;
  /** The part of it in SARON Tranches, whose rate follows the market now. */
  saronMinor: number;
  /** The part of it in no Tranche: its rate type is not known. */
  notInTrancheMinor: number;
  /** The open fixed Tranche maturing soonest; null with none. */
  nextFixed: { owedMinor: number; maturityDate: string } | null;
  year: RateStressYear;
}

/** `noDebt` and `noFxRate` leave nothing to try a rate on. */
export type RateStress =
  { kind: 'noDebt' } | { kind: 'noFxRate' } | ({ kind: 'ready' } & RateStressBasis);

export interface SimulatedYear {
  yearlyInterestMinor: number;
  monthlyInterestMinor: number;
  /** The yearly interest less what was booked; null when nothing can be compared. */
  additionalCostMinor: number | null;
  /** The Profit with the simulated interest in place of the booked one; null likewise. */
  profitMinor: number | null;
}

/** A year of today's debt at `rateBasisPoints`, everything else as in the last 12 months. */
export function simulateRate(
  { owedMinor, year }: Pick<RateStressBasis, 'owedMinor' | 'year'>,
  rateBasisPoints: number,
): SimulatedYear {
  const yearly = (owedMinor * rateBasisPoints) / BASIS_POINTS;
  const yearlyInterestMinor = Math.round(yearly);
  const additionalCostMinor =
    year.withheld !== null || year.interestMinor === null
      ? null
      : yearlyInterestMinor - year.interestMinor;
  return {
    yearlyInterestMinor,
    monthlyInterestMinor: Math.round(yearly / MONTHS_PER_YEAR),
    additionalCostMinor,
    profitMinor: additionalCostMinor === null ? null : year.profitMinor - additionalCostMinor,
  };
}

/** The rate the test opens at: the year's Effective rate, on the slider's nearest step. */
export function startingRate({
  effectiveRateBasisPoints,
  withheld,
}: Pick<RateStressYear, 'effectiveRateBasisPoints' | 'withheld'>): number {
  if (withheld !== null || effectiveRateBasisPoints === null) return DEFAULT_SIMULATED_RATE;
  const onStep = Math.round(effectiveRateBasisPoints / SIMULATED_RATE_STEP) * SIMULATED_RATE_STEP;
  return Math.min(Math.max(onStep, MIN_SIMULATED_RATE), MAX_SIMULATED_RATE);
}
