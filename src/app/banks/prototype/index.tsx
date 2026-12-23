'use client';

/*
 * PROTOTYPE, throwaway. The question: what should /banks look like with modern motion and layout?
 * Three variants on the existing /banks route, switchable via `?variant=`; with none, the page as
 * it is today. Development only (page.tsx ignores the parameter in production). Read only: a
 * Bank's website is still edited on today's page.
 */
import { MotionConfig, useReducedMotion } from 'motion/react';
import { SPRING, STILL, type VariantProps } from './shared';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

const VARIANT_BY_KEY = { A: VariantA, B: VariantB, C: VariantC };

export function BanksPrototype({
  variant,
  ...props
}: VariantProps & { variant: keyof typeof VARIANT_BY_KEY }) {
  const isReduced = useReducedMotion();
  const Variant = VARIANT_BY_KEY[variant];
  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <Variant {...props} />
    </MotionConfig>
  );
}
