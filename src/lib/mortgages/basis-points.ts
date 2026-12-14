import { formatAmount, type NumberFormat } from '@/lib/format';
import { parseAmount } from '@/lib/format/parse-amount';

/**
 * Interest rates are held in basis points (1.25% is 125). A percentage has two decimals, so its
 * basis points are read and written as a two-decimal number in the user's number format.
 */

/** A percentage typed with up to two decimals ("1.25") as basis points; null when not one. */
export function parseBasisPoints(text: string, numberFormat: NumberFormat): number | null {
  return parseAmount(text.trim(), numberFormat);
}

/** Basis points as the percentage's number, for an editable field ("1.25"). */
export function basisPointsText(basisPoints: number, numberFormat: NumberFormat): string {
  return formatAmount(basisPoints, numberFormat);
}

/** Basis points as a percentage ("1.25%"). */
export function formatBasisPoints(basisPoints: number, numberFormat: NumberFormat): string {
  return `${basisPointsText(basisPoints, numberFormat)}%`;
}
