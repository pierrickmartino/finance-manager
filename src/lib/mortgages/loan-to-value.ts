/** Swiss lending: a first-rank mortgage reaches two thirds of the value. */
export const FIRST_RANK_LOAN_TO_VALUE = 2 / 3;
/** Swiss lending: banks lend at most 80% of the value. */
export const MAX_LOAN_TO_VALUE = 0.8;

/** Where a Loan-to-value stands against the Swiss lending marks. */
export type LoanToValueTone = 'missing' | 'within' | 'above-first-rank' | 'above-maximum';

/** A Loan-to-value (0.75: 75%) against the first-rank mark and the usual maximum. */
export function loanToValueTone(loanToValue: number | null): LoanToValueTone {
  if (loanToValue === null) return 'missing';
  if (loanToValue > MAX_LOAN_TO_VALUE) return 'above-maximum';
  if (loanToValue > FIRST_RANK_LOAN_TO_VALUE) return 'above-first-rank';
  return 'within';
}

/** Amber past first-rank lending, coral past the usual maximum: attention, never decoration. */
export const LOAN_TO_VALUE_TONE_CLASS: Record<LoanToValueTone, string> = {
  missing: '',
  within: '',
  'above-first-rank': 'text-warning',
  'above-maximum': 'text-negative',
};
