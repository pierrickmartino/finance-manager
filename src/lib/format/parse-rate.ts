import { NUMBER_FORMATS, type NumberFormat } from './index';

/**
 * Reads an FX rate typed in the user's number format ("0,9412") as plain decimal text ("0.9412"),
 * every digit kept. A rate has no sign and no group separator. Returns null when the text is no
 * such rate.
 */
export function parseRate(text: string, numberFormat: NumberFormat): string | null {
  const [whole = '', fraction, ...rest] = text.trim().split(NUMBER_FORMATS[numberFormat].decimal);
  const parts = fraction === undefined ? [whole] : [whole, fraction];
  if (rest.length > 0 || !parts.every((digits) => /^\d+$/.test(digits))) return null;
  return parts.join('.');
}
