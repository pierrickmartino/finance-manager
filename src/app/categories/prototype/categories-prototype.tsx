'use client';

import { MotionConfig, useReducedMotion } from 'motion/react';
import { SPRING, type VariantKey, type VariantProps } from './model';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

const COMPONENTS = { A: VariantA, B: VariantB, C: VariantC };

/** PROTOTYPE: the chosen variant over the page's real figures. */
export function CategoriesPrototype({ variant, ...props }: VariantProps & { variant: VariantKey }) {
  const isReduced = useReducedMotion();
  const Variant = COMPONENTS[variant];
  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? { duration: 0 } : SPRING}>
      <div className="pb-20">
        <Variant key={variant} {...props} />
      </div>
    </MotionConfig>
  );
}
