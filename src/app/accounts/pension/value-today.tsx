import { BADGE_CLASS, HEADLINE_AMOUNT_CLASS, FIGURE_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';

interface ValueTodayProps {
  /** What the amount is: "Value today, before tax". */
  label: string;
  /** A Pension asset or a Life policy, read today. */
  asset: { valueMinor: number; valueDate: string | null; isClosed: boolean };
  fmt: Formatter;
}

/** What it is worth today: the latest value, with its date, as it holds until the next. */
export function ValueToday({ label, asset, fmt }: ValueTodayProps) {
  const { valueMinor, valueDate, isClosed } = asset;
  return (
    <div role="group" aria-labelledby="value" className="flex flex-col gap-1">
      <span id="value" className={`${FIGURE_LABEL_CLASS} flex items-center gap-2`}>
        {label}
        {isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
      </span>
      <span className={HEADLINE_AMOUNT_CLASS}>
        {fmt.amount(valueMinor, { currency: BASE_CURRENCY })}
      </span>
      <span className="text-sm text-muted">
        {valueDate === null ? 'No value yet.' : `As of ${fmt.date(valueDate)}.`}
      </span>
    </div>
  );
}
