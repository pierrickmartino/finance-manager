// PROTOTYPE — throwaway. Tiny formatting bits shared by the variants (no layout shared).

import { formatBasisPoints } from '@/lib/mortgages/basis-points';
import type { Formatter } from '@/lib/format';
import { BASE_CURRENCY } from '@/server/services/fx/constants';

export const Missing = () => <span className="text-muted">—</span>;

/** Whole CHF, as Real Estate figures are shown; owed amounts shown as positive debt. */
export function Chf({
  minor,
  fmt,
  abs = false,
}: {
  minor: number | null;
  fmt: Formatter;
  abs?: boolean;
}) {
  if (minor === null) return <Missing />;
  return (
    <>{fmt.amount(abs ? Math.abs(minor) : minor, { currency: BASE_CURRENCY, isWhole: true })}</>
  );
}

export function Pct({ share, fmt }: { share: number | null; fmt: Formatter }) {
  return share === null ? <Missing /> : <>{fmt.percent(share)}</>;
}

export function Bp({ basisPoints, fmt }: { basisPoints: number | null; fmt: Formatter }) {
  return basisPoints === null ? (
    <Missing />
  ) : (
    <>{formatBasisPoints(basisPoints, fmt.settings.numberFormat)}</>
  );
}

/** Swiss lending marks: 2/3 is the first-rank limit, 80% the usual maximum. */
export const FIRST_RANK_LTV = 2 / 3;
export const MAX_LTV = 0.8;

export const ltvTone = (share: number | null): string =>
  share === null
    ? 'text-muted'
    : share > MAX_LTV
      ? 'text-negative'
      : share > FIRST_RANK_LTV
        ? 'text-warning'
        : '';
