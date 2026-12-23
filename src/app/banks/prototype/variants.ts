/* PROTOTYPE, throwaway. */
export const BANKS_VARIANTS = [
  { key: '', name: 'Today’s page' },
  { key: 'A', name: 'Skyline' },
  { key: 'B', name: 'Exchange' },
  { key: 'C', name: 'Deck' },
] as const;

export type BanksVariantKey = 'A' | 'B' | 'C';

/** The variant asked for; null for today's page, always so in production. */
export function banksVariantOf(value: unknown): BanksVariantKey | null {
  if (process.env.NODE_ENV === 'production') return null;
  return value === 'A' || value === 'B' || value === 'C' ? value : null;
}
