/**
 * Which way a Manual transaction's money moves, chosen beside its amount in the Add drawer, so
 * spending needs no minus sign. Pure, so the form and its server action read it alike.
 */
export type MoneyDirection = 'out' | 'in';

/** The form field the choice submits under. */
export const DIRECTION_FIELD = 'direction';

/** The direction a form sent; null for none or an unknown one: the amount's own sign then stands. */
export function moneyDirectionOf(value: unknown): MoneyDirection | null {
  return value === 'out' || value === 'in' ? value : null;
}

const MINUS_SIGN = /^\s*[-\u2212\u2013]/;
const PLUS_SIGN = /^\s*\+/;

/** The direction a sign typed before the amount asks for; null when none is typed. */
export function typedDirection(text: string): MoneyDirection | null {
  if (MINUS_SIGN.test(text)) return 'out';
  return PLUS_SIGN.test(text) ? 'in' : null;
}

/** The signed amount of a typed one: money out below zero. A typed minus always means money out. */
export function signedAmount(minor: number, direction: MoneyDirection | null): number {
  return direction === 'out' && minor > 0 ? -minor : minor;
}
