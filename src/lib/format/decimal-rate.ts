/** An FX rate as stored: decimal text, digits with an optional fraction ("0.9412"). */
const DECIMAL_RATE = /^(\d+)(?:\.(\d+))?$/;

/** An FX rate's decimal text split into its whole and fraction digits. */
export interface DecimalRate {
  whole: string;
  /** The digits after the point; empty when there are none. */
  fraction: string;
}

/**
 * Splits an FX rate's decimal text into its digits, so it can be worked on exactly, without a
 * binary fraction: "0.9412" → { whole: "0", fraction: "9412" }. Throws on anything else.
 */
export function parseDecimalRate(text: string): DecimalRate {
  const match = DECIMAL_RATE.exec(text);
  if (!match) throw new Error(`FX rate must be a positive decimal, got "${text}"`);
  return { whole: match[1]!, fraction: match[2] ?? '' };
}
