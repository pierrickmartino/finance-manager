'use client';

/* PROTOTYPE, throwaway: see ./variants.ts. */

import { usePrototypeVariant } from '@/components/prototype-switcher';
import type { SpendingByCategoryCard } from '@/lib/analytics/cards';
import type { ReactNode } from 'react';
import { thenAndNow } from './then-and-now';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';
import { SPENDING_VARIANTS } from './variants';

interface SpendingVariantsProps {
  card: SpendingByCategoryCard;
  /** Today's drawing: the default, and all there is when nothing is compared. */
  children: ReactNode;
}

export function SpendingVariants({ card, children }: SpendingVariantsProps) {
  const variant = usePrototypeVariant(SPENDING_VARIANTS);
  const { changes } = card.comparison;
  if (!changes || variant === 'current') return children;
  const parts = thenAndNow(card.slices, changes);
  if (variant === 'A') return <VariantA parts={parts} />;
  if (variant === 'B') return <VariantB parts={parts} />;
  return <VariantC parts={parts} />;
}
