import { BASE_CURRENCY } from '@/server/services/fx/constants';

/**
 * The Currencies a new Account can be opened in: the Base currency first, then EUR and GBP, then
 * the rest alphabetically. Each must have an ECB reference rate, or a peg to a Currency that has
 * one (PEGGED_CURRENCIES), or it would get no FX rate.
 */
const OFFERED_CURRENCIES: readonly string[] = [
  BASE_CURRENCY,
  'EUR',
  'GBP',
  'AED',
  'DKK',
  'TRY',
  'USD',
];

/**
 * The Currencies the Account form offers: the offered ones, plus an existing Account's own
 * Currency when it is not among them, so editing never changes it unasked.
 */
export function currencyChoices(current?: string): string[] {
  return [...new Set([...OFFERED_CURRENCIES, current ?? BASE_CURRENCY])];
}
