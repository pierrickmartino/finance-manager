'use client';

/**
 * PROTOTYPE: throwaway, not production code. Question: what should an Account's page look like
 * with a stronger design pattern and motion that carries information?
 *
 * Three variants of the Ledger tab, switchable via `?variant=` on the existing /accounts/[id]
 * route; without it the page is today's.
 *   A Playhead:   the balance chart is an instrument for time; scroll and chart drive each other.
 *   B Bento:      one tile per question, each growing in place into its detail.
 *   C Month desk: months on a rail, one month's Transactions on the desk beside it.
 */
import { MotionConfig } from 'motion/react';
import type { VariantKey } from './model';
import type { VariantProps } from './shared';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

const COMPONENTS = { A: VariantA, B: VariantB, C: VariantC };

export function PrototypeVariant({ variant, ...props }: VariantProps & { variant: VariantKey }) {
  const Variant = COMPONENTS[variant];
  return (
    <MotionConfig reducedMotion="user">
      <Variant {...props} />
    </MotionConfig>
  );
}
