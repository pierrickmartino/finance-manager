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

export const trancheTermsInput = z.object(termsShape).superRefine(refineTerms);

export const trancheInput = z
  .object({
    accountId: z.uuid({ error: 'Account is required' }),
    ...termsShape,
    openingBalanceMinor: blankToNull(
      z
        .int({ error: 'Opening balance must be a whole number of minor units' })
        // Zero for a Tranche that borrows by its Refinancing Transfer (GLOSSARY: Refinancing).
        .max(0, 'Opening balance is the amount borrowed, so it must not be positive')
        .refine((value) => Number.isSafeInteger(value), 'Opening balance is too large'),
    ),
    openingDate: blankToNull(isoDate('Opening date')),
  })
  .superRefine((input, issues) => {
    refineTerms(input, issues);
    if (input.openingDate !== null && input.openingDate < input.startDate) {
      issues.addIssue({
        code: 'custom',
        path: ['openingDate'],
        message: 'The opening date must not be before the start date',
      });
    }
  });

/**
 * A Tranche's terms as edited: the rate type, the rate in basis points (the fixed rate, or for
 * SARON the bank's margin), the start date and the Maturity date (blank: none, SARON only).
 */
export interface TrancheTermsInput {
  rateType: RateType;
  rateBasisPoints: number;
  startDate: string;
  maturityDate?: string | null;
}

/**
 * What making a loan Account a Tranche takes. The rate is in basis points: the fixed rate, or
 * for SARON the bank's margin. The opening balance (the amount borrowed, negative, in minor
 * units) is on the opening date: the start date unless the Tranche began before the history
 * kept here. A Tranche opened by a Refinancing opens at zero: its Transfer to the old Tranche
 * is what it borrows. A loan Account that so far had only Balance snapshots leaves both blank: its
 * earliest snapshot becomes its opening balance on that snapshot's date (ADR-0042). Blank
 * optional fields mean "none".
 */
export interface TrancheInput {
  accountId: string;
  rateType: RateType;
  rateBasisPoints: number;
  startDate: string;
  maturityDate?: string | null;
  openingBalanceMinor?: number | null;
  openingDate?: string | null;
}
