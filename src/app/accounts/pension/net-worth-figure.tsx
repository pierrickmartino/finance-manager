import { TotalAmount } from '@/components/total-amount';
import { FIGURE_LABEL_CLASS, HEADLINE_AMOUNT_CLASS } from '@/components/surface';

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
    <div role="group" aria-labelledby={LABEL_ID} className="flex flex-col gap-1">
      <p id={LABEL_ID} className={FIGURE_LABEL_CLASS}>
        {NET_WORTH_INCLUDING_PENSION}
      </p>
      <p className={HEADLINE_AMOUNT_CLASS}>
        <TotalAmount minor={figure.totalMinor} fmt={fmt} />
        {figure.isPartial && <span className="text-sm text-muted"> (partial)</span>}
      </p>
      <p className="text-xs text-muted">
        Net worth plus every Pension asset, before tax.
        {figure.isPartial && ' An Account with no FX rate today is left out.'}
      </p>
    </div>
  );
}
