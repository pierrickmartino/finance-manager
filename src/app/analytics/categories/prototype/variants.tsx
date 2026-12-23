import type { ReactNode } from 'react';
import type { PrototypeVariant } from '@/components/prototype-switcher';
import type { CategoriesPerIntervalTable } from '@/server/services/analytics';
import { UnconvertedNote } from '../../section';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

/**
 * PROTOTYPE, throwaway. Question: what should Categories per interval look like if it leads with
 * motion instead of a table? Three variants on /analytics/categories, switchable via `?variant=`;
 * without it the page is today's table. Off in production.
 */
const VARIANTS = { A: VariantA, B: VariantB, C: VariantC } as const;
export type VariantKey = keyof typeof VARIANTS;

export const VARIANT_CHOICES: readonly PrototypeVariant[] = [
  { key: '', name: 'Current table' },
  { key: 'A', name: 'Tiles' },
  { key: 'B', name: 'Timeline' },
  { key: 'C', name: 'Unusual' },
];

export function variantFromParams(value: string | string[] | undefined): VariantKey | null {
  if (process.env.NODE_ENV === 'production') return null;
  return typeof value === 'string' && Object.hasOwn(VARIANTS, value) ? (value as VariantKey) : null;
}

interface CategoriesVariantProps {
  variant: VariantKey;
  table: Promise<CategoriesPerIntervalTable>;
  controls?: ReactNode;
}

export async function CategoriesVariant({ variant, table, controls }: CategoriesVariantProps) {
  const loaded = await table;
  const Variant = VARIANTS[variant];
  if (loaded.isEmpty) return <p className="text-sm text-muted">No Transactions in this Period.</p>;
  return (
    <div className="flex flex-col gap-3 pb-16">
      {loaded.unconvertedCount > 0 && <UnconvertedNote count={loaded.unconvertedCount} />}
      <Variant map={loaded.heatmap} controls={controls} />
    </div>
  );
}
