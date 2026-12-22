/** PROTOTYPE, throwaway. The variants of `/analytics`, by their `?variant=` key. */
export const VARIANTS = [
  { key: '', name: 'Current page' },
  { key: 'A', name: 'Timeline: scrub the Period' },
  { key: 'B', name: 'Bento: overview, then focus' },
  { key: 'C', name: 'Reading: one figure, five readings' },
] as const;

export type VariantKey = 'A' | 'B' | 'C';

export function variantFrom(value: string | string[] | undefined): VariantKey | null {
  return value === 'A' || value === 'B' || value === 'C' ? value : null;
}
