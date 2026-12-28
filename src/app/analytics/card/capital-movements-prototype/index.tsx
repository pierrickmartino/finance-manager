'use client';

import { PrototypeSwitcher, usePrototypeVariant } from '@/components/prototype-switcher';
import type { CapitalMovementsCard as Card } from '@/lib/analytics/cards';
import { CapitalMovementsCard } from '../capital-movements-card';
import type { CardProps } from '../card-declaration';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

/**
 * PROTOTYPE, throwaway. Question: how should the Capital movements Card show its change against the
 * Comparison period? Three variants of its list, by `?variant=` on /analytics, beside today's
 * (`current`). A production build only ever draws today's.
 */
const VARIANTS = [
  { key: 'current', name: 'Today' },
  { key: 'A', name: 'Statement' },
  { key: 'B', name: 'Track' },
  { key: 'C', name: 'Bridge' },
];

export function CapitalMovementsPrototype(props: CardProps<Card>) {
  if (process.env.NODE_ENV === 'production') return <CapitalMovementsCard {...props} />;
  return <Switched {...props} />;
}

function Switched(props: CardProps<Card>) {
  const variant = usePrototypeVariant(VARIANTS);
  const { changes } = props.card.comparison;
  return (
    <>
      {!changes || variant === 'current' ? (
        <CapitalMovementsCard {...props} />
      ) : (
        <>
          {variant === 'A' && <VariantA {...props} changes={changes} />}
          {variant === 'B' && <VariantB {...props} changes={changes} />}
          {variant === 'C' && <VariantC {...props} changes={changes} />}
        </>
      )}
      <PrototypeSwitcher
        variants={VARIANTS}
        current={variant}
        note={changes ? undefined : 'not compared in this Period: all look like today'}
      />
    </>
  );
}
