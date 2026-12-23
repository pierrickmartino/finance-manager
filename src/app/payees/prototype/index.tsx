'use client';

/*
 * PROTOTYPE, throwaway. The question: what should /payees look like with modern motion and layout?
 * Three variants on the existing /payees route, switchable via `?variant=`; with none, the page as
 * it is today. Development only (page.tsx ignores the parameter in production). Read only: edits
 * stay on today's page.
 */
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';
import type { VariantProps } from './shared';

const VARIANT_BY_KEY = { A: VariantA, B: VariantB, C: VariantC };

export function PayeesPrototype({
  variant,
  ...props
}: VariantProps & { variant: keyof typeof VARIANT_BY_KEY }) {
  const Variant = VARIANT_BY_KEY[variant];
  return <Variant {...props} />;
}
