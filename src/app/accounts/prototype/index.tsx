/** PROTOTYPE: throwaway, see README.md. Which variant `?variant=` names. */
import type { PrototypeVariant } from '@/components/prototype-switcher';
import type { PrototypeData } from './types';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

export const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Current page' },
  { key: 'A', name: 'Playhead' },
  { key: 'B', name: 'Balance sheet' },
  { key: 'C', name: 'Statement' },
];

/** The variant asked for; empty for the page as it is, always so in production. */
export function variantOf(param: string | undefined): string {
  if (process.env.NODE_ENV === 'production') return '';
  return VARIANTS.find((variant) => variant.key === param)?.key ?? '';
}

export function Variant({ variant, data }: { variant: string; data: PrototypeData }) {
  if (variant === 'A') return <VariantA data={data} />;
  if (variant === 'B') return <VariantB data={data} />;
  return <VariantC data={data} />;
}
