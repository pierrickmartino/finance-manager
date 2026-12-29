import type { CalculationInput, DataConfidence } from '@/lib/financial-health/indicator';
import { MORTGAGES_PATH } from '@/lib/mortgages/links';
import { owedOf } from '@/lib/mortgages/owed';
import type { MortgagesOverview } from '../mortgages';
import { BALANCES_NOT_COMPARED, MORTGAGES_ONLY, NO_FX_RATE } from './sentences';
import { chf } from './figures';
import { unavailable } from './confidence';
import type { Indicator } from './reading';

/** Financial health's Outstanding balance (GLOSSARY), which every figure of a rise in rates reads. */

/** What every figure read from the Mortgages today shares. */
export const onToday = (today: string) =>
  ({
    reference: { kind: 'date', date: today },
    earlier: null,
    change: null,
    comparisonNote: BALANCES_NOT_COMPARED,
    assessment: 'neutral',
    href: MORTGAGES_PATH,
    links: [],
  }) satisfies Partial<Indicator>;

/** What the Mortgages owe today together, and how far to trust it. */
export interface Owed {
  /** Positive; null when one has no FX rate. */
  owedMinor: number | null;
  confidence: DataConfidence;
}

/** The Mortgages page's own total, with the confidence of the loan Accounts it is read from. */
export function readOwed({ totals }: MortgagesOverview, balances: DataConfidence): Owed {
  const { outstandingBalanceMinor } = totals;
  return outstandingBalanceMinor === null
    ? { owedMinor: null, confidence: unavailable(NO_FX_RATE, balances) }
    : { owedMinor: owedOf(outstandingBalanceMinor), confidence: balances };
}

/** The Outstanding balance as a figure another one is worked out from. */
export const owedInput = (owedMinor: number | null): CalculationInput => ({
  id: 'outstandingBalance',
  label: 'Outstanding balance',
  value: owedMinor === null ? null : chf(owedMinor),
  href: MORTGAGES_PATH,
});

export function outstandingBalanceIndicator(
  { owedMinor, confidence }: Owed,
  today: string,
): Indicator {
  return {
    ...onToday(today),
    id: 'outstandingBalance',
    label: 'Outstanding balance',
    description: 'What every Mortgage owes today, together.',
    value: owedMinor === null ? null : chf(owedMinor),
    confidence,
    calculation: {
      formula: "Sum of the balances of the Mortgages' loan Accounts",
      inputs: [owedInput(owedMinor)],
      limits: [MORTGAGES_ONLY],
    },
  };
}
