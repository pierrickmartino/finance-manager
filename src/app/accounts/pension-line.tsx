import { TotalAmount } from '@/components/total-amount';
import { Icon } from '@/components/app-shell/icon';
import Link from 'next/link';
import { NAV_FORWARD } from '@/components/nav-transition';
import { GO_LINK_CLASS } from '@/components/surface';

import type { Formatter } from '@/lib/format';
import { NET_WORTH_INCLUDING_PENSION, PENSION_PATH } from '@/lib/pension/links';
import type { NetWorthIncludingPension } from '@/server/services/reporting/net-worth-including-pension';

interface PensionLineProps {
  /** Net worth including pension today; null while no Pension asset is worth more than zero. */
  figure: NetWorthIncludingPension | null;
  /** The total above stands at today; on another date the line says its figure doesn't. */
  isToday: boolean;
  fmt: Formatter;
}

/**
 * The line under the Accounts page's total opening the Pension page, which has no navigation item
 * of its own (ADR-0048). It states Net worth including pension, always today's (GLOSSARY), or reads
 * "Pension", so the first Holder can be added even while nothing is recorded; a page narrowed to
 * one kind leaves it out.
 */
export function PensionLine({ figure, isToday, fmt }: PensionLineProps) {
  return (
    <p>
      <Link href={PENSION_PATH} transitionTypes={NAV_FORWARD} className={GO_LINK_CLASS}>
        <span>
          {figure ? (
            <>
              {NET_WORTH_INCLUDING_PENSION}
              {!isToday && ' today'}{' '}
              <span className="whitespace-nowrap tabular-nums">
                <TotalAmount minor={figure.totalMinor} fmt={fmt} />
              </span>
              {figure.isPartial && ' (partial)'}
            </>
          ) : (
            'Pension'
          )}
        </span>{' '}
        <Icon name="arrowRight" className="size-4 shrink-0 text-muted" />
      </Link>
    </p>
  );
}
