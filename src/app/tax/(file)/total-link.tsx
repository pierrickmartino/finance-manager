import type { ReactElement, ReactNode } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { TotalAmount } from '@/components/total-amount';
import type { Formatter } from '@/lib/format';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import type { TaxTotal } from '@/server/services/tax';

interface TotalLinkProps {
  total: TaxTotal;
  /** What the total is of, said to a screen reader before the figure. */
  name: string;
  /** The Transactions and Split lines it counts. */
  href: string;
  fmt: Formatter;
}

/** One total of the Tax file, opening what it counts; "(partial)" when an amount is left out. */
export function TotalLink({ total, name, href, fmt }: TotalLinkProps): ReactElement {
  return (
    <p className="whitespace-nowrap tabular-nums">
      <FigureLink href={href} className="inline-block">
        <span className="sr-only">Total of {name} </span>
        <TotalAmount minor={total.chfMinor} fmt={fmt} />
      </FigureLink>
      <PartialMark total={total} />
    </p>
  );
}

interface TotalRowProps extends TotalLinkProps {
  /** What stands under the total: its breakdown, its actions. */
  children?: ReactNode;
}

/** A row of a card of totals: its name, its total, and how many amounts the total leaves out. */
export function TotalRow({ total, name, href, fmt, children }: TotalRowProps): ReactElement {
  return (
    <li className="flex flex-col gap-1 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-medium">
        <h3 className="min-w-0 break-words">{name}</h3>
        <TotalLink total={total} name={name} href={href} fmt={fmt} />
      </div>
      {total.unconvertedCount > 0 && (
        <p className="text-sm text-warning">{leftOutForFx(total.unconvertedCount, 'amount')}</p>
      )}
      {children}
    </li>
  );
}

/** Says that a total leaves out an amount with no FX rate. */
export function PartialMark({ total }: { total: TaxTotal }): ReactElement | null {
  if (total.unconvertedCount === 0) return null;
  return <span className="text-sm font-normal text-muted"> (partial)</span>;
}
