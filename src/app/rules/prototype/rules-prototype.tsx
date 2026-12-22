'use client';

import { MotionConfig, useReducedMotion } from 'motion/react';
import type { ProtoData, VariantKey } from './model';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

const SPRING = { type: 'spring', stiffness: 320, damping: 34 } as const;
const STILL = { duration: 0 } as const;
const VARIANTS = { A: VariantA, B: VariantB, C: VariantC };

/** PROTOTYPE: picks the variant. Reduced motion stills every movement, sizes included. */
export function RulesPrototype({ variant, data }: { variant: VariantKey; data: ProtoData }) {
  const isReduced = useReducedMotion();
  const Variant = VARIANTS[variant];
  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <Variant {...data} />
    </MotionConfig>
  );
}
