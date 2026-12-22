import { KEY_FIGURE_AMOUNT_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { NET_WORTH_INCLUDING_PENSION } from '@/lib/pension/links';
import type { NetWorthIncludingPension } from '@/server/services/reporting/net-worth-including-pension';

const LABEL_ID = 'net-worth-including-pension-label';

/** The Pension page's figure, drawn as the Accounts page's total is: Net worth including pension. */
export function NetWorthFigure({
  figure,
  fmt,
}: {
  figure: NetWorthIncludingPension;
  fmt: Formatter;
}) {
  return (
    <div role="group" aria-labelledby={LABEL_ID} className="flex flex-col gap-0.5">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span id={LABEL_ID} className="text-ink-soft">
          {NET_WORTH_INCLUDING_PENSION}
        </span>
        <span className="text-muted">Today</span>
      </p>
      <p className={KEY_FIGURE_AMOUNT_CLASS}>
        {fmt.amount(figure.totalMinor, { currency: BASE_CURRENCY })}
        {figure.isPartial && <span className="text-base text-muted"> (partial)</span>}
      </p>
      <p className="text-xs text-muted">
        Net worth plus every Pension asset, before tax.
        {figure.isPartial && ' An Account with no FX rate today is left out.'}
      </p>
    </div>
  );
}
