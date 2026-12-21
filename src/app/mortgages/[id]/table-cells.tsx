import type { Formatter } from '@/lib/format';
import { formatBasisPoints } from '@/lib/mortgages/basis-points';
import type { RateType } from '@/server/services/mortgages';

/** A rate in basis points as a percentage; a dash when there is none to show. */
export function Rate({ basisPoints, fmt }: { basisPoints: number | null; fmt: Formatter }) {
  return basisPoints === null ? (
    <span className="text-muted">—</span>
  ) : (
    <>{formatBasisPoints(basisPoints, fmt.settings.numberFormat)}</>
  );
}

interface ContractRateProps {
  tranche: { rateType: RateType; rateBasisPoints: number };
  fmt: Formatter;
}

/** A Tranche's contract rate: its fixed rate, or SARON plus the bank's margin. */
export function ContractRate({ tranche, fmt }: ContractRateProps) {
  return (
    <>
      {tranche.rateType === 'saron' ? 'SARON + ' : ''}
      <Rate basisPoints={tranche.rateBasisPoints} fmt={fmt} />
    </>
  );
}
