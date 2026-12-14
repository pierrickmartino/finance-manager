import { GROUP_LABEL_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { formatBasisPoints } from '@/lib/mortgages/basis-points';
import type { RateType } from '@/server/services/mortgages';

/** A column head of the Mortgage page's tables: a group label (docs/design-system.md). */
export const HEAD_CELL = `px-3 py-2 text-left ${GROUP_LABEL_CLASS}`;
/** A column head over numbers, right-aligned as they are. */
export const NUMBER_HEAD_CELL = `px-3 py-2 text-right ${GROUP_LABEL_CLASS}`;
export const NUMBER_CELL = 'px-3 py-2 text-right tabular-nums';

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
