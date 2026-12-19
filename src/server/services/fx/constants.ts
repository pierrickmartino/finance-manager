import { z } from 'zod';

/** The Base currency (ADR-0002). Its rate is always 1 and is never stored. */
export const BASE_CURRENCY = 'CHF';
/** ECB reference rates are quoted per EUR. */
export const ECB_QUOTE_CURRENCY = 'EUR';
/**
 * Currencies the ECB does not quote, each fixed to one it does: its rate is derived from that
 * Currency's ECB quote. AED has been pegged at 3.6725 per USD since 1997.
 */
export const PEGGED_CURRENCIES: Readonly<
  Record<string, { anchor: string; unitsPerAnchor: string }>
> = { AED: { anchor: 'USD', unitsPerAnchor: '3.6725' } };
/** The name of the ECB source in `fx_fetch_status`. */
export const ECB_SOURCE_NAME = 'ecb';

export const isoDate = z.iso.date({ error: 'Dates must be ISO dates (YYYY-MM-DD)' });
export const currencyCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, { error: 'Currency must be a three-letter ISO code' });
