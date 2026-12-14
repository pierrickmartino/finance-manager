import { z } from 'zod';

export const RATE_TYPES = ['fixed', 'saron'] as const;
export type RateType = (typeof RATE_TYPES)[number];

export const RATE_TYPE_LABELS: Record<RateType, string> = {
  fixed: 'Fixed',
  saron: 'SARON',
};

/** A rate of 100% in basis points: no Tranche's rate or margin goes above it. */
const MAX_RATE_BASIS_POINTS = 10_000;

const isoDate = (label: string) => z.iso.date({ error: `${label} must be a date (YYYY-MM-DD)` });

function blankToNull<S extends z.ZodType>(schema: S) {
  return z.preprocess(
    (value) => (value === '' || value === undefined ? null : value),
    schema.nullable(),
  );
}

/** The terms of a Tranche: its rate, its start date and its Maturity date. */
const termsShape = {
  rateType: z.enum(RATE_TYPES, { error: 'Rate type must be fixed or SARON' }),
  rateBasisPoints: z
    .int({ error: 'Rate must be a whole number of basis points' })
    .min(0, 'Rate must not be negative')
    .max(MAX_RATE_BASIS_POINTS, 'Rate must be at most 100%'),
  startDate: isoDate('Start date'),
  maturityDate: blankToNull(isoDate('Maturity date')),
};

/** Whether the terms hold together: a fixed Tranche matures, and after it starts. */
function refineTerms(
  terms: { rateType: RateType; startDate: string; maturityDate: string | null },
  issues: z.RefinementCtx,
): void {
  if (terms.rateType === 'fixed' && terms.maturityDate === null) {
    issues.addIssue({
      code: 'custom',
      path: ['maturityDate'],
      message: 'A fixed Tranche needs a Maturity date',
    });
  }
  if (terms.maturityDate !== null && terms.maturityDate <= terms.startDate) {
    issues.addIssue({
      code: 'custom',
      path: ['maturityDate'],
      message: 'The Maturity date must be after the start date',
    });
  }
}

/** An amount borrowed: positive, in minor units of the loan Account's Currency. */
const amountBorrowed = z
  .int({ error: 'Amount borrowed must be a whole number of minor units' })
  .positive('Amount borrowed must be more than zero')
  .refine((value) => Number.isSafeInteger(value), 'Amount borrowed is too large');

export const trancheTermsInput = z
  .object({ ...termsShape, amountBorrowedMinor: amountBorrowed })
  .superRefine(refineTerms);

export const trancheInput = z
  .object({
    accountId: z.uuid({ error: 'Account is required' }),
    ...termsShape,
    // Blank for a Tranche that replaces another: it takes over that one's balance.
    amountBorrowedMinor: blankToNull(amountBorrowed),
    replacesTrancheId: blankToNull(z.uuid({ error: 'Choose a Tranche to replace' })),
  })
  .superRefine(refineTerms);

/**
 * A Tranche's terms as edited: the rate type, the rate in basis points (the fixed rate, or for
 * SARON the bank's margin), the start date, the Maturity date (blank: none, SARON only) and the
 * amount borrowed (positive, in minor units).
 */
export interface TrancheTermsInput {
  rateType: RateType;
  rateBasisPoints: number;
  startDate: string;
  maturityDate?: string | null;
  amountBorrowedMinor: number;
}

/**
 * What adding a Tranche to a loan Account takes (ADR-0043): its terms and its amount borrowed,
 * positive, owed from its start date. The Account's own opening balance and Transactions are left
 * as they are. A Tranche that replaces another in the same Account (a Refinancing) takes over
 * that one's balance on its start date: its amount borrowed defaults to that balance. Blank
 * optional fields mean "none".
 */
export interface TrancheInput {
  accountId: string;
  rateType: RateType;
  rateBasisPoints: number;
  startDate: string;
  maturityDate?: string | null;
  amountBorrowedMinor?: number | null;
  replacesTrancheId?: string | null;
}
