/*
 * Tranche rate types and their labels. No schema library here: client components import
 * these, so they must not pull zod into the browser bundle.
 */

export const RATE_TYPES = ['fixed', 'saron'] as const;
export type RateType = (typeof RATE_TYPES)[number];

export const RATE_TYPE_LABELS: Record<RateType, string> = {
  fixed: 'Fixed',
  saron: 'SARON',
};
