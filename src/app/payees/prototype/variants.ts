/* PROTOTYPE, throwaway. */
export const PAYEES_VARIANTS = [
  { key: '', name: 'Today’s page' },
  { key: 'A', name: 'Map' },
  { key: 'B', name: 'Race' },
  { key: 'C', name: 'Dial' },
] as const;

export type PayeesVariantKey = 'A' | 'B' | 'C';

/** The variant asked for; null for today's page, always so in production. */
export function payeesVariantOf(value: unknown): PayeesVariantKey | null {
  if (process.env.NODE_ENV === 'production') return null;
  return value === 'A' || value === 'B' || value === 'C' ? value : null;
}
