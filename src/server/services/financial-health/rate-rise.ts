import { analyticsDrillUrl } from '@/lib/analytics/links';
import type { Calculation, DataConfidence } from '@/lib/financial-health/indicator';
import type { MortgageRisk } from '@/lib/financial-health/debt';
import { RATE_STRESS_HREF } from '@/lib/mortgages/links';
import {
  type RateStress,
  type RateStressBasis,
  type WithheldReason,
  withheldWords,
} from '@/lib/mortgages/rate-stress';
import { PROFIT_CELL, rateStressDates, rateStressProfitQuery } from '../mortgages';
import { NO_FX_RATE } from './sentences';
import { chf, emptyWord } from './figures';
import { bothConfidences, unavailable } from './confidence';
import type { Naming } from './naming';
import { onToday, type Owed, owedInput } from './outstanding-balance';
import type { HealthReading, Indicator } from './reading';

/**
 * Financial health's figures of a rise in rates over every Mortgage: what one more percentage
 * point would cost, and how many the last 12 months' Profit would cover (GLOSSARY: Rate headroom),
 * read off the Rate stress test's own basis.
 */

/** One percentage point, as a share. */
const ONE_POINT = 0.01;

const RATE_STRESS_LINK = { label: 'Try a rate in the Rate stress test', href: RATE_STRESS_HREF };

/** What both figures assume, and what neither is. */
const LIMITS = [
  'It assumes the whole Outstanding balance is repriced at once.',
  'It is not an affordability check.',
];

export function interestSensitivityIndicator(
  { owedMinor, confidence }: Owed,
  today: string,
): Indicator {
  return {
    ...onToday(today),
    id: 'interestSensitivity',
    label: 'Interest sensitivity',
    description: 'What one more percentage point on every Mortgage would cost a year.',
    value: owedMinor === null ? null : chf(owedMinor * ONE_POINT),
    confidence,
    calculation: {
      formula: 'Outstanding balance × 1%, per year',
      inputs: [owedInput(owedMinor)],
      limits: LIMITS,
    },
    links: [RATE_STRESS_LINK],
  };
}

/** Why the Rate stress test compares nothing, naming its Mortgages as `naming` does. */
const withheldBy = (withheld: WithheldReason, naming: Naming): string =>
  withheldWords(
    withheld.kind === 'noInterest'
      ? { ...withheld, mortgages: [naming.several('Mortgage', withheld.mortgages)] }
      : withheld,
  );

/** Why there is no headroom; null when there is one. */
function noHeadroom(stress: RateStress, naming: Naming): string | null {
  if (stress.kind === 'noFxRate') return NO_FX_RATE;
  if (stress.kind === 'noDebt') return 'The Mortgages owe nothing today.';
  const { withheld, profitMinor } = stress.year;
  if (withheld) return `The Rate stress test withholds it: ${withheldBy(withheld, naming)}.`;
  if (profitMinor <= 0) return `Profit over the last 12 months is ${emptyWord(profitMinor)}.`;
  return null;
}

/** `ready` is null when the Rate stress test has nothing to try a rate on. */
const headroomCalculation = (ready: RateStressBasis | null, profitHref: string): Calculation => ({
  formula: 'Profit of the last 12 months ÷ Interest sensitivity',
  inputs: [
    {
      id: 'profit',
      label: 'Profit',
      value: ready && chf(ready.year.profitMinor),
      href: profitHref,
    },
    {
      id: 'interestSensitivity',
      label: 'Interest sensitivity',
      value: ready && chf(ready.owedMinor * ONE_POINT),
    },
    owedInput(ready && ready.owedMinor),
  ],
  limits: [
    ...LIMITS,
    'It reads the 12 months of the Rate stress test, whatever the Period, and annualises nothing.',
  ],
});

/** Points are shares here: the Profit over the balance is the rise, in points, that uses it up. */
export async function rateHeadroomIndicator(
  health: HealthReading,
  stress: RateStress,
  balances: DataConfidence,
): Promise<Indicator> {
  const dates = rateStressDates(health.today);
  const data = bothConfidences(balances, await health.flowConfidence(dates));
  const ready = stress.kind === 'ready' ? stress : null;
  const reason = noHeadroom(stress, health.naming);
  const profitHref = analyticsDrillUrl(
    health.reading.page,
    rateStressProfitQuery(dates),
    PROFIT_CELL,
  );
  return {
    ...onToday(health.today),
    id: 'rateHeadroom',
    label: 'Rate headroom',
    description:
      "How far every Mortgage's rate could rise before the added interest used up the Profit.",
    value:
      reason === null
        ? { unit: 'percentagePoints', amount: ready!.year.profitMinor / ready!.owedMinor }
        : null,
    reference: { kind: 'stretch', label: 'Last 12 months', ...dates },
    comparisonNote: "Not compared: it reads today's Outstanding balance",
    confidence: reason === null ? data : unavailable(reason, data),
    calculation: headroomCalculation(ready, profitHref),
    links: [RATE_STRESS_LINK],
  };
}

/** What the page says of the SARON part, and where a rate is tried. */
export const mortgageRiskOf = (stress: RateStress): MortgageRisk => ({
  saron:
    stress.kind === 'ready'
      ? { amount: stress.saronMinor, share: stress.saronMinor / stress.owedMinor }
      : null,
  rateStressHref: RATE_STRESS_HREF,
});
