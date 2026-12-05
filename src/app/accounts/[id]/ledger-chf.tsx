import type { Formatter } from '@/lib/format';
import type { ChfValue } from '@/server/services/fx';

/** A balance's CHF value with the rate used, or "No FX rate", never a zero. */
export function ChfLine({ chf, fmt }: { chf: ChfValue | null; fmt: Formatter }) {
  if (!chf) return <div className="text-xs font-normal text-muted">No FX rate</div>;
  const { amountMinor, rate } = chf;
  return (
    <div className="text-xs font-normal text-muted">
      {fmt.amount(amountMinor, { currency: 'CHF' })} at {rate.rateToChf} ({fmt.date(rate.rateDate)})
    </div>
  );
}
