import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { TotalAmount } from '@/components/total-amount';
import type { Formatter } from '@/lib/format';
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

/** Says that a total leaves out an amount with no FX rate. */
export function PartialMark({ total }: { total: TaxTotal }): ReactElement | null {
  if (total.unconvertedCount === 0) return null;
  return <span className="text-sm font-normal text-muted"> (partial)</span>;
}
